// Worker API léger pour PDFly (Cloudflare Worker).
// - Sert les assets statiques (SPA) pour les routes non-API.
// - Proxy Supabase PostgREST pour documents/templates/notifications (RLS via token utilisateur).
// - Réponses honnêtes pour les fonctions non configurées (paiements, AI, admin, stockage).

const SUPABASE_URL = "https://vicwagpmgjbxxwsdwwdz.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_pn5l6dgKIyohzeZ-ocuTUw_5ZTsj0lV";

const TABLE_MAP = {
  documents: "pdf_documents",
  templates: "templates",
  notifications: "notifications",
};

const PLANS = {
  free: { id: "free", name: "Free", tagline: "Pour découvrir PDFly", price: 0, currency: "XOF", currencyLabel: "FCFA", interval: "mois", popular: false, cta: "Créer un compte gratuit", features: ["Outils PDF essentiels", "Fusion, division, compression", "Conversions de base", "PDFly AI en essai (résumé, analyse)", "Fichiers jusqu'à 25 Mo", "Historique de base"], limits: { maxFileSizeMB: 25, monthlyOperations: 20, maxPagesPerFile: 50, batch: false, workflows: false, aiCredits: 5 } },
  starter: { id: "starter", name: "Starter", tagline: "Pour les utilisateurs réguliers", price: 1304, currency: "XOF", currencyLabel: "FCFA", interval: "30 jours", popular: true, cta: "Choisir Starter", features: ["Davantage de traitements", "Conversions avancées + OCR", "PDF Editor + PDF AI", "Résumés, extraction, traduction", "Smart Compare & Smart Rename", "Batch processing supérieur", "Workflows de base", "Expérience sans publicité"], limits: { maxFileSizeMB: 100, monthlyOperations: 200, maxPagesPerFile: 300, batch: true, workflows: true, aiCredits: 100 } },
  pro: { id: "pro", name: "Pro", tagline: "Meilleur rapport qualité / prix", price: 1967, currency: "XOF", currencyLabel: "FCFA", interval: "30 jours", popular: false, cta: "Choisir Pro", features: ["Tous les outils avancés", "Traitement prioritaire", "Chat avec PDF multi-documents", "Extraction & traduction avancées", "Workflows illimités (quotas raisonnables)", "Batch avancé + signature + formulaires", "Cloud integrations (Drive, Dropbox, OneDrive)", "Stockage supérieur, aucune publicité"], limits: { maxFileSizeMB: 500, monthlyOperations: 10000, maxPagesPerFile: 5000, batch: true, workflows: true, aiCredits: 9999 } },
};

function json(body, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "Authorization, Content-Type, Accept, apikey", "Access-Control-Allow-Methods": "GET,POST,PATCH,PUT,DELETE,OPTIONS", ...extraHeaders },
  });
}

function notConfigured(message) {
  return json({ code: "NOT_CONFIGURED", message }, 503);
}

function getBearer(request) {
  const h = request.headers.get("Authorization") || "";
  return h.startsWith("Bearer ") ? h.slice(7) : null;
}

async function supabase(path, { method = "GET", token, body, prefer } = {}) {
  const headers = { apikey: SUPABASE_ANON_KEY, Accept: "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (prefer) headers.Prefer = prefer;
  const res = await fetch(`${SUPABASE_URL}${path}`, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  return { status: res.status, data, headers: res.headers };
}

function mapDocument(row) {
  if (!row || typeof row !== "object") return row;
  return {
    id: row.id,
    originalName: row.original_name ?? row.originalName ?? "",
    toolId: row.tool_id ?? row.toolId ?? "",
    operation: row.operation ?? "",
    status: row.status ?? "pending",
    fileSize: row.file_size ?? row.fileSize ?? 0,
    fileType: row.file_type ?? row.fileType ?? "",
    resultSize: row.result_size ?? row.resultSize ?? null,
    resultPages: row.result_pages ?? row.resultPages ?? null,
    docLanguage: row.doc_language ?? row.docLanguage ?? null,
    pageFormat: row.page_format ?? row.pageFormat ?? null,
    layoutTemplate: row.layout_template ?? row.layoutTemplate ?? null,
    options: row.options ?? {},
    note: row.note ?? null,
    errorMessage: row.error_message ?? row.errorMessage ?? null,
    createdAt: row.created_at ?? row.createdAt ?? null,
    completedAt: row.completed_at ?? row.completedAt ?? null,
    downloadUrl: row.downloadUrl ?? undefined,
  };
}
function mapTemplate(row) {
  if (!row || typeof row !== "object") return row;
  return {
    id: row.id,
    userId: row.user_id ?? row.userId ?? "",
    name: row.name ?? "",
    toolId: row.tool_id ?? row.toolId ?? "",
    settings: row.settings ?? {},
    createdAt: row.created_at ?? row.createdAt ?? null,
    updatedAt: row.updated_at ?? row.updatedAt ?? null,
  };
}
function mapNotification(row) {
  if (!row || typeof row !== "object") return row;
  return {
    id: row.id,
    title: row.title ?? "",
    message: row.message ?? "",
    read: Boolean(row.read),
    createdAt: row.created_at ?? row.createdAt ?? null,
  };
}
function mapRows(resource, data) {
  const map = resource === "documents" ? mapDocument : resource === "templates" ? mapTemplate : mapNotification;
  if (Array.isArray(data)) return data.map(map);
  return map(data);
}

function isUuid(v) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v || "");
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "Authorization, Content-Type, Accept, apikey", "Access-Control-Allow-Methods": "GET,POST,PATCH,PUT,DELETE,OPTIONS", "Access-Control-Max-Age": "86400" } });
    }

    if (!path.startsWith("/api/v1/")) {
      return env.ASSETS.fetch(request);
    }

    const token = getBearer(request);

    // --- Routes statiques / honnêtes ---
    if (path === "/api/v1/health" && request.method === "GET") {
      return json({ status: "ok", service: "pdfly-api-proxy", time: new Date().toISOString() });
    }
    if (path === "/api/v1/payments/catalog" && request.method === "GET") {
      return json({ plans: PLANS, currency: "XOF", provider: "saspay" });
    }
    if (path === "/api/v1/payments/mine" && request.method === "GET") {
      if (!token) return json({ code: "UNAUTHORIZED", message: "Authentification requise." }, 401);
      return json([]);
    }
    if (path.startsWith("/api/v1/payments/") && path.endsWith("/status") && request.method === "GET") {
      return notConfigured("Le suivi des paiements nécessite le backend PDFly (SasPay).");
    }
    if (path === "/api/v1/payments/checkout" && request.method === "POST") {
      return notConfigured("Les paiements SasPay ne sont pas configurés sur ce déploiement. Contactez l'administrateur.");
    }
    if (path === "/api/v1/payments/webhook/saspay") {
      if (request.method === "GET") {
        return json({ ok: true, message: "Endpoint webhook SasPay PDFly. Utilisez POST (signature HMAC requise)." });
      }
      if (request.method === "POST") {
        const raw = await request.text();
        let payload = null;
        try { payload = JSON.parse(raw); } catch { payload = { raw }; }
        const eventType = (payload && (payload.event_type || payload.event || payload.type || payload.status)) || "unknown";
        const bodyHash = await (async () => {
          const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw || "{}"));
          return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2,"0")).join("");
        })();
        const key = env && env.SUPABASE_SERVICE_ROLE_KEY;
        if (key) {
          const res = await fetch(SUPABASE_URL + "/rest/v1/webhook_events", {
            method: "POST",
            headers: { apikey: key, Authorization: "Bearer " + key, "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=minimal" },
            body: JSON.stringify({ id: crypto.randomUUID(), provider: "saspay", body_hash: bodyHash, event_type: String(eventType).slice(0, 120), status: "received_unverified", error: null, processed_at: null }),
          });
          if (!res.ok && res.status !== 409) {
            // On accuse réception pour éviter les retries SasPay, mais on signale l'absence de stockage.
            return json({ ok: true, received: true, stored: false, verified: false, message: "Webhook reçu (stockage indisponible)." }, 200);
          }
          return json({ ok: true, received: true, stored: true, verified: false });
        }
        return json({ ok: true, received: true, stored: false, verified: false, message: "Webhook reçu (backend de traitement non configuré)." }, 200);
      }
      return json({ code: "METHOD_NOT_ALLOWED", message: "Méthode non autorisée." }, 405);
    }
    if (path === "/api/v1/ai/features" && request.method === "GET") {
      return json({ features: [], configured: false });
    }
    if (path === "/api/v1/ai/run" && request.method === "POST") {
      return notConfigured("PDFly AI n'est pas configuré sur ce déploiement (clé AI manquante).");
    }
    if (path.startsWith("/api/v1/admin/")) {
      return json({ code: "NOT_CONFIGURED", message: "L'administration nécessite le backend PDFly complet." }, 503);
    }
    if (path === "/api/v1/documents/upload-url" && request.method === "POST") {
      return notConfigured("Le stockage serveur n'est pas configuré sur ce déploiement. Utilisez les outils PDF (traitement local navigateur).");
    }
    if (path === "/api/v1/documents/process" && request.method === "POST") {
      return notConfigured("Le traitement serveur n'est pas configuré. Utilisez les outils PDF en local (navigateur).");
    }

    // --- Ressources CRUD via Supabase (RLS) ---
    const match = path.match(/^\/api\/v1\/([a-z-]+)(?:\/([^/]+))?(?:\/([^/]+))?$/);
    if (!match) return json({ code: "NOT_FOUND", message: "Route inconnue." }, 404);
    const resource = match[1];
    const id = match[2];
    const action = match[3];

    if (!(resource in TABLE_MAP)) {
      return json({ code: "NOT_FOUND", message: `Route API non disponible: ${path}` }, 404);
    }
    if (!token) return json({ code: "UNAUTHORIZED", message: "Authentification requise." }, 401);

    const table = TABLE_MAP[resource];

    // GET /documents/:id/download
    if (resource === "documents" && id && action === "download" && request.method === "GET") {
      return notConfigured("Le téléchargement serveur n'est pas disponible (stockage non configuré). Les outils PDF locaux téléchargent directement le résultat.");
    }

    // GET /notifications (list) / documents (list) / templates (list)
    if (!id && request.method === "GET") {
      const params = new URLSearchParams(url.search);
      const limit = Math.min(100, Math.max(1, Number(params.get("limit") || 20)));
      const offset = Math.max(0, Number(params.get("offset") || 0));
      const qs = new URLSearchParams();
      qs.set("select", "*");
      qs.set("order", "created_at.desc");
      qs.set("limit", String(limit));
      qs.set("offset", String(offset));
      // Filtres simples
      for (const key of ["status", "toolId", "tool_id"]) {
        const v = params.get(key);
        if (v) qs.set(key === "toolId" ? "tool_id" : key, `eq.${v}`);
      }
      const r = await supabase(`/rest/v1/${table}?${qs.toString()}`, { token });
      if (r.status >= 400) return json(r.data || { message: "Erreur Supabase" }, r.status);
      const items = mapRows(resource, Array.isArray(r.data) ? r.data : []);
      if (resource === "documents") {
        return json({ items, total: items.length, limit, offset });
      }
      return json(items);
    }

    // GET /resource/:id
    if (id && !action && request.method === "GET") {
      if (!isUuid(id)) return json({ code: "INVALID_ID", message: "Identifiant invalide." }, 400);
      const r = await supabase(`/rest/v1/${table}?id=eq.${encodeURIComponent(id)}&select=*`, { token, prefer: "return=representation" });
      if (r.status >= 400) return json(r.data || { message: "Erreur Supabase" }, r.status);
      const item = Array.isArray(r.data) ? r.data[0] : r.data;
      if (!item) return json({ code: "NOT_FOUND", message: "Introuvable." }, 404);
      return json(mapRows(resource, item));
    }

    // POST /notifications/read-all
    if (resource === "notifications" && id === "read-all" && request.method === "POST") {
      const r = await supabase(`/rest/v1/notifications?read=eq.false`, { method: "PATCH", token, body: { read: true }, prefer: "return=minimal" });
      if (r.status >= 400) return json(r.data || { message: "Erreur Supabase" }, r.status);
      return json({ ok: true });
    }

    // POST /resource (create)
    if (!id && request.method === "POST") {
      let body;
      try { body = await request.json(); } catch { return json({ code: "INVALID_JSON", message: "Corps JSON invalide." }, 400); }
      // Map camelCase keys used by frontend to snake_case columns when needed
      const mapped = { ...body };
      const mapPairs = [
        ["toolId","tool_id"],["userId","user_id"],["originalName","original_name"],["fileSize","file_size"],["fileType","file_type"],
        ["resultSize","result_size"],["resultPages","result_pages"],["docLanguage","doc_language"],["pageFormat","page_format"],
        ["layoutTemplate","layout_template"],["errorMessage","error_message"],["resultKey","result_key"],["createdAt","created_at"],["completedAt","completed_at"],
      ];
      for (const [camel, snake] of mapPairs) { if (mapped[camel] !== undefined && mapped[snake] === undefined) { mapped[snake] = mapped[camel]; delete mapped[camel]; } }
      // Defaults pour pdf_documents
      if (resource === "documents") {
        if (mapped.inputs === undefined) mapped.inputs = {};
        if (mapped.options === undefined) mapped.options = {};
        if (mapped.status === undefined) mapped.status = "completed";
        if (mapped.operation === undefined) mapped.operation = mapped.tool_id || "tool";
        if (mapped.original_name === undefined) mapped.original_name = "document";
        if (mapped.file_size === undefined) mapped.file_size = 0;
        if (mapped.file_type === undefined) mapped.file_type = "application/pdf";
      }
      const r = await supabase(`/rest/v1/${table}`, { method: "POST", token, body: mapped, prefer: "return=representation" });
      if (r.status >= 400) return json(r.data || { message: "Erreur Supabase" }, r.status);
      const item = Array.isArray(r.data) ? r.data[0] : r.data;
      return json(mapRows(resource, item), 201);
    }

    // PATCH /resource/:id
    if (id && !action && (request.method === "PATCH" || request.method === "PUT")) {
      if (!isUuid(id)) return json({ code: "INVALID_ID", message: "Identifiant invalide." }, 400);
      let body;
      try { body = await request.json(); } catch { return json({ code: "INVALID_JSON", message: "Corps JSON invalide." }, 400); }
      const mapped = { ...body };
      if (mapped.toolId && !mapped.tool_id) { mapped.tool_id = mapped.toolId; delete mapped.toolId; }
      const r = await supabase(`/rest/v1/${table}?id=eq.${encodeURIComponent(id)}`, { method: "PATCH", token, body: mapped, prefer: "return=representation" });
      if (r.status >= 400) return json(r.data || { message: "Erreur Supabase" }, r.status);
      const item = Array.isArray(r.data) ? r.data[0] : r.data;
      return json(item ? mapRows(resource, item) : { ok: true });
    }

    // DELETE /resource/:id
    if (id && !action && request.method === "DELETE") {
      if (!isUuid(id)) return json({ code: "INVALID_ID", message: "Identifiant invalide." }, 400);
      const r = await supabase(`/rest/v1/${table}?id=eq.${encodeURIComponent(id)}`, { method: "DELETE", token, prefer: "return=minimal" });
      if (r.status >= 400) return json(r.data || { message: "Erreur Supabase" }, r.status);
      return json({ ok: true });
    }

    return json({ code: "NOT_FOUND", message: "Route API non disponible." }, 404);
  },
};
