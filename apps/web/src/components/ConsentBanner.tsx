import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Cookie, X } from "lucide-react";
import {
  CONSENT_CHANGE_EVENT,
  CONSENT_OPEN_EVENT,
  readConsent,
  saveConsent,
  type ConsentChoice,
  type ConsentRecord,
} from "@/lib/consent";

/**
 * Bandeau de consentement (Accepter / Refuser / Personnaliser).
 * Affiché tant qu'aucun choix n'a été enregistré, ou rouvert via « Gérer mes cookies ».
 */
export function ConsentBanner() {
  const [record, setRecord] = useState<ConsentRecord | null>(() => readConsent());
  const [open, setOpen] = useState<boolean>(() => readConsent() === null);
  const [personalizing, setPersonalizing] = useState(false);
  const [draft, setDraft] = useState<ConsentChoice>(() => {
    const current = readConsent();
    return { analytics: current?.analytics ?? false, advertising: current?.advertising ?? false };
  });

  useEffect(() => {
    const onConsent = (event: Event) => {
      const detail = (event as CustomEvent<ConsentRecord>).detail;
      setRecord(detail ?? readConsent());
      setOpen(false);
      setPersonalizing(false);
    };
    const onOpen = () => {
      const current = readConsent();
      setDraft({ analytics: current?.analytics ?? false, advertising: current?.advertising ?? false });
      setPersonalizing(true);
      setOpen(true);
    };
    window.addEventListener(CONSENT_CHANGE_EVENT, onConsent);
    window.addEventListener(CONSENT_OPEN_EVENT, onOpen);
    return () => {
      window.removeEventListener(CONSENT_CHANGE_EVENT, onConsent);
      window.removeEventListener(CONSENT_OPEN_EVENT, onOpen);
    };
  }, []);

  const decide = useCallback((choice: ConsentChoice) => {
    saveConsent(choice);
  }, []);

  if (!open) return null;

  return (
    <div
      className="fixed inset-x-0 bottom-0 z-50 border-t border-border bg-white p-4 shadow-[0_-4px_24px_rgba(15,23,42,0.08)] sm:p-5"
      role="dialog"
      aria-modal="false"
      aria-labelledby="consent-title"
      aria-describedby="consent-description"
    >
      <div className="mx-auto max-w-5xl">
        {!personalizing ? (
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start gap-3">
              <span className="hidden size-10 shrink-0 items-center justify-center rounded-lg border border-border bg-secondary sm:flex">
                <Cookie className="size-5 text-foreground" aria-hidden />
              </span>
              <div>
                <h2 id="consent-title" className="text-base font-bold">
                  Votre vie privée
                </h2>
                <p id="consent-description" className="mt-1 text-sm leading-relaxed text-muted-foreground">
                  Nous utilisons des cookies publicitaires (Google AdSense) et de mesure d'audience (Google Tag Manager)
                  uniquement avec votre accord. Vous pouvez accepter, refuser ou personnaliser votre choix à tout moment.
                  Voir la{" "}
                  <Link to="/legal/confidentialite" className="link-inline">
                    politique de confidentialité
                  </Link>
                  .
                </p>
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2">
              <button
                type="button"
                onClick={() => decide({ analytics: false, advertising: false })}
                className="inline-flex h-10 items-center justify-center rounded-lg border border-border bg-white px-4 text-sm font-semibold text-foreground hover:bg-secondary"
              >
                Tout refuser
              </button>
              <button
                type="button"
                onClick={() => {
                  const current = readConsent();
                  setDraft({ analytics: current?.analytics ?? false, advertising: current?.advertising ?? false });
                  setPersonalizing(true);
                }}
                className="inline-flex h-10 items-center justify-center rounded-lg border border-border bg-white px-4 text-sm font-semibold text-foreground hover:bg-secondary"
              >
                Personnaliser
              </button>
              <button
                type="button"
                onClick={() => decide({ analytics: true, advertising: true })}
                className="inline-flex h-10 items-center justify-center rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-[#3fc7e6]"
              >
                Tout accepter
              </button>
            </div>
          </div>
        ) : (
          <div>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="consent-title" className="text-base font-bold">
                  Personnaliser mes choix
                </h2>
                <p id="consent-description" className="mt-1 text-sm text-muted-foreground">
                  Choisissez les traceurs que vous autorisez. Les cookies strictement nécessaires restent toujours actifs.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (record) setOpen(false);
                  else setPersonalizing(false);
                }}
                aria-label="Fermer"
                className="flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="mt-4 space-y-3">
              <label className="flex items-start gap-3 rounded-lg border border-border p-3">
                <input type="checkbox" checked disabled className="mt-0.5 size-4 accent-[#57d2ee]" aria-describedby="consent-necessary-desc" />
                <span>
                  <span className="block text-sm font-semibold">Strictement nécessaires</span>
                  <span id="consent-necessary-desc" className="mt-0.5 block text-xs text-muted-foreground">
                    Connexion, sécurité et mémorisation de votre choix. Toujours actifs.
                  </span>
                </span>
              </label>
              <label className="flex items-start gap-3 rounded-lg border border-border p-3">
                <input
                  type="checkbox"
                  checked={draft.advertising}
                  onChange={(e) => setDraft((d) => ({ ...d, advertising: e.target.checked }))}
                  className="mt-0.5 size-4 accent-[#57d2ee]"
                />
                <span>
                  <span className="block text-sm font-semibold">Publicité (Google AdSense)</span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">
                    Autorise le chargement du script AdSense et les cookies publicitaires (mesure et personnalisation des annonces).
                  </span>
                </span>
              </label>
              <label className="flex items-start gap-3 rounded-lg border border-border p-3">
                <input
                  type="checkbox"
                  checked={draft.analytics}
                  onChange={(e) => setDraft((d) => ({ ...d, analytics: e.target.checked }))}
                  className="mt-0.5 size-4 accent-[#57d2ee]"
                />
                <span>
                  <span className="block text-sm font-semibold">Mesure d'audience (Google Tag Manager)</span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">
                    Autorise le chargement de Google Tag Manager et la mesure statistique de la fréquentation.
                  </span>
                </span>
              </label>
            </div>
            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => decide({ analytics: false, advertising: false })}
                className="inline-flex h-10 items-center justify-center rounded-lg border border-border bg-white px-4 text-sm font-semibold text-foreground hover:bg-secondary"
              >
                Tout refuser
              </button>
              <button
                type="button"
                onClick={() => decide(draft)}
                className="inline-flex h-10 items-center justify-center rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-[#3fc7e6]"
              >
                Enregistrer mes choix
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
