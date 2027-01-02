// Worker API pour PDFly (Cloudflare Worker).
// - Sert les assets statiques (SPA) + prerendu SEO.
// - Proxy Supabase PostgREST pour documents/templates/notifications (RLS via token utilisateur).
// - Paiements SasPay : checkout / statut / webhook avec verification HMAC + activation plan (quand secrets configures).

import { getPrerenderPage, renderPrerenderedHtml } from "./seoPrerender.js";

const SUPABASE_URL = "https://vicwagpmgjbxxwsdwwdz.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_pn5l6dgKIyohzeZ-ocuTUw_5ZTsj0lV";

const TABLE_MAP = {
  documents: "pdf_documents",
  templates: "templates",
  notifications: "notifications",
};

const PLANS = {
  free: { id: "free", name: "Free", tagline: "Pour decouvrir PDFly", price: 0, currency: "XOF", currencyLabel: "FCFA", interval: "mois", popular: false, cta: "Creer un compte gratuit", features: ["Outils PDF essentiels", "Fusion, division, compression", "Conversions de base", "PDFly AI en essai (resume, analyse)", "Fichiers jusqu'a 25 Mo", "Historique de base"], limits: { maxFileSizeMB: 25, monthlyOperations: 20, maxPagesPerFile: 50, batch: false, workflows: false, aiCredits: 5 } },
  starter: { id: "starter", name: "Starter", tagline: "Pour les utilisateurs reguliers", price: 1304, currency: "XOF", currencyLabel: "FCFA", interval: "30 jours", popular: true, cta: "Choisir Starter", features: ["Davantage de traitements", "Conversions avancees + OCR", "PDF Editor + PDF AI", "Resumes, extraction, traduction", "Smart Compare & Smart Rename", "Batch processing superieur", "Workflows de base", "Experience sans publicite"], limits: { maxFileSizeMB: 100, monthlyOperations: 200, maxPagesPerFile: 300, batch: true, workflows: true, aiCredits: 100 } },
  pro: { id: "pro", name: "Pro", tagline: "Meilleur rapport qualite / prix", price: 1967, currency: "XOF", currencyLabel: "FCFA", interval: "30 jours", popular: false, cta: "Choisir Pro", features: ["Tous les outils avances", "Traitement prioritaire", "Chat avec PDF multi-documents", "Extraction & traduction avancees", "Workflows illimites (quotas raisonnables)", "Batch avance + signature + formulaires", "Cloud integrations (Drive, Dropbox, OneDrive)", "Stockage superieur, aucune publicite"], limits: { maxFileSizeMB: 500, monthlyOperations: 10000, maxPagesPerFile: 5000, batch: true, workflows: true, aiCredits: 9999 } },
};

const CARD_NETWORK = { code: "card", name: "Carte bancaire (USD)" };
const SASPAY_COUNTRIES = [
  { code: "BF", name: "Burkina Faso", dial: "+226", currency: "XOF", networks: [{ code: "moov_bf", name: "Moov Burkina Faso" }, { code: "orange_bf", name: "Orange Burkina Faso" }] },
  { code: "BJ", name: "Benin", dial: "+229", currency: "XOF", networks: [{ code: "celtiis_bj", name: "Celtiis Cash Benin" }, { code: "moov_bj", name: "Moov Money Benin" }, { code: "mtn_bj", name: "MTN MoMo Benin" }] },
  { code: "CD", name: "RD Congo", dial: "+243", currency: "CDF", networks: [{ code: "airtel_cd", name: "Airtel Congo" }, { code: "orange_cd", name: "Orange Congo" }, { code: "vodacom_cd", name: "Vodacom Congo" }] },
  { code: "CI", name: "Cote d'Ivoire", dial: "+225", currency: "XOF", networks: [{ code: "moov_ci", name: "Moov Money CI" }, { code: "mtn_ci", name: "MTN MoMo CI" }, { code: "orange_ci", name: "Orange Money CI" }, { code: "wave_ci", name: "Wave CI" }] },
  { code: "CM", name: "Cameroun", dial: "+237", currency: "XAF", networks: [{ code: "mtn_cm", name: "MTN MoMo Cameroun" }, { code: "orange_cm", name: "Orange Money Cameroun" }] },
  { code: "GH", name: "Ghana", dial: "+233", currency: "GHS", networks: [{ code: "mtn_gh", name: "MTN MoMo Ghana" }, { code: "tigo_gh", name: "Airtel/Tigo Ghana" }, { code: "vodafone_gh", name: "Vodafone Ghana" }] },
  { code: "GN", name: "Guinee", dial: "+224", currency: "GNF", networks: [{ code: "mtn_gn", name: "MTN MoMo Guinee" }] },
  { code: "KE", name: "Kenya", dial: "+254", currency: "KES", networks: [{ code: "mpesa_ke", name: "M-Pesa Kenya" }] },
  { code: "ML", name: "Mali", dial: "+223", currency: "XOF", networks: [{ code: "mobi_cash_ml", name: "Mobi Cash Mali" }, { code: "moov_ml", name: "Moov Money Mali" }, { code: "orange_ml", name: "Orange Money Mali" }] },
  { code: "MW", name: "Malawi", dial: "+265", currency: "MWK", networks: [{ code: "airtel_mw", name: "Airtel Money Malawi" }, { code: "tnm_mw", name: "TNM Mpamba Malawi" }] },
  { code: "NE", name: "Niger", dial: "+227", currency: "XOF", networks: [{ code: "airtel_ne", name: "Airtel Niger" }] },
  { code: "NG", name: "Nigeria", dial: "+234", currency: "NGN", networks: [{ code: "airtel_ng", name: "Airtel Money Nigeria" }, { code: "mtn_ng", name: "MTN Nigeria" }, { code: "allbanks_ng", name: "Virement bancaire (NIP)" }] },
  { code: "RW", name: "Rwanda", dial: "+250", currency: "RWF", networks: [{ code: "airtel_rw", name: "Airtel Rwanda" }, { code: "mtn_rw", name: "MTN MoMo Rwanda" }] },
  { code: "SN", name: "Senegal", dial: "+221", currency: "XOF", networks: [{ code: "freemoney_sn", name: "Free Money Senegal" }, { code: "orange_sn", name: "Orange Money Senegal" }, { code: "wave_sn", name: "Wave Senegal" }, { code: "wizall_sn", name: "Wizall Senegal" }] },
  { code: "TG", name: "Togo", dial: "+228", currency: "XOF", networks: [{ code: "moov_tg", name: "Moov Money Togo" }, { code: "togocel", name: "Togocel Money" }] },
  { code: "TZ", name: "Tanzanie", dial: "+255", currency: "TZS", networks: [{ code: "airtel_tz", name: "Airtel Tanzania" }, { code: "halopesa_tz", name: "Halopesa" }, { code: "mpesa_tz", name: "Vodacom Tanzania (M-Pesa)" }, { code: "tigo_tz", name: "Tigo Tanzania" }] },
  { code: "UG", name: "Ouganda", dial: "+256", currency: "UGX", networks: [{ code: "airtel_ug", name: "Airtel Uganda" }, { code: "mtn_ug", name: "MTN MoMo Uganda" }] },
  { code: "ZM", name: "Zambie", dial: "+260", currency: "ZMW", networks: [{ code: "airtel_zm", name: "Airtel Zambia" }, { code: "mtn_zm", name: "MTN MoMo Zambia" }, { code: "zamtel_zm", name: "Zamtel Kwacha" }] },
];
const COUNTRY_MAP = Object.fromEntries(SASPAY_COUNTRIES.map((c) => [c.code, c]));

function json(body, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "Authorization, Content-Type, Accept, apikey, X-Webhook-Signature, X-Webhook-Timestamp", "Access-Control-Allow-Methods": "GET,POST,PATCH,PUT,DELETE,OPTIONS", ...extraHeaders },
  });
}
function notConfigured(message) { return json({ code: "NOT_CONFIGURED", message }, 503); }
function getBearer(request) { const h = request.headers.get("Authorization") || ""; return h.startsWith("Bearer ") ? h.slice(7) : null; }

async function supabase(path, { method = "GET", token, body, prefer, serviceKey } = {}) {
  const headers = { apikey: SUPABASE_ANON_KEY, Accept: "application/json" };
  const key = serviceKey || null;
  if (key) { headers.apikey = key; headers.Authorization = `Bearer ${key}`; }
  else if (token) { headers.Authorization = `Bearer ${token}`; }
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (prefer) headers.Prefer = prefer;
  const res = await fetch(`${SUPABASE_URL}${path}`, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
  const text = await res.text();
  let data = null; try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  return { status: res.status, data };
}

async function getAuthUser(token) {
  if (!token) return null;
  const res = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${token}` } });
  if (!res.ok) return null;
  const u = await res.json().catch(() => null);
  if (!u || !u.id) return null;
  return { id: u.id, email: u.email || "", fullName: (u.user_metadata && (u.user_metadata.full_name || u.user_metadata.name)) || (u.email || "Client").split("@")[0] };
}

function mapDocument(row) {
  if (!row || typeof row !== "object") return row;
  return { id: row.id, originalName: row.original_name ?? row.originalName ?? "", toolId: row.tool_id ?? row.toolId ?? "", operation: row.operation ?? "", status: row.status ?? "pending", fileSize: row.file_size ?? row.fileSize ?? 0, fileType: row.file_type ?? row.fileType ?? "", resultSize: row.result_size ?? row.resultSize ?? null, resultPages: row.result_pages ?? row.resultPages ?? null, docLanguage: row.doc_language ?? row.docLanguage ?? null, pageFormat: row.page_format ?? row.pageFormat ?? null, layoutTemplate: row.layout_template ?? row.layoutTemplate ?? null, options: row.options ?? {}, note: row.note ?? null, errorMessage: row.error_message ?? row.errorMessage ?? null, createdAt: row.created_at ?? row.createdAt ?? null, completedAt: row.completed_at ?? row.completedAt ?? null, downloadUrl: row.downloadUrl ?? undefined };
}
function mapTemplate(row) {
  if (!row || typeof row !== "object") return row;
  return { id: row.id, userId: row.user_id ?? row.userId ?? "", name: row.name ?? "", toolId: row.tool_id ?? row.toolId ?? "", settings: row.settings ?? {}, createdAt: row.created_at ?? row.createdAt ?? null, updatedAt: row.updated_at ?? row.updatedAt ?? null };
}
function mapNotification(row) {
  if (!row || typeof row !== "object") return row;
  return { id: row.id, userId: row.user_id ?? row.userId ?? "", title: row.title ?? "", message: row.message ?? row.body ?? "", read: Boolean(row.read ?? row.is_read ?? false), createdAt: row.created_at ?? row.createdAt ?? null };
}

function isNetworkAllowed(country, network) {
  if (network === CARD_NETWORK.code) return true;
  const c = COUNTRY_MAP[(country || "").toUpperCase()];
  if (!c) return false;
  return c.networks.some((n) => n.code === network);
}
function isValidPhone(phone) { return /^\+?[0-9][0-9\s.-]{5,19}$/.test(String(phone || "").trim()); }
function amountToDecimalString(amount) { return `${Math.round(amount)}.00`; }

async function sha256Hex(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text || ""));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}
async function hmacSha256Hex(secret, message) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, "0")).join("");
}
function timingSafeEqualHex(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length || !/^[0-9a-f]{64}$/.test(a) || !/^[0-9a-f]{64}$/.test(b)) return false;
  let out = 0; for (let i = 0; i < a.length; i++) out |= a.charCodeAt(i) ^ b.charCodeAt(i); return out === 0;
}
async function verifyWebhookSignature({ secret, rawBody, signature, timestamp, toleranceSeconds = 300 }) {
  if (!secret) return { valid: false, reason: "not_configured" };
  if (!signature || !timestamp) return { valid: false, reason: "missing_headers" };
  if (!/^\d{1,12}$/.test(String(timestamp))) return { valid: false, reason: "timestamp_invalid" };
  const ts = Number(timestamp);
  const now = Math.floor(Date.now() / 1000);
  if (!Number.isFinite(ts) || Math.abs(now - ts) > toleranceSeconds) return { valid: false, reason: "timestamp_expired" };
  const expected = await hmacSha256Hex(secret, `${timestamp}.${rawBody}`);
  const provided = String(signature).trim().toLowerCase();
  return timingSafeEqualHex(expected, provided) ? { valid: true } : { valid: false, reason: "signature_invalid" };
}

function serializePayment(row) {
  if (!row) return row;
  return { id: row.id, plan: row.plan, amount: Number(row.amount).toFixed(2), currency: row.currency || "XOF", status: row.status, network: row.network, country: row.country, provider: row.provider || "saspay", checkoutUrl: row.status === "pending" ? (row.checkout_url ?? row.checkoutUrl ?? null) : null, failureReason: row.failure_reason ?? row.failureReason ?? null, createdAt: row.created_at ?? row.createdAt ?? null, paidAt: row.paid_at ?? row.paidAt ?? null };
}

async function saspayFetch(env, method, path, { body, idempotencyKey } = {}) {
  const apiKey = env && env.SASPAY_API_KEY;
  const baseUrl = ((env && env.SASPAY_BASE_URL) || "https://api.saspay.me/api/v1").replace(/\/+$/, "");
  if (!apiKey) return { ok: false, status: 503, error: { code: "NOT_CONFIGURED", message: "SasPay n'est pas configure (SASPAY_API_KEY manquant)." } };
  const headers = { Authorization: `Bearer ${apiKey}`, Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;
  let res;
  try { res = await fetch(`${baseUrl}${path}`, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined }); }
  catch { return { ok: false, status: 502, error: { code: "SASPAY_UNREACHABLE", message: "SasPay n'a pas repondu." } }; }
  const text = await res.text().catch(() => "");
  let data = {}; try { data = text ? JSON.parse(text) : {}; } catch { data = {}; }
  if (!res.ok) {
    const msg = typeof data.message === "string" && data.message ? data.message : "Erreur SasPay.";
    return { ok: false, status: res.status, error: { code: "SASPAY_ERROR", message: msg, providerCode: data.code || null } };
  }
  return { ok: true, status: res.status, data };
}

async function fulfillPayment(env, paymentRow) {
  const svc = env && env.SUPABASE_SERVICE_ROLE_KEY;
  if (!svc || !paymentRow || paymentRow.status !== "pending") return paymentRow;
  const now = new Date().toISOString();
  const plan = PLANS[paymentRow.plan];
  if (!plan || plan.price <= 0) return paymentRow;
  // mark payment success (idempotent: only if still pending)
  const upd = await supabase(`/rest/v1/payments?id=eq.${encodeURIComponent(paymentRow.id)}&status=eq.pending`, {
    method: "PATCH", serviceKey: svc, prefer: "return=representation",
    body: { status: "success", paid_at: now, verified_at: now, failure_reason: null, updated_at: now },
  });
  const updated = Array.isArray(upd.data) ? upd.data[0] : null;
  if (!updated) { // already processed
    const again = await supabase(`/rest/v1/payments?id=eq.${encodeURIComponent(paymentRow.id)}&select=*`, { method: "GET", serviceKey: svc });
    return Array.isArray(again.data) ? again.data[0] : paymentRow;
  }
  // expire previous active subscriptions
  await supabase(`/rest/v1/subscriptions?user_id=eq.${encodeURIComponent(paymentRow.user_id)}&status=eq.active`, {
    method: "PATCH", serviceKey: svc, prefer: "return=minimal",
    body: { status: "expired", updated_at: now },
  });
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
  await supabase(`/rest/v1/subscriptions`, {
    method: "POST", serviceKey: svc, prefer: "return=minimal",
    body: { user_id: paymentRow.user_id, plan: paymentRow.plan, status: "active", starts_at: now, expires_at: expiresAt, payment_id: paymentRow.id, created_at: now, updated_at: now },
  });
  await supabase(`/rest/v1/notifications`, {
    method: "POST", serviceKey: svc, prefer: "return=minimal",
    body: { user_id: paymentRow.user_id, title: "Paiement confirme", message: `Votre plan ${plan.name} est actif pour 30 jours.`, read: false, created_at: now },
  });
  return updated;
}

async function verifyAndSyncPayment(env, paymentRow) {
  if (!paymentRow || paymentRow.status !== "pending" || !paymentRow.provider_payment_id) return paymentRow;
  const verify = await saspayFetch(env, "GET", `/payments/${encodeURIComponent(paymentRow.provider_payment_id)}/verify/`);
  if (!verify.ok) {
    // 404 = not found at provider yet, keep pending
    return paymentRow;
  }
  const providerStatus = String(verify.data.status || "").toUpperCase();
  const svc = env.SUPABASE_SERVICE_ROLE_KEY;
  if (providerStatus === "SUCCESS") {
    // amount integrity for non-card
    const requested = verify.data.requested_amount ?? verify.data.amount;
    if (paymentRow.network !== CARD_NETWORK.code && requested !== undefined) {
      const expected = Number(paymentRow.amount);
      const received = Number(requested);
      if (!Number.isFinite(received) || Math.abs(received - expected) > 0.009) {
        await supabase(`/rest/v1/payments?id=eq.${encodeURIComponent(paymentRow.id)}`, { method: "PATCH", serviceKey: svc, prefer: "return=minimal", body: { failure_reason: `Montant verifie different (${requested} != ${expected}).`, updated_at: new Date().toISOString() } });
        const again = await supabase(`/rest/v1/payments?id=eq.${encodeURIComponent(paymentRow.id)}&select=*`, { method: "GET", serviceKey: svc });
        return Array.isArray(again.data) ? again.data[0] : paymentRow;
      }
    }
    return fulfillPayment(env, paymentRow);
  }
  if (providerStatus === "FAILED" || providerStatus === "CANCELLED") {
    await supabase(`/rest/v1/payments?id=eq.${encodeURIComponent(paymentRow.id)}&status=eq.pending`, {
      method: "PATCH", serviceKey: svc, prefer: "return=minimal",
      body: { status: providerStatus === "FAILED" ? "failed" : "cancelled", verified_at: new Date().toISOString(), failure_reason: providerStatus === "FAILED" ? "Paiement refuse ou echoue chez SasPay." : "Paiement annule.", updated_at: new Date().toISOString() },
    });
    const again = await supabase(`/rest/v1/payments?id=eq.${encodeURIComponent(paymentRow.id)}&select=*`, { method: "GET", serviceKey: svc });
    return Array.isArray(again.data) ? again.data[0] : paymentRow;
  }
  return paymentRow;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;

    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "Authorization, Content-Type, Accept, apikey, X-Webhook-Signature, X-Webhook-Timestamp", "Access-Control-Allow-Methods": "GET,POST,PATCH,PUT,DELETE,OPTIONS", "Access-Control-Max-Age": "86400" } });

    if (!path.startsWith("/api/")) {
      if (request.method === "GET" || request.method === "HEAD") {
        const isAsset = /\.[a-zA-Z0-9]+$/.test(path);
        if (!isAsset) {
          try {
            const page = getPrerenderPage(path);
            const indexRes = await env.ASSETS.fetch(new Request(new URL("/index.html", url.origin).toString(), { method: "GET" }));
            if (page && indexRes.ok) {
              const template = await indexRes.text();
              const html = renderPrerenderedHtml(template, page);
              const headers = new Headers(indexRes.headers);
              headers.set("Content-Type", "text/html; charset=utf-8");
              headers.delete("Content-Length");
              headers.delete("ETag");
              headers.set("Cache-Control", "public, max-age=0, must-revalidate");
              return new Response(html, { status: page.status || 200, headers });
            }
          } catch (e) { /* fallback SPA */ }
        }
      }
      return env.ASSETS.fetch(request);
    }

    const token = getBearer(request);
    const svc = env && env.SUPABASE_SERVICE_ROLE_KEY;

    if (path === "/api/v1/health" && request.method === "GET") {
      return json({ status: "ok", service: "pdfly-api-proxy", time: new Date().toISOString(), saspayConfigured: Boolean(env && env.SASPAY_API_KEY) });
    }

    // --- Payments ---
    if (path === "/api/v1/payments/catalog" && request.method === "GET") {
      return json({ plans: PLANS, currency: "XOF", provider: "saspay", countries: SASPAY_COUNTRIES, cardNetwork: CARD_NETWORK });
    }

    if (path === "/api/v1/payments/mine" && request.method === "GET") {
      if (!token) return json({ code: "UNAUTHORIZED", message: "Authentification requise." }, 401);
      const user = await getAuthUser(token);
      if (!user) return json({ code: "UNAUTHORIZED", message: "Session invalide." }, 401);
      if (!svc) return json([]);
      const r = await supabase(`/rest/v1/payments?user_id=eq.${encodeURIComponent(user.id)}&select=*&order=created_at.desc&limit=20`, { method: "GET", serviceKey: svc });
      const rows = Array.isArray(r.data) ? r.data : [];
      return json(rows.map(serializePayment));
    }

    if (path.startsWith("/api/v1/payments/") && path.endsWith("/status") && request.method === "GET") {
      const paymentId = path.split("/")[4];
      if (!token) return json({ code: "UNAUTHORIZED", message: "Authentification requise." }, 401);
      const user = await getAuthUser(token);
      if (!user) return json({ code: "UNAUTHORIZED", message: "Session invalide." }, 401);
      if (!svc) return notConfigured("Le suivi des paiements necessite SUPABASE_SERVICE_ROLE_KEY.");
      const r = await supabase(`/rest/v1/payments?id=eq.${encodeURIComponent(paymentId)}&select=*`, { method: "GET", serviceKey: svc });
      let payment = Array.isArray(r.data) ? r.data[0] : null;
      if (!payment || payment.user_id !== user.id) return json({ code: "PAYMENT_NOT_FOUND", message: "Paiement introuvable." }, 404);
      if (payment.status === "pending" && payment.provider_payment_id && env.SASPAY_API_KEY) {
        try { payment = await verifyAndSyncPayment(env, payment); } catch (e) { /* keep pending, will retry */ }
      }
      // compute subscription state
      const subs = await supabase(`/rest/v1/subscriptions?user_id=eq.${encodeURIComponent(user.id)}&select=*&order=created_at.desc&limit=1`, { method: "GET", serviceKey: svc });
      const sub = Array.isArray(subs.data) ? subs.data[0] : null;
      const now = Date.now();
      const activeSub = sub && sub.status === "active" && (!sub.expires_at || new Date(sub.expires_at).getTime() > now) ? sub : null;
      return json({ payment: serializePayment(payment), subscription: { plan: activeSub ? activeSub.plan : "free", expiresAt: activeSub ? activeSub.expires_at : null, active: Boolean(activeSub) } });
    }

    if (path === "/api/v1/payments/checkout" && request.method === "POST") {
      if (!token) return json({ code: "UNAUTHORIZED", message: "Authentification requise." }, 401);
      const user = await getAuthUser(token);
      if (!user) return json({ code: "UNAUTHORIZED", message: "Session invalide." }, 401);
      if (!env.SASPAY_API_KEY) return notConfigured("Les paiements SasPay ne sont pas actives sur ce deploiement (SASPAY_API_KEY manquant).");
      if (!svc) return notConfigured("Le backend de paiement necessite SUPABASE_SERVICE_ROLE_KEY.");
      let body; try { body = await request.json(); } catch { return json({ code: "INVALID_JSON", message: "Corps JSON invalide." }, 400); }
      const planId = body.planId === "starter" || body.planId === "pro" ? body.planId : null;
      const country = String(body.country || "").toUpperCase();
      const network = String(body.network || "");
      const phone = String(body.phone || "").trim();
      if (!planId) return json({ code: "INVALID_PLAN", message: "Plan payant requis (starter ou pro)." }, 400);
      if (!isValidPhone(phone)) return json({ code: "INVALID_PHONE", message: "Numero de telephone invalide." }, 400);
      if (network !== CARD_NETWORK.code && !isNetworkAllowed(country, network)) return json({ code: "INVALID_NETWORK", message: "Reseau indisponible pour ce pays." }, 400);
      const plan = PLANS[planId];
      const amount = amountToDecimalString(plan.price);
      const paymentId = crypto.randomUUID();
      const idempotencyKey = crypto.randomUUID();
      const frontendUrl = "https://pdflysmartflow.pro";
      const returnUrl = `${frontendUrl}/payment/success?payment_id=${paymentId}`;
      const now = new Date().toISOString();
      // create pending payment
      const created = await supabase(`/rest/v1/payments`, {
        method: "POST", serviceKey: svc, prefer: "return=representation",
        body: { id: paymentId, user_id: user.id, provider: "saspay", plan: planId, amount, currency: "XOF", status: "pending", network, country, phone, customer_name: user.fullName, customer_email: user.email, idempotency_key: idempotencyKey, created_at: now, updated_at: now },
      });
      if (created.status >= 300) return json({ code: "PAYMENT_CREATE_FAILED", message: "Impossible de creer le paiement." }, 500);

      const parts = String(user.fullName || "Client").trim().split(/\s+/).filter(Boolean);
      const payload = {
        amount, currency: "XOF", country,
        description: `Abonnement PDFly Flow ${plan.name} (30 jours)`,
        customer: { email: user.email, first_name: (parts[0] || "Client").slice(0, 60), last_name: (parts.slice(1).join(" ") || parts[0] || "Client").slice(0, 60), phone },
        network,
        metadata: { planId, userId: user.id, paymentId },
        ...(network === CARD_NETWORK.code ? { return_url: returnUrl } : {}),
      };
      const sp = await saspayFetch(env, "POST", "/payments/softpay/", { body: payload, idempotencyKey });
      if (!sp.ok) {
        const failure = sp.status >= 400 && sp.status < 500 ? "failed" : "pending";
        await supabase(`/rest/v1/payments?id=eq.${paymentId}`, { method: "PATCH", serviceKey: svc, prefer: "return=minimal", body: { status: failure, failure_reason: String(sp.error.message || "Erreur SasPay").slice(0, 300), updated_at: new Date().toISOString() } });
        return json({ code: sp.error.code || "SASPAY_ERROR", message: sp.error.message || "Paiement refuse par SasPay." }, sp.status >= 400 ? sp.status : 502);
      }
      const providerPaymentId = sp.data.id;
      const checkoutUrl = typeof sp.data.checkout_url === "string" ? sp.data.checkout_url : null;
      await supabase(`/rest/v1/payments?id=eq.${paymentId}`, { method: "PATCH", serviceKey: svc, prefer: "return=minimal", body: { provider_payment_id: providerPaymentId, sale_id: providerPaymentId, checkout_url: checkoutUrl, metadata: { providerStatus: sp.data.status || "PENDING" }, updated_at: new Date().toISOString() } });
      return json({ paymentId, status: "pending", amount, currency: "XOF", network, checkoutUrl, requiresConfirmation: !checkoutUrl }, 201);
    }

    if (path === "/api/v1/payments/webhook/saspay") {
      if (request.method === "GET") return json({ ok: true, message: "Endpoint webhook SasPay PDFly. Utilisez POST (signature HMAC requise)." });
      if (request.method === "POST") {
        const raw = await request.text();
        let payload = null; try { payload = JSON.parse(raw); } catch { payload = { raw }; }
        const eventType = (payload && (payload.event_type || payload.event || payload.type || payload.status)) || "unknown";
        const bodyHash = await sha256Hex(raw || "{}");
        const secret = env && env.SASPAY_WEBHOOK_SECRET;

        // Verify signature when secret is configured
        if (secret) {
          const sig = request.headers.get("x-webhook-signature") || request.headers.get("X-Webhook-Signature");
          const ts = request.headers.get("x-webhook-timestamp") || request.headers.get("X-Webhook-Timestamp");
          const ver = await verifyWebhookSignature({ secret, rawBody: raw, signature: sig, timestamp: ts, toleranceSeconds: 300 });
          if (!ver.valid) return json({ code: "INVALID_WEBHOOK_SIGNATURE", message: "Signature de webhook invalide.", reason: ver.reason }, 401);
        }

        // store event
        if (svc) {
          await supabase(`/rest/v1/webhook_events`, { method: "POST", serviceKey: svc, prefer: "resolution=merge-duplicates,return=minimal", body: { id: crypto.randomUUID(), provider: "saspay", body_hash: bodyHash, event_type: String(eventType).slice(0, 120), status: secret ? "received" : "received_unverified", error: null, processed_at: null } });
        }

        // process payment event
        const providerPaymentId = payload && payload.data && typeof payload.data.id === "string" ? payload.data.id : null;
        if (providerPaymentId && svc && env.SASPAY_API_KEY) {
          const r = await supabase(`/rest/v1/payments?provider_payment_id=eq.${encodeURIComponent(providerPaymentId)}&select=*`, { method: "GET", serviceKey: svc });
          const payment = Array.isArray(r.data) ? r.data[0] : null;
          if (payment) {
            try {
              await verifyAndSyncPayment(env, payment); // always verify with SasPay before activating
              await supabase(`/rest/v1/webhook_events?body_hash=eq.${encodeURIComponent(bodyHash)}`, { method: "PATCH", serviceKey: svc, prefer: "return=minimal", body: { status: "processed", processed_at: new Date().toISOString() } });
            } catch (e) {
              await supabase(`/rest/v1/webhook_events?body_hash=eq.${encodeURIComponent(bodyHash)}`, { method: "PATCH", serviceKey: svc, prefer: "return=minimal", body: { status: "error", error: String(e).slice(0, 300) } });
              return json({ ok: false, retry: true }, 503);
            }
          }
        }

        return json({ ok: true, received: true, stored: Boolean(svc), verified: Boolean(secret) });
      }
      return json({ code: "METHOD_NOT_ALLOWED", message: "Methode non autorisee." }, 405);
    }

    // --- AI (existing) ---
    if (path === "/api/v1/ai/features" && request.method === "GET") {
      const configured = Boolean(env && env.AI_API_KEY);
      const features = [
        { id: "summarize", label: "Resume & analyse", description: "Resume le document et met en avant les points cles.", minPlan: "free", documents: { min: 1, max: 1 }, credits: 1 },
        { id: "extract", label: "Extraction", description: "Extrait les informations cles (dates, montants, parties, obligations).", minPlan: "starter", documents: { min: 1, max: 1 }, credits: 1 },
        { id: "translate", label: "Traduction", description: "Traduit le contenu du document vers la langue cible.", minPlan: "starter", documents: { min: 1, max: 1 }, credits: 1 },
        { id: "compare", label: "Smart Compare", description: "Compare deux documents et liste les differences majeures.", minPlan: "starter", documents: { min: 2, max: 2 }, credits: 1 },
        { id: "rename", label: "Smart Rename", description: "Propose un nom de fichier clair et pertinent pour le document.", minPlan: "starter", documents: { min: 1, max: 1 }, credits: 1 },
        { id: "chat", label: "Chat avec PDF", description: "Posez une question sur un ou plusieurs documents.", minPlan: "pro", documents: { min: 1, max: 5 }, credits: 1 },
      ];
      return json({ features, configured });
    }
    if (path === "/api/v1/ai/run" && request.method === "POST") {
      const apiKey = env && env.AI_API_KEY;
      if (!apiKey) return notConfigured("PDFly AI n'est pas configure (cle AI manquante ou sans credits). Ajoutez la variable d'environnement AI_API_KEY sur le Worker Cloudflare.");
      if (!token) return json({ code: "UNAUTHORIZED", message: "Authentification requise." }, 401);
      let body; try { body = await request.json(); } catch { return json({ code: "INVALID_JSON", message: "Corps JSON invalide." }, 400); }
      const feature = String(body?.feature || "summarize");
      const text = typeof body?.text === "string" ? body.text.slice(0, 60000) : "";
      const question = typeof body?.question === "string" ? body.question.slice(0, 2000) : "";
      const targetLanguage = typeof body?.targetLanguage === "string" ? body.targetLanguage : "en";
      if (!text.trim()) return json({ code: "AI_NO_TEXT", message: "Aucun texte fourni. Collez le texte du document (ou utilisez un document avec texte extractible)." }, 422);
      const system = "Tu es PDFly AI, assistant documentaire. Reponds en francais, de facon claire et structuree. Ne fabrique jamais d'information absente du texte.";
      const prompts = {
        summarize: `Fais un resume structure (points cles, chiffres/dates importants, conclusion) du texte suivant:\n\n${text}`,
        extract: `Extrait les informations cles (personnes, dates, montants, references, obligations) sous forme de liste claire:\n\n${text}`,
        translate: `Traduis le texte suivant en ${targetLanguage} en preservant le sens et la structure:\n\n${text}`,
        compare: `Compare les deux documents/sections fournis et liste les differences et points communs:\n\n${text}`,
        rename: `Propose 5 noms de fichiers clairs et professionnels (sans extension) pour ce document, puis indique le meilleur. Texte:\n\n${text}`,
        chat: `En te basant UNIQUEMENT sur le texte fourni, reponds a la question.\n\nQuestion: ${question}\n\nTexte:\n${text}`,
      };
      const prompt = prompts[feature] || prompts.summarize;
      const aiRes = await fetch("https://api.openai.com/v1/chat/completions", { method: "POST", headers: { "Content-Type": "application/json", "Authorization": `Bearer ${apiKey}` }, body: JSON.stringify({ model: "gpt-4o-mini", temperature: 0.2, max_tokens: 900, messages: [{ role: "system", content: system }, { role: "user", content: prompt }] }) });
      const aiText = await aiRes.text();
      let aiData = null; try { aiData = aiText ? JSON.parse(aiText) : null; } catch { aiData = null; }
      if (!aiRes.ok) {
        const errMsg = (aiData && (aiData.error?.message || aiData.message)) || `Erreur fournisseur IA (${aiRes.status})`;
        const code = aiRes.status === 401 ? "AI_UNAUTHORIZED" : aiRes.status === 429 ? "AI_RATE_LIMITED" : "AI_ERROR";
        return json({ code, message: errMsg }, aiRes.status === 429 ? 429 : 502);
      }
      const answer = aiData?.choices?.[0]?.message?.content?.trim() || "";
      return json({ id: crypto.randomUUID(), feature, answer, creditsUsed: 1, createdAt: new Date().toISOString() });
    }

    // --- Admin / account (honest) ---
    if (path.startsWith("/api/v1/admin/")) return notConfigured("Le panneau d'administration serveur n'est pas active sur ce deploiement.");
    if (path === "/api/v1/account/me" && request.method === "DELETE") return notConfigured("La suppression de compte serveur n'est pas activee sur ce deploiement. Contactez l'administrateur.");

    // --- Supabase REST proxy for documents/templates/notifications ---
    const segments = path.replace(/^\/api\/v1\//, "").split("/").filter(Boolean);
    const resource = segments[0];
    const id = segments[1];
    const table = TABLE_MAP[resource];
    if (!table) return json({ code: "NOT_FOUND", message: "Route API introuvable." }, 404);
    if (!token) return json({ code: "UNAUTHORIZED", message: "Authentification requise." }, 401);

    if (request.method === "GET" && !id) {
      const params = new URLSearchParams();
      params.set("select", "*");
      params.set("order", "created_at.desc");
      const limit = Math.min(100, Math.max(1, Number(url.searchParams.get("limit") || 20)));
      const offset = Math.max(0, Number(url.searchParams.get("offset") || 0));
      params.set("limit", String(limit));
      params.set("offset", String(offset));
      const toolId = url.searchParams.get("toolId");
      if (toolId) params.set("tool_id", `eq.${toolId}`);
      const status = url.searchParams.get("status");
      if (status) params.set("status", `eq.${status}`);
      const r = await supabase(`/rest/v1/${table}?${params.toString()}`, { method: "GET", token });
      if (r.status === 401) return json({ code: "UNAUTHORIZED", message: "Session expiree." }, 401);
      if (r.status >= 300) return json({ code: "SUPABASE_ERROR", message: (r.data && r.data.message) || "Erreur Supabase", detail: r.data }, r.status);
      const rows = Array.isArray(r.data) ? r.data : [];
      const mapped = resource === "documents" ? rows.map(mapDocument) : resource === "templates" ? rows.map(mapTemplate) : rows.map(mapNotification);
      if (resource === "notifications") return json(mapped);
      return json({ items: mapped, total: mapped.length, limit, offset });
    }

    if (request.method === "GET" && id) {
      const r = await supabase(`/rest/v1/${table}?id=eq.${encodeURIComponent(id)}&select=*`, { method: "GET", token });
      if (r.status >= 300) return json({ code: "SUPABASE_ERROR", message: (r.data && r.data.message) || "Erreur Supabase", detail: r.data }, r.status);
      const row = Array.isArray(r.data) ? r.data[0] : null;
      if (!row) return json({ code: "NOT_FOUND", message: "Element introuvable." }, 404);
      return json(resource === "documents" ? mapDocument(row) : resource === "templates" ? mapTemplate(row) : mapNotification(row));
    }

    if (request.method === "POST" && !id) {
      let body; try { body = await request.json(); } catch { return json({ code: "INVALID_JSON", message: "Corps JSON invalide." }, 400); }
      if (resource === "documents") {
        body = { original_name: body.originalName ?? body.original_name, tool_id: body.toolId ?? body.tool_id, operation: body.operation ?? body.toolId ?? "", status: body.status ?? "completed", file_size: body.fileSize ?? body.file_size ?? 0, file_type: body.fileType ?? body.file_type ?? "application/pdf", result_size: body.resultSize ?? body.result_size ?? null, result_pages: body.resultPages ?? body.result_pages ?? null, doc_language: body.docLanguage ?? body.doc_language ?? null, page_format: body.pageFormat ?? body.page_format ?? null, layout_template: body.layoutTemplate ?? body.layout_template ?? null, options: body.options ?? {}, note: body.note ?? null, error_message: body.errorMessage ?? body.error_message ?? null, inputs: body.inputs ?? {}, completed_at: body.completedAt ?? body.completed_at ?? new Date().toISOString() };
        Object.keys(body).forEach((k) => body[k] === undefined && delete body[k]);
      } else if (resource === "templates") {
        body = { name: body.name, tool_id: body.toolId ?? body.tool_id, settings: body.settings ?? {} };
      }
      const r = await supabase(`/rest/v1/${table}`, { method: "POST", token, body, prefer: "return=representation" });
      if (r.status >= 300) return json({ code: "SUPABASE_ERROR", message: (r.data && r.data.message) || "Erreur Supabase", detail: r.data }, r.status);
      const row = Array.isArray(r.data) ? r.data[0] : r.data;
      return json(resource === "documents" ? mapDocument(row) : resource === "templates" ? mapTemplate(row) : mapNotification(row), 201);
    }

    if ((request.method === "PATCH" || request.method === "PUT") && id) {
      let body; try { body = await request.json(); } catch { return json({ code: "INVALID_JSON", message: "Corps JSON invalide." }, 400); }
      if (resource === "templates") body = { name: body.name, tool_id: body.toolId ?? body.tool_id, settings: body.settings ?? body };
      if (resource === "notifications") body = { read: body.read ?? true };
      const r = await supabase(`/rest/v1/${table}?id=eq.${encodeURIComponent(id)}`, { method: "PATCH", token, body, prefer: "return=representation" });
      if (r.status >= 300) return json({ code: "SUPABASE_ERROR", message: (r.data && r.data.message) || "Erreur Supabase", detail: r.data }, r.status);
      const row = Array.isArray(r.data) ? r.data[0] : r.data;
      return json(resource === "documents" ? mapDocument(row) : resource === "templates" ? mapTemplate(row) : mapNotification(row));
    }

    if (request.method === "DELETE" && id) {
      const r = await supabase(`/rest/v1/${table}?id=eq.${encodeURIComponent(id)}`, { method: "DELETE", token, prefer: "return=minimal" });
      if (r.status >= 300) return json({ code: "SUPABASE_ERROR", message: (r.data && r.data.message) || "Erreur Supabase", detail: r.data }, r.status);
      return json({ ok: true });
    }

    return json({ code: "METHOD_NOT_ALLOWED", message: "Methode non autorisee." }, 405);
  },
};
