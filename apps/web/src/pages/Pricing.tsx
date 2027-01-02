import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import {
  ArrowRight,
  Building2,
  Check,
  CreditCard,
  Globe2,
  Info,
  Loader2,
  Lock,
  ShieldCheck,
  Smartphone,
} from "lucide-react";
import {
  CARD_NETWORK,
  PLANS,
  PLAN_ORDER,
  SASPAY_COUNTRIES,
  formatPrice,
  isValidPhone,
  type PlanId,
} from "@pdfly/shared";
import { ApiError, api, startCheckout } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { cn, formatDate } from "@/lib/utils";
import {
  Alert,
  Badge,
  Button,
  Card,
  Dialog,
  DialogContent,
  Field,
  Input,
  PageHeader,
  Select,
} from "@/components/ui";

interface CatalogResponse {
  countries: typeof SASPAY_COUNTRIES;
  cardNetwork: typeof CARD_NETWORK;
}

const checkoutFormSchema = z
  .object({
    country: z.string().min(2, "Choisissez votre pays."),
    network: z.string().min(2, "Choisissez un moyen de paiement."),
    phone: z.string().trim().min(6, "Numéro de téléphone requis.").max(24, "Numéro trop long."),
  })
  .superRefine((value, ctx) => {
    if (!isValidPhone(value.phone)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["phone"], message: "Numéro invalide (6 à 20 chiffres, indicatif + accepté)." });
    }
  });

type CheckoutForm = z.infer<typeof checkoutFormSchema>;

const COMPARISON_ROWS: Array<{ label: string; render: (plan: PlanId) => string }> = [
  { label: "Prix", render: (p) => `${PLANS[p].price === 0 ? "0" : PLANS[p].price.toLocaleString("fr-FR").replace(/\u202f|\u00a0/g, " ")} FCFA` },
  { label: "Durée", render: (p) => (p === "free" ? "Sans limite" : "30 jours") },
  { label: "Taille max par fichier", render: (p) => `${PLANS[p].limits.maxFileSizeMB} Mo` },
  { label: "Traitements inclus", render: (p) => `${PLANS[p].limits.monthlyOperations.toLocaleString("fr-FR")} / ${p === "free" ? "mois" : "période de 30 jours"}` },
  { label: "Pages max par fichier", render: (p) => PLANS[p].limits.maxPagesPerFile.toLocaleString("fr-FR") },
  { label: "Crédits PDFly AI par mois", render: (p) => PLANS[p].limits.aiCredits.toLocaleString("fr-FR") },
  { label: "Traitement par lot", render: (p) => (PLANS[p].limits.batch ? "Inclus" : "Non") },
  { label: "Workflows", render: (p) => (PLANS[p].limits.workflows ? "Inclus" : "Non") },
];

export default function PricingPage() {
  const { user, entitlements, reload } = useAuth();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [selectedPlan, setSelectedPlan] = useState<"starter" | "pro" | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const catalogQuery = useQuery({
    queryKey: ["payments", "catalog"],
    queryFn: () => api.get<CatalogResponse>("/payments/catalog"),
    staleTime: 5 * 60_000,
  });
  const countries = catalogQuery.data?.countries?.length ? catalogQuery.data.countries : SASPAY_COUNTRIES;
  const cardNetwork = catalogQuery.data?.cardNetwork ?? CARD_NETWORK;

  const verifiedUser = Boolean(user?.emailVerified);

  const form = useForm<CheckoutForm>({
    resolver: zodResolver(checkoutFormSchema),
    defaultValues: { country: "CI", network: "wave_ci", phone: "" },
  });

  const watchedCountry = form.watch("country");
  const watchedNetwork = form.watch("network");
  const countryDef = countries.find((c) => c.code === watchedCountry);
  const isCard = watchedNetwork === cardNetwork.code;

  // Ouvre automatiquement le paiement si l'URL contient ?plan=starter|pro et que l'utilisateur est connecté.
  useEffect(() => {
    const planParam = params.get("plan");
    if ((planParam === "starter" || planParam === "pro") && verifiedUser && !dialogOpen && selectedPlan === null) {
      setSelectedPlan(planParam);
      setDialogOpen(true);
    }
  }, [params, verifiedUser, dialogOpen, selectedPlan]);

  // Met à jour le réseau par défaut quand le pays change.
  useEffect(() => {
    const c = countries.find((item) => item.code === watchedCountry);
    if (!c) return;
    if (watchedNetwork === cardNetwork.code) return;
    if (!c.networks.some((n) => n.code === watchedNetwork)) {
      form.setValue("network", c.networks[0]?.code ?? cardNetwork.code, { shouldValidate: true });
    }
  }, [watchedCountry, countries, watchedNetwork, cardNetwork.code, form]);

  const planDef = selectedPlan ? PLANS[selectedPlan] : null;
  const currentPlan: PlanId = entitlements?.plan ?? "free";

  const openCheckout = (plan: "starter" | "pro") => {
    if (!user) {
      toast.message("Connexion requise", { description: "Connectez-vous ou créez un compte pour souscrire à un abonnement." });
      navigate(`/login?next=${encodeURIComponent(`/pricing?plan=${plan}`)}`);
      return;
    }
    if (!user.emailVerified) {
      toast.error("Vérifiez votre adresse email avant de souscrire.");
      navigate(`/verify-otp?email=${encodeURIComponent(user.email)}&next=${encodeURIComponent(`/pricing?plan=${plan}`)}`);
      return;
    }
    setSubmitError(null);
    setSelectedPlan(plan);
    setDialogOpen(true);
  };

  const handleDialogChange = (open: boolean) => {
    setDialogOpen(open);
    if (!open) {
      setSubmitError(null);
      const next = new URLSearchParams(params);
      next.delete("plan");
      setParams(next, { replace: true });
      setSelectedPlan(null);
    }
  };

  const onSubmit = form.handleSubmit(async (values) => {
    if (!selectedPlan) return;
    setSubmitError(null);
    setSubmitting(true);
    try {
      const result = await startCheckout({
        planId: selectedPlan,
        country: values.country,
        network: values.network,
        phone: values.phone.trim(),
      });
      if (result.checkoutUrl && /^https?:\/\//i.test(result.checkoutUrl)) {
        window.location.assign(result.checkoutUrl);
        return;
      }
      // Pas de page hébergée (ex. certains paiements Mobile Money) : on suit la confirmation par vérification serveur.
      setDialogOpen(false);
      navigate(`/payment/success?payment_id=${encodeURIComponent(result.paymentId)}`);
    } catch (error) {
      if (error instanceof ApiError) {
        setSubmitError(error.message);
        if (error.code === "PAYMENTS_NOT_CONFIGURED") {
          toast.error("Paiements SasPay non configurés sur cette instance.");
        }
      } else {
        setSubmitError("Impossible d'initier le paiement pour le moment.");
      }
    } finally {
      setSubmitting(false);
    }
  });

  const networkOptions = useMemo(() => {
    const c = countries.find((item) => item.code === watchedCountry);
    return c ? c.networks : [];
  }, [countries, watchedCountry]);

  return (
    <div className="pb-4">
      <div className="page-container py-10 sm:py-14">
        <PageHeader
          eyebrow="Tarifs"
          title="Choisissez le plan qui vous ressemble"
          description="Des prix clairs en FCFA, sans engagement. Le plan Free est gratuit pour toujours ; Starter et Pro sont facturés pour 30 jours via SasPay."
        />

        {entitlements ? (
          <div className="mt-6 flex flex-col gap-3 rounded-lg border border-border bg-secondary/50 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm">
              Votre plan actuel : <span className="font-bold">{PLANS[currentPlan].name}</span>
              {entitlements.expiresAt ? ` · actif jusqu'au ${formatDate(entitlements.expiresAt)}` : " · sans expiration"}
              <span className="text-muted-foreground"> · {entitlements.usage.operationsThisMonth}/{entitlements.limits.monthlyOperations} traitements {entitlements.plan === "free" ? "ce mois" : "sur la période"}</span>
            </p>
            <Button variant="secondary" size="sm" onClick={() => void reload()}>Actualiser mon plan</Button>
          </div>
        ) : null}

        <div className="mt-10 grid gap-5 lg:grid-cols-3">
          {(["free", "starter", "pro"] as PlanId[])
            .sort((a, b) => PLAN_ORDER[a] - PLAN_ORDER[b])
            .map((planId) => {
              const def = PLANS[planId];
              const isCurrent = Boolean(user) && currentPlan === planId;
              return (
                <div
                  key={planId}
                  className={cn(
                    "relative flex flex-col rounded-lg border bg-white p-6 sm:p-7",
                    def.popular ? "border-[#57d2ee] ring-1 ring-[#57d2ee]" : "border-border",
                  )}
                >
                  {def.popular ? (
                    <span className="absolute -top-3 left-6 rounded-md bg-primary px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-primary-foreground">
                      Le plus choisi
                    </span>
                  ) : null}
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-xl font-extrabold">{def.name}</h2>
                    {isCurrent ? <Badge tone="success">Votre plan</Badge> : planId === "free" ? <Badge tone="outline">Gratuit</Badge> : <Badge tone="primary">{def.interval}</Badge>}
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">{def.tagline}</p>
                  <p className="mt-6 flex items-baseline gap-1.5">
                    <span className="text-[42px] font-extrabold leading-none tracking-[-0.04em]">
                      {def.price === 0 ? "0" : def.price.toLocaleString("fr-FR").replace(/\u202f|\u00a0/g, " ")}
                    </span>
                    <span className="text-sm font-semibold text-muted-foreground">{def.currencyLabel}{def.price > 0 ? " / 30 jours" : ""}</span>
                  </p>
                  <ul className="mt-6 flex-1 space-y-2.5">
                    {def.features.map((feature) => (
                      <li key={feature} className="flex items-start gap-2 text-sm text-muted-foreground">
                        <Check className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
                        <span>{feature}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-6 rounded-lg border border-border bg-secondary/50 p-3.5 text-xs text-muted-foreground">
                    <p className="flex justify-between gap-2"><span>Fichiers</span><span className="font-semibold text-foreground">≤ {def.limits.maxFileSizeMB} Mo</span></p>
                    <p className="mt-1.5 flex justify-between gap-2"><span>Traitements inclus</span><span className="font-semibold text-foreground">{def.limits.monthlyOperations.toLocaleString("fr-FR")} / {def.id === "free" ? "mois" : "30 jours"}</span></p>
                    <p className="mt-1.5 flex justify-between gap-2"><span>Pages / fichier</span><span className="font-semibold text-foreground">{def.limits.maxPagesPerFile.toLocaleString("fr-FR")}</span></p>
                    <p className="mt-1.5 flex justify-between gap-2"><span>Crédits PDFly AI</span><span className="font-semibold text-foreground">{def.limits.aiCredits.toLocaleString("fr-FR")}</span></p>
                  </div>
                  {planId === "free" ? (
                    user ? (
                      <Button className="mt-5 w-full" variant="secondary" disabled={currentPlan === "free"}>
                        {currentPlan === "free" ? "Plan actuel" : "Inclus dans votre compte"}
                      </Button>
                    ) : (
                      <Button className="mt-5 w-full" variant="secondary" asChild>
                        <Link to="/register">Créer un compte gratuit</Link>
                      </Button>
                    )
                  ) : (
                    <Button
                      className="mt-5 w-full"
                      variant={def.popular ? "primary" : "secondary"}
                      disabled={isCurrent}
                      onClick={() => openCheckout(planId)}
                    >
                      {isCurrent ? "Plan actuel" : `${def.cta} · ${formatPrice(def)}`}
                    </Button>
                  )}
                </div>
              );
            })}
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-3">
          <div className="flex items-start gap-3 rounded-lg border border-border p-4">
            <Smartphone className="mt-0.5 size-5 shrink-0 text-link" aria-hidden />
            <div>
              <p className="text-sm font-semibold">Mobile Money</p>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">Orange Money, MTN MoMo, Moov Money, Wave, M-Pesa et autres selon votre pays, via SasPay.</p>
            </div>
          </div>
          <div className="flex items-start gap-3 rounded-lg border border-border p-4">
            <CreditCard className="mt-0.5 size-5 shrink-0 text-link" aria-hidden />
            <div>
              <p className="text-sm font-semibold">Carte bancaire</p>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">Paiement par carte via la page sécurisée SasPay. Le montant est traité par SasPay selon sa devise de carte.</p>
            </div>
          </div>
          <div className="flex items-start gap-3 rounded-lg border border-border p-4">
            <ShieldCheck className="mt-0.5 size-5 shrink-0 text-link" aria-hidden />
            <div>
              <p className="text-sm font-semibold">Activation vérifiée</p>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">Votre abonnement n'est activé qu'après vérification du paiement auprès de SasPay. Aucun prélèvement récurrent caché.</p>
            </div>
          </div>
        </div>

        {/* Tableau comparatif */}
        <div className="mt-14">
          <h2 className="text-2xl font-extrabold tracking-[-0.03em]">Comparer les offres en détail</h2>
          <div className="mt-5 overflow-x-auto rounded-lg border border-border">
            <table className="w-full min-w-[620px] text-left text-sm">
              <thead className="bg-secondary/60 text-xs uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="px-5 py-3.5 font-semibold">Fonctionnalité</th>
                  {(["free", "starter", "pro"] as PlanId[]).map((p) => (
                    <th key={p} className="px-5 py-3.5 font-semibold">{PLANS[p].name}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {COMPARISON_ROWS.map((row) => (
                  <tr key={row.label}>
                    <td className="px-5 py-3.5 font-medium text-foreground">{row.label}</td>
                    {(["free", "starter", "pro"] as PlanId[]).map((p) => (
                      <td key={p} className={cn("px-5 py-3.5 text-muted-foreground", currentPlan === p && "bg-accent/40 font-semibold text-foreground")}>
                        {row.render(p)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Moyens de paiement & pays */}
        <div className="mt-14 grid gap-8 lg:grid-cols-2">
          <div>
            <h2 className="text-2xl font-extrabold tracking-[-0.03em]">Pays et réseaux disponibles</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              SasPay couvre les paiements Mobile Money dans les pays suivants. La carte bancaire est disponible partout où SasPay la propose.
            </p>
            <div className="mt-5 grid gap-2 sm:grid-cols-2">
              {countries.map((country) => (
                <div key={country.code} className="rounded-lg border border-border px-3.5 py-3">
                  <p className="flex items-center justify-between text-sm font-semibold"><span>{country.name}</span><span className="text-xs font-normal text-muted-foreground">{country.dial}</span></p>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{country.networks.map((n) => n.name).join(", ")}</p>
                </div>
              ))}
            </div>
          </div>
          <div>
            <h2 className="text-2xl font-extrabold tracking-[-0.03em]">Questions sur le paiement</h2>
            <div className="mt-5 divide-y divide-border rounded-lg border border-border">
              {[
                {
                  q: "Quand mon plan est-il activé ?",
                  a: "Dès que SasPay confirme le paiement (statut SUCCESS) lors de la vérification serveur. En général quelques secondes après la confirmation sur votre téléphone ou sur la page de paiement.",
                },
                {
                  q: "Je n'ai pas été redirigé après avoir payé, que faire ?",
                  a: "Restez sur la page de confirmation : elle interroge le serveur toutes les 3 secondes. Vous pouvez aussi retrouver l'état de votre paiement dans « Mes paiements » sur votre tableau de bord.",
                },
                {
                  q: "Le paiement a échoué ou a été annulé.",
                  a: "Aucun montant n'est prélevé en cas d'échec ou d'annulation. Vous pouvez relancer un paiement depuis cette page ou votre tableau de bord.",
                },
                {
                  q: "Mon abonnement se renouvelle-t-il automatiquement ?",
                  a: "Non. Starter et Pro sont des abonnements de 30 jours sans reconduction automatique. À l'expiration, votre compte revient au plan Free.",
                },
                {
                  q: "Puis-je payer par carte bancaire ?",
                  a: "Oui, sélectionnez « Carte bancaire (USD) » dans le formulaire de paiement. Vous serez redirigé vers la page sécurisée SasPay pour saisir vos informations de carte.",
                },
              ].map((item) => (
                <details key={item.q} className="group px-4 py-3.5">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold marker:hidden">
                    {item.q}
                    <span className="text-lg font-normal text-muted-foreground transition-transform group-open:rotate-45" aria-hidden>+</span>
                  </summary>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Dialog de paiement */}
      <Dialog open={dialogOpen} onOpenChange={handleDialogChange}>
        <DialogContent
          title={planDef ? `Souscrire au plan ${planDef.name}` : "Souscrire"}
          description={planDef ? `${formatPrice(planDef)} pour 30 jours · paiement sécurisé par SasPay.` : undefined}
          className="flex max-h-[85vh] flex-col overflow-hidden"
        >
          {planDef && selectedPlan ? (
            <form onSubmit={onSubmit} className="flex min-h-0 flex-1 flex-col" noValidate>
              <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
              <div className="flex items-center justify-between rounded-lg border border-border bg-secondary/50 px-4 py-3">
                <div>
                  <p className="text-sm font-bold">PDFly Flow {planDef.name}</p>
                  <p className="text-xs text-muted-foreground">Abonnement 30 jours · sans reconduction automatique</p>
                </div>
                <p className="text-right text-sm font-extrabold">{formatPrice(planDef)}</p>
              </div>

              <Field label="Pays" htmlFor="checkout-country" error={form.formState.errors.country?.message}>
                <Select id="checkout-country" {...form.register("country")} disabled={submitting}>
                  {countries.map((c) => (
                    <option key={c.code} value={c.code}>{c.name} ({c.dial})</option>
                  ))}
                  <option value="CI" hidden>…</option>
                </Select>
              </Field>

              <Field label="Moyen de paiement" htmlFor="checkout-network" error={form.formState.errors.network?.message}>
                <Select id="checkout-network" {...form.register("network")} disabled={submitting}>
                  <optgroup label="Mobile Money">
                    {networkOptions.map((network) => (
                      <option key={network.code} value={network.code}>{network.name}</option>
                    ))}
                  </optgroup>
                  <optgroup label="Carte bancaire">
                    <option value={cardNetwork.code}>{cardNetwork.name}</option>
                  </optgroup>
                </Select>
              </Field>

              <Field
                label={isCard ? "Téléphone (pour le reçu et la vérification)" : "Numéro de téléphone Mobile Money"}
                htmlFor="checkout-phone"
                error={form.formState.errors.phone?.message}
                hint={
                  isCard
                    ? "Vous serez redirigé vers la page de paiement sécurisée SasPay pour saisir votre carte."
                    : `Saisissez le numéro associé à votre compte ${countryDef?.name ?? "Mobile Money"} (indicatif ${countryDef?.dial ?? ""} accepté).`
                }
              >
                <Input
                  id="checkout-phone"
                  type="tel"
                  autoComplete="tel"
                  placeholder={countryDef ? `${countryDef.dial} 07 00 00 00 00` : "+225 07 00 00 00 00"}
                  {...form.register("phone")}
                  disabled={submitting}
                />
              </Field>

              {isCard ? (
                <Alert variant="info">
                  <span className="flex gap-2"><CreditCard className="mt-0.5 size-4 shrink-0" /> Le paiement par carte est traité par SasPay sur sa page sécurisée. Le montant affiché en FCFA est converti par SasPay selon les règles de votre carte ; le montant réellement débité figure sur la page SasPay avant validation.</span>
                </Alert>
              ) : (
                <Alert variant="info">
                  <span className="flex gap-2"><Smartphone className="mt-0.5 size-4 shrink-0" /> Après validation, vous serez redirigé vers SasPay ou invité à confirmer le paiement sur votre téléphone. Ne fermez pas la page de confirmation.</span>
                </Alert>
              )}

              {submitError ? <Alert variant="danger" title="Paiement impossible">{submitError}</Alert> : null}

              <div className="rounded-lg border border-border p-3 text-xs leading-relaxed text-muted-foreground">
                <p className="flex items-start gap-2"><Lock className="mt-0.5 size-3.5 shrink-0 text-success" /> Vos informations de paiement sont saisies uniquement chez SasPay. PDFly Flow ne stocke jamais votre code Mobile Money ni votre numéro de carte.</p>
              </div>

              </div>

              {/* Footer de validation — toujours visible */}
              <div className="mt-4 shrink-0 border-t border-border bg-white pt-3.5">
                <div className="mb-3 flex items-center justify-between gap-3 rounded-lg border border-primary/50 bg-primary/5 px-3.5 py-3">
                  <div className="min-w-0">
                    <p className="text-sm font-extrabold tracking-[-0.01em] text-foreground">Plan {planDef.name} · 30 jours</p>
                    <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">Sans reconduction automatique · activation après vérification du paiement par SasPay</p>
                  </div>
                  <p className="shrink-0 text-xl font-extrabold tracking-[-0.02em] text-foreground">{formatPrice(planDef)}</p>
                </div>
                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                  <Button type="button" variant="secondary" onClick={() => handleDialogChange(false)} disabled={submitting}>Annuler</Button>
                  <Button type="submit" disabled={submitting} data-testid="checkout-submit" className="w-full sm:w-auto">
                    {submitting ? <Loader2 className="animate-spin" /> : <Lock />}
                    {submitting ? "Initialisation du paiement…" : `Valider l'achat — ${formatPrice(planDef)}`}
                  </Button>
                </div>
                <p className="mt-2.5 text-center text-[11px] leading-relaxed text-muted-foreground">
                  En validant, vous acceptez les <Link to="/legal/cgv" className="link-inline">conditions générales de vente</Link>. Activation uniquement après vérification du paiement auprès de SasPay.
                </p>
              </div>
            </form>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
