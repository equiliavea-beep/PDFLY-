import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Clock3, CreditCard, Home, Loader2, RefreshCw, Smartphone, XCircle } from "lucide-react";
import { PLANS, formatPrice } from "@pdfly/shared";
import { ApiError, api, type PaymentStatusResponse, type SerializedPayment } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatFcfa, formatDateTime } from "@/lib/utils";
import { Alert, Badge, Button, Spinner, StatusBadge } from "@/components/ui";

const MAX_POLLS = 12;
const POLL_INTERVAL_MS = 3000;

export function PaymentSuccessPage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user, loading, reload } = useAuth();
  const paymentIdParam = params.get("payment_id");

  const [payment, setPayment] = useState<SerializedPayment | null>(null);
  const [plan, setPlan] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [checking, setChecking] = useState(true);
  const [polls, setPolls] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [noPayment, setNoPayment] = useState(false);
  const resolvedIdRef = useRef<string | null>(paymentIdParam);
  const activatedRef = useRef(false);

  // Détermine le paiement à suivre : ?payment_id=... ou dernier paiement en attente de l'utilisateur.
  useEffect(() => {
    if (loading || !user) return;
    let cancelled = false;
    (async () => {
      try {
        if (!resolvedIdRef.current) {
          const mine = await api.get<SerializedPayment[]>("/payments/mine");
          if (cancelled) return;
          const pending = mine.find((p) => p.status === "pending");
          const latest = pending ?? mine[0];
          if (!latest) {
            setNoPayment(true);
            setChecking(false);
            return;
          }
          resolvedIdRef.current = latest.id;
          params.set("payment_id", latest.id);
          setParams(params, { replace: true });
        }
        const id = resolvedIdRef.current;
        if (!id) return;
        const status = await api.get<PaymentStatusResponse>(`/payments/${id}/status`);
        if (cancelled) return;
        setPayment(status.payment);
        setPlan(status.subscription.plan);
        setExpiresAt(status.subscription.expiresAt);
        if (status.payment.status === "success" && !activatedRef.current) {
          activatedRef.current = true;
          void reload();
          void queryClient.invalidateQueries({ queryKey: ["notifications"] });
          void queryClient.invalidateQueries({ queryKey: ["payments", "mine"] });
        }
      } catch (err) {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 404) setNoPayment(true);
        else setError(err instanceof ApiError ? err.message : "Impossible de vérifier le paiement.");
      } finally {
        if (!cancelled) setChecking(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, user]);

  const refreshStatus = useCallback(async () => {
    const id = resolvedIdRef.current;
    if (!id) return;
    try {
      const status = await api.get<PaymentStatusResponse>(`/payments/${id}/status`);
      setPayment(status.payment);
      setPlan(status.subscription.plan);
      setExpiresAt(status.subscription.expiresAt);
      setError(null);
      if (status.payment.status === "success" && !activatedRef.current) {
        activatedRef.current = true;
        void reload();
        void queryClient.invalidateQueries({ queryKey: ["notifications"] });
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Vérification momentanément impossible.");
    }
  }, [queryClient, reload]);

  // Interrogation toutes les 3 secondes, 12 fois maximum, tant que le paiement est en attente.
  useEffect(() => {
    if (loading || !user || !payment || payment.status !== "pending") return;
    if (polls >= MAX_POLLS) return;
    const timer = window.setTimeout(() => {
      setPolls((n) => n + 1);
      void refreshStatus();
    }, POLL_INTERVAL_MS);
    return () => window.clearTimeout(timer);
  }, [loading, user, payment, polls, refreshStatus]);

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <Spinner className="size-6" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="page-container max-w-xl py-16 text-center">
        <h1 className="text-2xl font-extrabold">Connexion requise</h1>
        <p className="mt-2 text-sm text-muted-foreground">Connectez-vous avec le compte utilisé pour le paiement afin de suivre son état.</p>
        <Button className="mt-6" asChild>
          <Link to={`/login?next=${encodeURIComponent(`/payment/success${paymentIdParam ? `?payment_id=${paymentIdParam}` : ""}`)}`}>Se connecter</Link>
        </Button>
      </div>
    );
  }

  if (checking) {
    return (
      <div className="page-container flex min-h-[50vh] max-w-xl flex-col items-center justify-center py-16 text-center">
        <Spinner className="size-6" />
        <p className="mt-4 text-sm text-muted-foreground">Vérification de votre paiement…</p>
      </div>
    );
  }

  if (noPayment) {
    return (
      <div className="page-container max-w-xl py-16 text-center">
        <span className="mx-auto flex size-14 items-center justify-center rounded-lg border border-border bg-secondary"><CreditCard className="size-6 text-muted-foreground" /></span>
        <h1 className="mt-5 text-2xl font-extrabold">Aucun paiement à afficher</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">Aucun paiement récent n'a été trouvé sur votre compte. Choisissez une offre pour commencer.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Button asChild><Link to="/pricing">Voir les offres</Link></Button>
          <Button variant="secondary" asChild><Link to="/dashboard">Tableau de bord</Link></Button>
        </div>
      </div>
    );
  }

  const status = payment?.status ?? "pending";

  return (
    <div className="page-container max-w-2xl py-12 sm:py-16">
      <div className="rounded-lg border border-border bg-white p-6 sm:p-10">
        {status === "success" ? (
          <div className="text-center">
            <span className="mx-auto flex size-16 items-center justify-center rounded-lg border border-success/30 bg-[#eefaf3]">
              <CheckCircle2 className="size-8 text-success" aria-hidden />
            </span>
            <h1 className="mt-5 text-2xl font-extrabold sm:text-3xl">Paiement confirmé</h1>
            <p className="mt-3 text-base text-muted-foreground">
              Votre plan <span className="font-bold text-foreground">{PLANS[(plan as keyof typeof PLANS) ?? "starter"]?.name ?? plan}</span> est actif pour 30 jours.
            </p>
            <div className="mx-auto mt-7 max-w-md divide-y divide-border rounded-lg border border-border text-left text-sm">
              <div className="flex items-center justify-between gap-3 px-4 py-3"><span className="text-muted-foreground">Plan</span><span className="font-semibold">{PLANS[payment!.plan].name}</span></div>
              <div className="flex items-center justify-between gap-3 px-4 py-3"><span className="text-muted-foreground">Montant</span><span className="font-semibold">{formatFcfa(payment!.amount)}</span></div>
              <div className="flex items-center justify-between gap-3 px-4 py-3"><span className="text-muted-foreground">Moyen de paiement</span><span className="font-semibold">{payment!.network === "card" ? "Carte bancaire" : payment!.network}</span></div>
              <div className="flex items-center justify-between gap-3 px-4 py-3"><span className="text-muted-foreground">Confirmé le</span><span className="font-semibold">{formatDateTime(payment!.paidAt ?? payment!.createdAt)}</span></div>
              {expiresAt ? (
                <div className="flex items-center justify-between gap-3 px-4 py-3"><span className="text-muted-foreground">Valable jusqu'au</span><span className="font-semibold">{new Date(expiresAt).toLocaleDateString("fr-FR", { day: "2-digit", month: "long", year: "numeric" })}</span></div>
              ) : null}
            </div>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Button onClick={() => navigate("/dashboard")}>Aller au tableau de bord</Button>
              <Button variant="secondary" asChild><Link to="/tools">Utiliser les outils</Link></Button>
            </div>
          </div>
        ) : status === "failed" || status === "cancelled" ? (
          <div className="text-center">
            <span className="mx-auto flex size-16 items-center justify-center rounded-lg border border-destructive/30 bg-[#fdf0f0]">
              <XCircle className="size-8 text-destructive" aria-hidden />
            </span>
            <h1 className="mt-5 text-2xl font-extrabold sm:text-3xl">Paiement non abouti</h1>
            <p className="mt-3 text-base text-muted-foreground">Aucun montant n'a été prélevé.</p>
            {payment?.failureReason ? (
              <div className="mx-auto mt-5 max-w-md">
                <Alert variant="warning">{payment.failureReason}</Alert>
              </div>
            ) : null}
            <div className="mx-auto mt-6 max-w-md rounded-lg border border-border px-4 py-3 text-left text-sm">
              <div className="flex items-center justify-between gap-3"><span className="text-muted-foreground">Référence</span><span className="font-mono text-xs">{payment?.id.slice(0, 8)}…</span></div>
              <div className="mt-2 flex items-center justify-between gap-3"><span className="text-muted-foreground">Statut</span><StatusBadge status={status} /></div>
            </div>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Button asChild><Link to={`/pricing?plan=${payment?.plan ?? "starter"}`}>Réessayer</Link></Button>
              <Button variant="secondary" asChild><Link to="/dashboard">Aller au tableau de bord</Link></Button>
            </div>
          </div>
        ) : (
          <div className="text-center">
            <span className="mx-auto flex size-16 items-center justify-center rounded-lg border border-[#bfe9f4] bg-[#f3fbfd]">
              {payment?.network === "card" ? <CreditCard className="size-8 text-link" aria-hidden /> : <Smartphone className="size-8 text-link" aria-hidden />}
            </span>
            <h1 className="mt-5 text-2xl font-extrabold sm:text-3xl">Confirmez sur votre téléphone</h1>
            <p className="mx-auto mt-3 max-w-md text-base leading-relaxed text-muted-foreground">
              {payment?.network === "card"
                ? "Finalisez le paiement sur la page sécurisée SasPay puis revenez sur cette page. Nous vérifions automatiquement sa confirmation."
                : "Validez la demande de paiement reçue sur votre téléphone (ou sur la page SasPay). Dès confirmation, votre plan est activé automatiquement."}
            </p>
            <div className="mx-auto mt-7 flex max-w-md items-center justify-between gap-3 rounded-lg border border-border px-4 py-3 text-left text-sm">
              <div>
                <p className="font-semibold">{PLANS[payment!.plan].name} · {formatPrice(PLANS[payment!.plan])}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">Référence {payment!.id.slice(0, 8)}… · {payment!.network}</p>
              </div>
              <Badge tone="warning"><Loader2 className="size-3 animate-spin" /> En attente</Badge>
            </div>
            <div className="mx-auto mt-5 max-w-md">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1.5"><Clock3 className="size-3.5" /> Vérification automatique toutes les 3 s</span>
                <span>{Math.min(polls, MAX_POLLS)}/{MAX_POLLS}</span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${Math.min(100, (polls / MAX_POLLS) * 100)}%` }} />
              </div>
            </div>
            {error ? <div className="mx-auto mt-4 max-w-md"><Alert variant="warning">{error}</Alert></div> : null}
            {polls >= MAX_POLLS ? (
              <div className="mx-auto mt-5 max-w-md">
                <Alert variant="info" title="Toujours en attente ?">
                  La confirmation peut prendre quelques minutes. Vérifiez votre téléphone, puis actualisez le statut. Si le paiement a été débité sans activation, contactez le support avec votre référence.
                </Alert>
              </div>
            ) : null}
            <div className="mt-7 flex flex-wrap justify-center gap-3">
              <Button variant="secondary" onClick={() => { setPolls(0); void refreshStatus(); }}>
                <RefreshCw /> Actualiser le statut
              </Button>
              <Button variant="ghost" asChild><Link to="/dashboard">Mes paiements</Link></Button>
            </div>
            <p className="mt-6 text-xs leading-relaxed text-muted-foreground">
              Vous fermez cette page ? Votre paiement reste suivi côté serveur (webhook SasPay + revérification périodique). Retrouvez son état dans « Mes paiements ».
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

export function PaymentCancelPage() {
  return (
    <div className="page-container max-w-2xl py-12 sm:py-16">
      <div className="rounded-lg border border-border bg-white p-6 text-center sm:p-10">
        <span className="mx-auto flex size-16 items-center justify-center rounded-lg border border-border bg-secondary">
          <XCircle className="size-8 text-muted-foreground" aria-hidden />
        </span>
        <h1 className="mt-5 text-2xl font-extrabold sm:text-3xl">Paiement annulé</h1>
        <p className="mt-3 text-base text-muted-foreground">Aucun montant n'a été prélevé. Vous pouvez reprendre votre souscription à tout moment.</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Button asChild><Link to="/pricing">Retour aux offres</Link></Button>
          <Button variant="secondary" asChild><Link to="/dashboard">Tableau de bord</Link></Button>
        </div>
      </div>
    </div>
  );
}

/** Page de remerciement minimale conservée de la référence d'origine. */
export function ThankYouPage() {
  return (
    <div className="page-container flex min-h-[60vh] max-w-xl flex-col items-center justify-center py-16 text-center">
      <span className="flex size-16 items-center justify-center rounded-lg border border-success/30 bg-[#eefaf3]">
        <CheckCircle2 className="size-8 text-success" aria-hidden />
      </span>
      <h1 className="mt-6 text-3xl font-extrabold">Thank you for your purchase</h1>
      <p className="mt-3 text-base text-muted-foreground">Your payment was received.</p>
      <Button className="mt-8" asChild>
        <Link to="/"><Home /> Back to home</Link>
      </Button>
    </div>
  );
}
