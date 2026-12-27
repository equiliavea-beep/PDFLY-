import { expect, test, type Page } from "@playwright/test";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { mkdtempSync, writeFileSync } from "fs";
import os from "os";
import path from "path";

/**
 * Parcours critiques : inscription + vérification OTP (mode développement),
 * traitement réel d'un PDF via le moteur, téléchargement du résultat,
 * garde de plan sur un outil Starter.
 *
 * Prérequis : API + PostgreSQL + frontend démarrés (voir playwright.config.ts).
 */

async function makePdfFile(dir: string, name: string, pages: number): Promise<string> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= pages; i++) {
    const page = doc.addPage([595.28, 841.89]);
    page.drawText(`PDFly E2E ${name} page ${i}`, { x: 50, y: 760, size: 16, font });
  }
  const file = path.join(dir, name);
  writeFileSync(file, await doc.save());
  return file;
}

async function registerAndVerify(page: Page, email: string, password: string, fullName: string): Promise<void> {
  await page.goto("/register");
  await page.locator("#register-name").fill(fullName);
  await page.locator("#register-email").fill(email);
  await page.locator("#register-password").fill(password);
  await page.locator("#register-confirm").fill(password);
  await page.getByRole("button", { name: /Créer mon compte gratuit/i }).click();
  await expect(page).toHaveURL(/\/verify-otp/);

  // Le code n'est exposé dans l'interface qu'avec AUTH_EXPOSE_DEV_CODES=true (développement/test).
  const devAlert = page.getByText(/Code de vérification \(exposé uniquement/i);
  await expect(devAlert).toBeVisible();
  const alertText = await devAlert.innerText();
  const code = /\b(\d{6})\b/.exec(alertText)?.[1];
  expect(code, "Code OTP de développement introuvable dans l'alerte").toBeTruthy();
  await page.locator("#otp-code").fill(code!);
  await page.getByRole("button", { name: /Vérifier mon email/i }).click();
  await expect(page).toHaveURL(/\/dashboard/);
}

test.describe("Parcours utilisateur PDFly Flow", () => {
  test("inscription, vérification OTP, fusion de deux PDF et téléchargement du résultat", async ({ page }) => {
    const dir = mkdtempSync(path.join(os.tmpdir(), "pdfly-e2e-"));
    const email = `e2e-${Date.now()}@example.com`;
    const password = "MotDePasseE2E2026";

    await registerAndVerify(page, email, password, "Test E2E");
    await expect(page.getByText(/Tableau de bord|Bonjour|Mon espace/i).first()).toBeVisible();

    const first = await makePdfFile(dir, "premier.pdf", 2);
    const second = await makePdfFile(dir, "second.pdf", 1);

    await page.goto("/tools/merge");
    await page.locator('input[type="file"]').setInputFiles([first, second]);
    await expect(page.getByText("premier.pdf")).toBeVisible();
    await expect(page.getByText("second.pdf")).toBeVisible();

    await page.getByRole("button", { name: /Lancer « Fusionner PDF »/i }).click();

    // Le traitement réel aboutit et propose le téléchargement du résultat.
    const downloadButton = page.getByRole("button", { name: /Télécharger/i }).first();
    await expect(downloadButton).toBeVisible({ timeout: 45_000 });
    const [download] = await Promise.all([page.waitForEvent("download"), downloadButton.click()]);
    expect(download.suggestedFilename()).toMatch(/\.pdf$/i);

    // La bibliothèque de documents contient le document terminé.
    await page.goto("/documents");
    await expect(page.getByText("premier.pdf").first()).toBeVisible();
    await expect(page.getByText(/Terminé/i).first()).toBeVisible();
  });

  test("un compte Free ne peut pas ouvrir l'outil Starter Filigrane et voit l'offre requise", async ({ page }) => {
    const email = `e2e-free-${Date.now()}@example.com`;
    await registerAndVerify(page, email, "MotDePasseE2E2026", "Compte Free");
    await page.goto("/tools/watermark");
    await expect(page.getByText(/nécessite le plan Starter/i).first()).toBeVisible();
    await expect(page.getByRole("link", { name: /Passer à Starter/i })).toBeVisible();
  });

  test("un compte non administrateur n'accède pas à la console /admin", async ({ page }) => {
    const email = `e2e-user-${Date.now()}@example.com`;
    await registerAndVerify(page, email, "MotDePasseE2E2026", "Simple Utilisateur");
    await page.goto("/admin");
    await expect(page.getByText(/Accès réservé aux administrateurs/i)).toBeVisible();
  });

  test("déconnexion puis reconnexion avec les identifiants créés", async ({ page }) => {
    const email = `e2e-login-${Date.now()}@example.com`;
    const password = "MotDePasseE2E2026";
    await registerAndVerify(page, email, password, "Test Reconnexion");

    // Déconnexion via le menu utilisateur.
    await page.getByRole("button", { name: "Menu du compte" }).click();
    await page.getByRole("menuitem", { name: /Déconnexion/i }).click();
    await expect(page.getByRole("link", { name: /Connexion/i }).first()).toBeVisible();

    await page.goto("/login");
    await page.locator("#login-email").fill(email);
    await page.locator("#login-password").fill(password);
    await page.getByRole("button", { name: /^Se connecter$/ }).click();
    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.getByText(/Test Reconnexion|Tableau de bord/i).first()).toBeVisible();
  });
});
