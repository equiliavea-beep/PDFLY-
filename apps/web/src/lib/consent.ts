/**
 * Gestion du consentement aux traceurs non essentiels (publicité AdSense, mesure GTM).
 * - Aucun script publicitaire ou analytique n'est chargé avant le choix de l'utilisateur.
 * - Le choix est enregistré localement (localStorage) et transmis à Google Consent Mode v2.
 */

export interface ConsentChoice {
  analytics: boolean;
  advertising: boolean;
}

export interface ConsentRecord extends ConsentChoice {
  version: 1;
  necessary: true;
  decidedAt: string;
}

export const CONSENT_STORAGE_KEY = "pdfly_consent_v1";
export const CONSENT_CHANGE_EVENT = "pdfly:consent-change";
export const CONSENT_OPEN_EVENT = "pdfly:open-consent";
export const GTM_ID = "GTM-KTFGJDSH";
export const ADSENSE_CLIENT = "ca-pub-8634052650473065";

const loaded = { gtm: false, adsense: false };

export function readConsent(): ConsentRecord | null {
  try {
    const raw = window.localStorage.getItem(CONSENT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ConsentRecord> | null;
    if (!parsed || parsed.version !== 1) return null;
    return {
      version: 1,
      necessary: true,
      analytics: parsed.analytics === true,
      advertising: parsed.advertising === true,
      decidedAt: typeof parsed.decidedAt === "string" ? parsed.decidedAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

function getDataLayer(): unknown[] {
  const w = window as unknown as { dataLayer?: unknown[] };
  w.dataLayer = w.dataLayer || [];
  return w.dataLayer;
}

function gtag(...args: unknown[]) {
  getDataLayer().push(args);
}

function pushConsentState(choice: ConsentChoice, mode: "update" | "default") {
  gtag("consent", mode, {
    ad_storage: choice.advertising ? "granted" : "denied",
    ad_user_data: choice.advertising ? "granted" : "denied",
    ad_personalization: choice.advertising ? "granted" : "denied",
    analytics_storage: choice.analytics ? "granted" : "denied",
    functionality_storage: "granted",
    security_storage: "granted",
  });
}

function loadGtm() {
  if (loaded.gtm) return;
  loaded.gtm = true;
  getDataLayer().push({ "gtm.start": new Date().getTime(), event: "gtm.js" });
  const script = document.createElement("script");
  script.async = true;
  script.id = "pdfly-gtm";
  script.src = `https://www.googletagmanager.com/gtm.js?id=${GTM_ID}`;
  document.head.appendChild(script);
}

function loadAdSense() {
  if (loaded.adsense) return;
  loaded.adsense = true;
  const w = window as unknown as { adsbygoogle?: unknown[] };
  w.adsbygoogle = w.adsbygoogle || [];
  const script = document.createElement("script");
  script.async = true;
  script.crossOrigin = "anonymous";
  script.id = "pdfly-adsense";
  script.dataset.consent = "advertising";
  script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE_CLIENT}`;
  document.head.appendChild(script);
}

/** Applique un choix déjà enregistré (charge les scripts autorisés uniquement). */
export function applyConsent(record: ConsentChoice) {
  pushConsentState(record, "update");
  const w = window as unknown as { __pdflyConsent?: ConsentChoice };
  w.__pdflyConsent = { analytics: record.analytics, advertising: record.advertising };
  if (record.analytics) loadGtm();
  if (record.advertising) loadAdSense();
}

/** Enregistre le choix. Si un consentement est retiré après chargement, recharge la page pour l'appliquer strictement. */
export function saveConsent(choice: ConsentChoice): ConsentRecord {
  const previous = readConsent();
  const record: ConsentRecord = {
    version: 1,
    necessary: true,
    analytics: choice.analytics === true,
    advertising: choice.advertising === true,
    decidedAt: new Date().toISOString(),
  };
  try {
    window.localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify(record));
  } catch {
    /* stockage indisponible : le choix reste appliqué pour la session */
  }
  const revoked = Boolean(
    previous &&
      ((previous.analytics && !record.analytics) || (previous.advertising && !record.advertising)),
  );
  window.dispatchEvent(new CustomEvent(CONSENT_CHANGE_EVENT, { detail: record }));
  if (revoked) {
    window.location.reload();
    return record;
  }
  applyConsent(record);
  return record;
}

/** Appelé au démarrage de l'application : applique un choix existant sans afficher la bannière. */
export function initConsent() {
  const stored = readConsent();
  if (stored) applyConsent(stored);
}

export function openConsentManager() {
  window.dispatchEvent(new Event(CONSENT_OPEN_EVENT));
}
