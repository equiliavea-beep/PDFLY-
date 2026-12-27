import { promises as fs } from "fs";
import os from "os";
import path from "path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  LocalStorageDriver,
  S3StorageDriver,
  buildUserObjectKey,
  createStorageFromEnv,
  sanitizeDownloadFilename,
  signStoragePayload,
  userOwnsKey,
  verifyStorageToken,
} from "@pdfly/storage";

const SECRET = "test-signing-secret-at-least-16-chars";
const USER_ID = "11111111-1111-4111-8111-111111111111";

describe("jetons de stockage signés (HMAC)", () => {
  const payload = {
    t: "get" as const,
    key: `users/${USER_ID}/src/22222222-2222-4222-8222-222222222222/rapport.pdf`,
    exp: 2_000_000_000,
    fn: "rapport.pdf",
  };

  it("signe et vérifie un jeton valide", () => {
    const token = signStoragePayload(SECRET, payload);
    expect(token.split(".")).toHaveLength(2);
    expect(verifyStorageToken(SECRET, token, 1_999_999_999)).toEqual(payload);
  });

  it("rejette un jeton expiré", () => {
    const token = signStoragePayload(SECRET, { ...payload, exp: 1_000 });
    expect(verifyStorageToken(SECRET, token, 1_001)).toBeNull();
  });

  it("rejette un mauvais secret, une altération du corps ou de la signature", () => {
    const token = signStoragePayload(SECRET, payload);
    expect(verifyStorageToken("another-secret-1234567890", token, 1_900_000_000)).toBeNull();
    const [body, sig] = token.split(".");
    expect(verifyStorageToken(SECRET, `${body}x.${sig}`, 1_900_000_000)).toBeNull();
    expect(verifyStorageToken(SECRET, `${body}.${sig.slice(0, -2)}AA`, 1_900_000_000)).toBeNull();
    expect(verifyStorageToken(SECRET, `${body}.${sig}.extra`, 1_900_000_000)).toBeNull();
  });

  it("rejette les jetons mal formés, vides ou trop longs", () => {
    expect(verifyStorageToken(SECRET, "", 1_000)).toBeNull();
    expect(verifyStorageToken(SECRET, "abc", 1_000)).toBeNull();
    expect(verifyStorageToken(SECRET, "a".repeat(5000), 1_000)).toBeNull();
    expect(verifyStorageToken("", signStoragePayload(SECRET, payload), 1_900_000_000)).toBeNull();
  });

  it("rejette un contenu signé dont le type ou la clé est invalide", () => {
    const badType = signStoragePayload(SECRET, { ...payload, t: "delete" as unknown as "get" });
    expect(verifyStorageToken(SECRET, badType, 1_900_000_000)).toBeNull();
    const badKey = signStoragePayload(SECRET, { ...payload, key: 123 as unknown as string });
    expect(verifyStorageToken(SECRET, badKey, 1_900_000_000)).toBeNull();
    const notJson = Buffer.from("not-json", "utf8").toString("base64url");
    expect(verifyStorageToken(SECRET, `${notJson}.abc`, 1_900_000_000)).toBeNull();
  });
});

describe("clés objet et propriété", () => {
  it("construit une clé préfixée par l'utilisateur et assainie", () => {
    const key = buildUserObjectKey(USER_ID, "Mon Rapport (final).pdf");
    expect(key).toMatch(new RegExp(`^users/${USER_ID}/src/[0-9a-f-]{36}/Mon_Rapport_final\\.pdf$`));
    expect(userOwnsKey(USER_ID, key)).toBe(true);
    expect(userOwnsKey("33333333-3333-4333-8333-333333333333", key)).toBe(false);
  });

  it("refuse les traversées de chemin et les préfixes usurpés", () => {
    expect(userOwnsKey(USER_ID, `users/${USER_ID}/src/../../secret.pdf`)).toBe(false);
    expect(userOwnsKey(USER_ID, `users/${USER_ID}/src/22222222-2222-4222-8222-222222222222/../x.pdf`)).toBe(false);
    expect(userOwnsKey(USER_ID, `users/other/src/22222222-2222-4222-8222-222222222222/file.pdf`)).toBe(false);
    const key = buildUserObjectKey(USER_ID, "../../../etc/passwd");
    expect(key).toMatch(new RegExp(`^users/${USER_ID}/src/`));
    expect(key).not.toContain("..");
  });

  it("assainit les noms de téléchargement", () => {
    expect(sanitizeDownloadFilename('a\r\nb"c/d\\e.pdf')).toBe("a__b_c_d_e.pdf");
    expect(sanitizeDownloadFilename("")).toBe("document.pdf");
    expect(sanitizeDownloadFilename("x".repeat(300))).toHaveLength(150);
  });
});

describe("LocalStorageDriver", () => {
  let dir: string;
  let driver: LocalStorageDriver;

  beforeEach(async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), "pdfly-storage-test-"));
    driver = new LocalStorageDriver({ directory: dir, apiPublicUrl: "http://localhost:4000/", signingSecret: SECRET });
  });

  afterEach(async () => {
    await fs.rm(dir, { recursive: true, force: true });
  });

  it("exige un secret de signature suffisant", () => {
    expect(() => new LocalStorageDriver({ directory: dir, apiPublicUrl: "http://x", signingSecret: "short" })).toThrow();
  });

  it("écrit, lit, inspecte et supprime un objet", async () => {
    const key = buildUserObjectKey(USER_ID, "test.pdf");
    const body = Buffer.from("%PDF-1.4 test");
    expect(await driver.headObject(key)).toBeNull();
    await driver.putObject(key, body, "application/pdf");
    expect(await driver.headObject(key)).toEqual({ size: body.byteLength });
    expect(await driver.getObject(key)).toEqual(body);
    await driver.deleteObject(key);
    expect(await driver.headObject(key)).toBeNull();
    await expect(driver.getObject(key)).rejects.toThrow();
    // Supprimer un objet absent ne lève pas.
    await expect(driver.deleteObject(key)).resolves.toBeUndefined();
  });

  it("refuse les clés hors périmètre", async () => {
    await expect(driver.putObject("../evil.pdf", Buffer.from("x"), "application/pdf")).rejects.toThrow(/invalide/i);
    await expect(driver.getObject("users/../../evil.pdf")).rejects.toThrow(/invalide/i);
    await expect(driver.getObject("C:\\Windows\\win.ini")).rejects.toThrow(/invalide/i);
    await expect(driver.getObject("")).rejects.toThrow(/invalide/i);
  });

  it("émet des URLs signées vers l'API, vérifiables et à durée limitée", async () => {
    const key = buildUserObjectKey(USER_ID, "doc.pdf");
    const upload = await driver.createUploadUrl({ key, contentType: "application/pdf", contentLength: 2048, expiresIn: 600, userId: USER_ID });
    expect(upload.url).toMatch(/^http:\/\/localhost:4000\/files\/upload\?token=/);
    expect(upload.method).toBe("PUT");
    expect(upload.headers["Content-Type"]).toBe("application/pdf");
    expect(upload.expiresIn).toBe(600);
    const putToken = decodeURIComponent(upload.url.split("token=")[1]!);
    const putPayload = verifyStorageToken(SECRET, putToken);
    expect(putPayload).toMatchObject({ t: "put", key, ct: "application/pdf", max: 2048, uid: USER_ID });

    const download = await driver.createDownloadUrl({ key, expiresIn: 300, filename: "Rapport final.pdf" });
    expect(download.url).toMatch(/^http:\/\/localhost:4000\/files\/download\?token=/);
    const getToken = decodeURIComponent(download.url.split("token=")[1]!);
    const getPayload = verifyStorageToken(SECRET, getToken);
    expect(getPayload).toMatchObject({ t: "get", key, fn: "Rapport final.pdf" });
    expect(getPayload!.exp).toBeGreaterThan(Math.floor(Date.now() / 1000));
  });

  it("createStorageFromEnv préfixe les URLs locales par /api/v1", async () => {
    const driver = createStorageFromEnv({
      STORAGE_DRIVER: "local",
      STORAGE_LOCAL_DIR: dir,
      API_PUBLIC_URL: "https://pdfly.example.com/",
      STORAGE_SIGNING_SECRET: SECRET,
    });
    expect(driver).toBeInstanceOf(LocalStorageDriver);
    const upload = await driver.createUploadUrl({ key: `users/${USER_ID}/src/x/file.pdf`, contentType: "application/pdf", contentLength: 10, expiresIn: 60, userId: USER_ID });
    expect(upload.url).toMatch(/^https:\/\/pdfly\.example\.com\/api\/v1\/files\/upload\?token=/);
    const download = await driver.createDownloadUrl({ key: `users/${USER_ID}/src/x/file.pdf`, expiresIn: 60, filename: "file.pdf" });
    expect(download.url).toMatch(/^https:\/\/pdfly\.example\.com\/api\/v1\/files\/download\?token=/);
  });
});

describe("S3StorageDriver (présignature uniquement, sans réseau)", () => {
  const baseOptions = {
    region: "us-east-1",
    bucket: "pdfly-private",
    accessKeyId: "pdflyminio",
    secretAccessKey: "pdflyminio-secret",
    forcePathStyle: true,
  };

  it("signe les URLs navigateur avec l'endpoint public et garde l'endpoint interne pour l'API", async () => {
    const driver = new S3StorageDriver({
      ...baseOptions,
      endpoint: "http://minio:9000",
      publicEndpoint: "http://localhost:9000",
    });
    const key = `users/${USER_ID}/src/22222222-2222-4222-8222-222222222222/rapport.pdf`;
    const upload = await driver.createUploadUrl({ key, contentType: "application/pdf", contentLength: 2048, expiresIn: 600, userId: USER_ID });
    expect(upload.url.startsWith("http://localhost:9000/pdfly-private/")).toBe(true);
    expect(upload.url).toContain("X-Amz-Signature=");
    expect(upload.url).not.toContain("minio:9000");
    expect(upload.method).toBe("PUT");
    expect(upload.headers["Content-Type"]).toBe("application/pdf");

    const download = await driver.createDownloadUrl({ key, expiresIn: 300, filename: "Rapport final.pdf" });
    expect(download.url.startsWith("http://localhost:9000/pdfly-private/")).toBe(true);
    expect(download.url).toContain("X-Amz-Signature=");
    expect(download.url).toContain("response-content-disposition=");
    expect(download.url).not.toContain("minio:9000");
  });

  it("utilise l'endpoint interne si aucun endpoint public n'est défini", async () => {
    const driver = new S3StorageDriver({ ...baseOptions, endpoint: "http://minio:9000" });
    const download = await driver.createDownloadUrl({ key: `users/${USER_ID}/src/x/file.pdf`, expiresIn: 300 });
    expect(download.url.startsWith("http://minio:9000/pdfly-private/")).toBe(true);
  });

  it("refuse une configuration S3 incomplète via createStorageFromEnv", () => {
    expect(() =>
      createStorageFromEnv({ STORAGE_DRIVER: "s3", S3_ENDPOINT: "http://minio:9000", S3_BUCKET: "", S3_ACCESS_KEY_ID: "a", S3_SECRET_ACCESS_KEY: "b" }),
    ).toThrow(/S3_BUCKET/);
    expect(() => createStorageFromEnv({ STORAGE_DRIVER: "local", STORAGE_SIGNING_SECRET: SECRET })).toThrow(/API_PUBLIC_URL/);
    expect(() => createStorageFromEnv({ STORAGE_DRIVER: "ftp" })).toThrow(/inconnu/);
  });
});
