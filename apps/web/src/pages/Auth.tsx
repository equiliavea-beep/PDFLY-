import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { ArrowLeft, ArrowRight, Check, KeyRound, Loader2, Lock, Mail, ShieldCheck, Sparkles, User as UserIcon } from "lucide-react";
import {
  forgotPasswordSchema,
  loginSchema,
  passwordSchema,
  registerSchema,
  type LoginInput,
  type RegisterInput,
} from "@pdfly/shared";
import { ApiError, api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { isSupabaseAuthEnabled } from "@/lib/supabaseAuth";
import { Logo } from "@/components/layout";
import { Alert, Button, Field, Input } from "@/components/ui";

function safeNext(raw: string | null): string {
  if (!raw) return "/dashboard";
  if (!raw.startsWith("/") || raw.startsWith("//")) return "/dashboard";
  return raw;
}

function errorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError) return error.message;
  return fallback;
}

/* --------------------------- Google Identity --------------------------- */

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (config: { client_id: string; callback: (response: { credential?: string }) => void }) => void;
          renderButton: (parent: HTMLElement, options: Record<string, unknown>) => void;
        };
      };
    };
  }
}

function GoogleButton({ onCredential, onError }: { onCredential: (credential: string) => void; onError: (message: string) => void }) {
  const clientId = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) ?? "";
  const containerRef = useRef<HTMLDivElement>(null);
  const callbackRef = useRef(onCredential);
  callbackRef.current = onCredential;

  useEffect(() => {
    if (!clientId) return;
    let cancelled = false;
    const render = () => {
      if (cancelled || !containerRef.current || !window.google?.accounts?.id) return;
      try {
        window.google.accounts.id.initialize({
          client_id: clientId,
          callback: (response) => {
            if (response.credential) callbackRef.current(response.credential);
            else onError("Connexion Google annulée.");
          },
        });
        containerRef.current.innerHTML = "";
        window.google.accounts.id.renderButton(containerRef.current, {
          theme: "outline",
          size: "large",
          width: 320,
          text: "continue_with",
          shape: "rect",
        });
      } catch {
        /* le bouton reste masqué si l'initialisation échoue */
      }
    };
    if (window.google?.accounts?.id) {
      render();
    } else {
      const existing = document.querySelector<HTMLScriptElement>('script[data-pdfly-google="true"]');
      if (existing) {
        existing.addEventListener("load", render);
      } else {
        const script = document.createElement("script");
        script.src = "https://accounts.google.com/gsi/client";
        script.async = true;
        script.defer = true;
        script.dataset.pdflyGoogle = "true";
        script.addEventListener("load", render);
        script.addEventListener("error", () => undefined);
        document.head.appendChild(script);
      }
    }
    return () => {
      cancelled = true;
    };
  }, [clientId, onError]);

  if (!clientId) return null;
  return (
    <div>
      <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground">
        <span className="h-px flex-1 bg-border" /> ou <span className="h-px flex-1 bg-border" />
      </div>
      <div ref={containerRef} className="flex justify-center [color-scheme:light]" />
    </div>
  );
}

/* ----------------------------- Auth layout ----------------------------- */

function AuthShell({ children, title, subtitle }: { children: ReactNode; title: string; subtitle: string }) {
  return (
    <div className="grid min-h-[calc(100vh-4rem)] lg:grid-cols-[1fr_1.05fr]">
      <div className="hidden flex-col justify-between border-r border-border bg-secondary/50 p-10 lg:flex xl:p-14">
        <div>
          <span className="eyebrow"><Sparkles className="size-3.5 text-link" /> PDFly Flow</span>
          <h2 className="mt-6 max-w-md text-balance text-4xl font-extrabold leading-[1.08]">
            Tous vos PDF, dans un espace simple et privé.
          </h2>
          <p className="mt-4 max-w-md text-base leading-relaxed text-muted-foreground">
            Fusionnez, divisez, compressez, signez et analysez vos documents avec PDFly AI. Sans installation, avec un historique complet.
          </p>
          <ul className="mt-8 space-y-3.5">
            {[
              "Plan Free à 0 FCFA, sans carte bancaire",
              "20 traitements et 5 crédits PDFly AI par mois",
              "Fichiers privés, liens de téléchargement signés",
              "Paiement Mobile Money ou carte via SasPay",
            ].map((item) => (
              <li key={item} className="flex items-start gap-2.5 text-sm text-muted-foreground">
                <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border border-success/30 bg-[#eefaf3]">
                  <Check className="size-3 text-success" aria-hidden />
                </span>
                {item}
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-lg border border-border bg-white p-5">
          <div className="flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-lg border border-border bg-secondary"><ShieldCheck className="size-5 text-success" /></span>
            <div>
              <p className="text-sm font-semibold">Vos données restent les vôtres</p>
              <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">Stockage privé, accès par liens signés, suppression possible à tout moment.</p>
            </div>
          </div>
        </div>
      </div>

      <div className="flex flex-col px-5 py-10 sm:px-10 lg:py-14">
        <div className="mx-auto w-full max-w-md">
          <div className="mb-8 flex items-center justify-between lg:hidden">
            <Logo />
          </div>
          <h1 className="text-3xl font-extrabold tracking-[-0.03em]">{title}</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{subtitle}</p>
          <div className="mt-7">{children}</div>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------- Login -------------------------------- */

export function LoginPage() {
  const { login, loginWithGoogle, user, loading } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = safeNext(params.get("next"));
  const [error, setError] = useState<string | null>(null);
  const [needsVerification, setNeedsVerification] = useState(false);
  const [googleError, setGoogleError] = useState<string | null>(null);

  const form = useForm<LoginInput>({ resolver: zodResolver(loginSchema), defaultValues: { email: "", password: "" } });

  useEffect(() => {
    if (!loading && user) navigate(next, { replace: true });
  }, [loading, user, navigate, next]);

  const onSubmit = form.handleSubmit(async (values) => {
    setError(null);
    setNeedsVerification(false);
    try {
      await login(values.email, values.password);
      toast.success("Connexion réussie.");
      navigate(next, { replace: true });
    } catch (err) {
      if (err instanceof ApiError && err.code === "EMAIL_NOT_VERIFIED") {
        setNeedsVerification(true);
        setError(err.message);
      } else {
        setError(errorMessage(err, "Connexion impossible. Réessayez."));
      }
    }
  });

  return (
    <AuthShell title="Bon retour parmi nous" subtitle="Connectez-vous pour retrouver vos documents, vos modèles et votre abonnement.">
      <form onSubmit={onSubmit} className="space-y-5" noValidate>
        {params.get("registered") === "1" ? <Alert variant="success">Votre compte est prêt. Vous pouvez vous connecter.</Alert> : null}
        {params.get("reset") === "1" ? <Alert variant="success">Mot de passe réinitialisé. Connectez-vous avec votre nouveau mot de passe.</Alert> : null}
        {error ? (
          <Alert variant={needsVerification ? "warning" : "danger"} title={needsVerification ? "Email non vérifié" : "Connexion impossible"}>
            {error}
            {needsVerification ? (
              <div className="mt-3">
                <Button size="sm" variant="secondary" asChild>
                  <Link to={`/verify-otp?email=${encodeURIComponent(form.getValues("email"))}&next=${encodeURIComponent(next)}`}>
                    Vérifier mon email <ArrowRight />
                  </Link>
                </Button>
              </div>
            ) : null}
          </Alert>
        ) : null}

        <Field label="Adresse email" htmlFor="login-email" error={form.formState.errors.email?.message}>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input id="login-email" type="email" autoComplete="email" placeholder="vous@exemple.com" className="pl-10" {...form.register("email")} />
          </div>
        </Field>

        <Field label="Mot de passe" htmlFor="login-password" error={form.formState.errors.password?.message}>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input id="login-password" type="password" autoComplete="current-password" placeholder="••••••••" className="pl-10" {...form.register("password")} />
          </div>
        </Field>

        <div className="flex justify-end">
          <Link to="/forgot-password" className="text-xs font-medium text-link hover:underline">Mot de passe oublié ?</Link>
        </div>

        <Button type="submit" className="w-full" size="lg" disabled={form.formState.isSubmitting}>
          {form.formState.isSubmitting ? <Loader2 className="animate-spin" /> : <Lock />} Se connecter
        </Button>
      </form>

      <GoogleButton
        onCredential={async (credential) => {
          setError(null);
          setGoogleError(null);
          try {
            await loginWithGoogle(credential);
            toast.success("Connexion Google réussie.");
            navigate(next, { replace: true });
          } catch (err) {
            setError(errorMessage(err, "Connexion Google impossible."));
          }
        }}
        onError={(message) => setGoogleError(message)}
      />
      {googleError ? <div className="mt-3"><Alert variant="warning">{googleError}</Alert></div> : null}

      <p className="mt-7 text-center text-sm text-muted-foreground">
        Pas encore de compte ?{" "}
        <Link to={`/register${params.get("next") ? `?next=${encodeURIComponent(next)}` : ""}`} className="link-inline font-medium">Créer un compte gratuit</Link>
      </p>
    </AuthShell>
  );
}

/* ------------------------------- Register ------------------------------- */

const registerFormSchema = registerSchema
  .extend({ confirmPassword: z.string().min(1, "Confirmez votre mot de passe.") })
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "Les mots de passe ne correspondent pas.",
  });

type RegisterForm = z.infer<typeof registerFormSchema>;

export function RegisterPage() {
  const { register: registerUser, user, loading } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = safeNext(params.get("next"));
  const [error, setError] = useState<string | null>(null);

  const form = useForm<RegisterForm>({
    resolver: zodResolver(registerFormSchema),
    defaultValues: { fullName: "", email: "", password: "", confirmPassword: "" },
  });

  useEffect(() => {
    if (!loading && user) navigate(next, { replace: true });
  }, [loading, user, navigate, next]);

  const onSubmit = form.handleSubmit(async (values) => {
    setError(null);
    try {
      const payload: RegisterInput = { fullName: values.fullName, email: values.email, password: values.password };
      const result = await registerUser(payload);
      if (!result.requiresVerification) {
        toast.success("Compte créé. Vous êtes connecté.");
        navigate(next, { replace: true });
        return;
      }
      if (isSupabaseAuthEnabled) {
        toast.success("Compte créé. Vérifiez votre boîte email pour confirmer votre compte.");
      } else {
        toast.success("Compte créé. Vérifiez votre email pour recevoir le code.");
      }
      navigate(`/verify-otp?email=${encodeURIComponent(result.email)}&next=${encodeURIComponent(next)}`, {
        state: { devCode: result.devCode },
      });
    } catch (err) {
      setError(errorMessage(err, "Création du compte impossible. Réessayez."));
    }
  });

  const passwordValue = form.watch("password");
  const checks = [
    { ok: passwordValue.length >= 8, label: "8 caractères minimum" },
    { ok: /[A-Za-z]/.test(passwordValue), label: "Au moins une lettre" },
    { ok: /[0-9]/.test(passwordValue), label: "Au moins un chiffre" },
  ];

  return (
    <AuthShell title="Créer votre compte gratuit" subtitle="Commencez avec le plan Free : 0 FCFA, 20 traitements et 5 crédits PDFly AI par mois. Aucune carte bancaire requise.">
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        {error ? <Alert variant="danger" title="Inscription impossible">{error}</Alert> : null}

        <Field label="Nom complet" htmlFor="register-name" error={form.formState.errors.fullName?.message}>
          <div className="relative">
            <UserIcon className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input id="register-name" autoComplete="name" placeholder="Awa Sossou" className="pl-10" {...form.register("fullName")} />
          </div>
        </Field>

        <Field
          label="Adresse email"
          htmlFor="register-email"
          error={form.formState.errors.email?.message}
          hint={
            isSupabaseAuthEnabled
              ? "Un email de confirmation vous sera envoyé pour activer votre compte."
              : "Un code à 6 chiffres vous sera envoyé pour vérifier votre adresse."
          }
        >
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input id="register-email" type="email" autoComplete="email" placeholder="vous@exemple.com" className="pl-10" {...form.register("email")} />
          </div>
        </Field>

        <Field label="Mot de passe" htmlFor="register-password" error={form.formState.errors.password?.message}>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input id="register-password" type="password" autoComplete="new-password" placeholder="Créez un mot de passe solide" className="pl-10" {...form.register("password")} />
          </div>
          <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
            {checks.map((check) => (
              <li key={check.label} className={check.ok ? "flex items-center gap-1 text-[11px] text-success" : "flex items-center gap-1 text-[11px] text-muted-foreground"}>
                <Check className="size-3" aria-hidden /> {check.label}
              </li>
            ))}
          </ul>
        </Field>

        <Field label="Confirmer le mot de passe" htmlFor="register-confirm" error={form.formState.errors.confirmPassword?.message}>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input id="register-confirm" type="password" autoComplete="new-password" placeholder="Répétez le mot de passe" className="pl-10" {...form.register("confirmPassword")} />
          </div>
        </Field>

        <Button type="submit" className="mt-2 w-full" size="lg" disabled={form.formState.isSubmitting}>
          {form.formState.isSubmitting ? <Loader2 className="animate-spin" /> : <ArrowRight />} Créer mon compte gratuit
        </Button>
        <p className="text-center text-[11px] leading-relaxed text-muted-foreground">
          En créant un compte, vous acceptez les <Link to="/legal/cgv" className="link-inline">conditions générales de vente</Link> et la{" "}
          <Link to="/legal/confidentialite" className="link-inline">politique de confidentialité</Link>.
        </p>
      </form>

      <p className="mt-6 text-center text-sm text-muted-foreground">
        Vous avez déjà un compte ?{" "}
        <Link to={`/login${params.get("next") ? `?next=${encodeURIComponent(next)}` : ""}`} className="link-inline font-medium">Se connecter</Link>
      </p>
    </AuthShell>
  );
}

/* ------------------------------ Verify OTP ------------------------------ */

const verifyFormSchema = z.object({
  email: z.string().trim().toLowerCase().email("Adresse email invalide"),
  code: z.string().trim().regex(/^\d{6}$/, "Saisissez les 6 chiffres du code."),
});

type VerifyForm = z.infer<typeof verifyFormSchema>;

export function VerifyOtpPage() {
  const [params] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { verifyOtp, resendVerification, user, loading } = useAuth();
  const next = safeNext(params.get("next"));
  const state = (location.state ?? null) as { devCode?: string } | null;
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  const form = useForm<VerifyForm>({
    resolver: zodResolver(verifyFormSchema),
    defaultValues: { email: params.get("email") ?? "", code: "" },
  });

  useEffect(() => {
    if (!loading && user) navigate(next, { replace: true });
  }, [loading, user, navigate, next]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  const onSubmit = form.handleSubmit(async (values) => {
    setError(null);
    setInfo(null);
    try {
      await verifyOtp(values.email, values.code);
      toast.success("Email vérifié. Bienvenue sur PDFly Flow !");
      navigate(next, { replace: true });
    } catch (err) {
      setError(errorMessage(err, "Vérification impossible. Réessayez."));
    }
  });

  const handleResend = async () => {
    const email = form.getValues("email");
    if (!/^\S+@\S+\.\S+$/.test(email)) {
      form.setError("email", { message: "Indiquez votre adresse email pour recevoir un nouveau code." });
      return;
    }
    setResending(true);
    setError(null);
    setInfo(null);
    try {
      await resendVerification(email);
      setInfo(
        isSupabaseAuthEnabled
          ? "Si un compte non confirmé existe pour cet email, un nouvel email de confirmation vient d'être envoyé. Pensez à vérifier vos courriers indésirables."
          : "Si un compte non vérifié existe pour cet email, un nouveau code vient d'être envoyé. Il expire dans 10 minutes.",
      );
      setCooldown(60);
    } catch (err) {
      setError(errorMessage(err, "Impossible d'envoyer un nouveau code."));
    } finally {
      setResending(false);
    }
  };

  return (
    <AuthShell
      title="Vérifiez votre email"
      subtitle={
        isSupabaseAuthEnabled
          ? "Cliquez sur le lien de confirmation reçu par email. Si votre email contient aussi un code à 6 chiffres, saisissez-le ci-dessous."
          : "Saisissez le code à 6 chiffres que nous avons envoyé à votre adresse email. Le code expire au bout de 10 minutes."
      }
    >
      <form onSubmit={onSubmit} className="space-y-5" noValidate>
        {isSupabaseAuthEnabled ? (
          <Alert variant="info">
            Un email de confirmation vient de vous être envoyé. Ouvrez-le et cliquez sur le lien pour activer votre compte.
          </Alert>
        ) : null}
        {state?.devCode ? (
          <Alert variant="info" title="Mode développement">
            Code de vérification (exposé uniquement car AUTH_EXPOSE_DEV_CODES=true) : <span className="font-mono text-base font-bold tracking-widest">{state.devCode}</span>
          </Alert>
        ) : null}
        {info ? <Alert variant="success">{info}</Alert> : null}
        {error ? <Alert variant="danger" title="Code refusé">{error}</Alert> : null}

        <Field label="Adresse email" htmlFor="otp-email" error={form.formState.errors.email?.message}>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input id="otp-email" type="email" autoComplete="email" placeholder="vous@exemple.com" className="pl-10" {...form.register("email")} />
          </div>
        </Field>

        <Field label="Code de vérification (6 chiffres)" htmlFor="otp-code" error={form.formState.errors.code?.message}>
          <Input
            id="otp-code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            placeholder="000000"
            className="h-12 text-center text-xl font-bold tracking-[0.5em]"
            {...form.register("code")}
          />
        </Field>

        <Button type="submit" className="w-full" size="lg" disabled={form.formState.isSubmitting}>
          {form.formState.isSubmitting ? <Loader2 className="animate-spin" /> : <KeyRound />} Vérifier mon email
        </Button>

        <div className="flex items-center justify-between gap-3 text-sm">
          <Button variant="link" onClick={() => void handleResend()} disabled={resending || cooldown > 0}>
            {resending ? "Envoi…" : cooldown > 0 ? `Renvoyer le code (${cooldown} s)` : "Renvoyer le code"}
          </Button>
          <Link to="/login" className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground">
            <ArrowLeft className="size-3.5" /> Retour à la connexion
          </Link>
        </div>
      </form>
    </AuthShell>
  );
}

/* ---------------------------- Forgot password ---------------------------- */

const resetFormSchema = z
  .object({ password: passwordSchema, confirmPassword: z.string().min(1, "Confirmez le mot de passe.") })
  .refine((d) => d.password === d.confirmPassword, { path: ["confirmPassword"], message: "Les mots de passe ne correspondent pas." });
type ResetForm = z.infer<typeof resetFormSchema>;

export function ForgotPasswordPage() {
  const { requestPasswordReset } = useAuth();
  const [sent, setSent] = useState<{ sent: true; devResetUrl?: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const form = useForm<z.infer<typeof forgotPasswordSchema>>({ resolver: zodResolver(forgotPasswordSchema), defaultValues: { email: "" } });

  const onSubmit = form.handleSubmit(async (values) => {
    setError(null);
    try {
      if (isSupabaseAuthEnabled) {
        await requestPasswordReset(values.email);
        setSent({ sent: true });
      } else {
        const result = await api.post<{ sent: true; devResetUrl?: string }>("/auth/forgot-password", values);
        setSent(result);
      }
    } catch (err) {
      setError(errorMessage(err, "Demande impossible pour le moment."));
    }
  });

  return (
    <AuthShell title="Mot de passe oublié" subtitle="Indiquez l'adresse email de votre compte. Si elle correspond à un compte existant, vous recevrez un lien de réinitialisation valable 1 heure.">
      {sent ? (
        <div className="space-y-5">
          <Alert variant="success" title="Demande prise en compte">
            Si un compte existe pour cette adresse, un email de réinitialisation vient d'être envoyé. Pensez à vérifier vos courriers indésirables.
          </Alert>
          {sent.devResetUrl ? (
            <Alert variant="info" title="Mode développement">
              Lien de réinitialisation (exposé uniquement en développement) :{" "}
              <Link to={sent.devResetUrl.replace(/^https?:\/\/[^/]+/, "")} className="link-inline break-all">{sent.devResetUrl}</Link>
            </Alert>
          ) : null}
          <Button variant="secondary" className="w-full" asChild><Link to="/login">Retour à la connexion</Link></Button>
        </div>
      ) : (
        <form onSubmit={onSubmit} className="space-y-5" noValidate>
          {error ? <Alert variant="danger">{error}</Alert> : null}
          <Field label="Adresse email" htmlFor="forgot-email" error={form.formState.errors.email?.message}>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input id="forgot-email" type="email" autoComplete="email" placeholder="vous@exemple.com" className="pl-10" {...form.register("email")} />
            </div>
          </Field>
          <Button type="submit" className="w-full" size="lg" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting ? <Loader2 className="animate-spin" /> : <Mail />} Envoyer le lien de réinitialisation
          </Button>
          <p className="text-center text-sm">
            <Link to="/login" className="inline-flex items-center gap-1.5 font-medium text-muted-foreground hover:text-foreground">
              <ArrowLeft className="size-3.5" /> Retour à la connexion
            </Link>
          </p>
        </form>
      )}
    </AuthShell>
  );
}

export function ResetPasswordPage() {
  const { updatePassword, logout } = useAuth();
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const form = useForm<ResetForm>({
    resolver: zodResolver(resetFormSchema),
    defaultValues: { password: "", confirmPassword: "" },
  });

  const onSubmit = form.handleSubmit(async (values) => {
    setError(null);
    try {
      await updatePassword(values.password);
      if (isSupabaseAuthEnabled) {
        await logout();
      }
      toast.success("Mot de passe réinitialisé.");
      navigate("/login?reset=1", { replace: true });
    } catch (err) {
      setError(errorMessage(err, "Réinitialisation impossible. Le lien est peut-être expiré."));
    }
  });

  return (
    <AuthShell title="Nouveau mot de passe" subtitle="Choisissez un nouveau mot de passe pour votre compte PDFly Flow. Vos autres sessions seront déconnectées.">
      {!token && !isSupabaseAuthEnabled ? (
        <div className="space-y-5">
          <Alert variant="warning" title="Lien incomplet">Ce lien de réinitialisation ne contient pas de jeton valide.</Alert>
          <Button className="w-full" asChild><Link to="/forgot-password">Demander un nouveau lien</Link></Button>
        </div>
      ) : (
        <form onSubmit={onSubmit} className="space-y-5" noValidate>
          {error ? <Alert variant="danger" title="Réinitialisation impossible">{error}</Alert> : null}
          <Field label="Nouveau mot de passe" htmlFor="reset-password" error={form.formState.errors.password?.message} hint="8 caractères minimum, avec au moins une lettre et un chiffre.">
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input id="reset-password" type="password" autoComplete="new-password" placeholder="Nouveau mot de passe" className="pl-10" {...form.register("password")} />
            </div>
          </Field>
          <Field label="Confirmer le mot de passe" htmlFor="reset-confirm" error={form.formState.errors.confirmPassword?.message}>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input id="reset-confirm" type="password" autoComplete="new-password" placeholder="Répétez le mot de passe" className="pl-10" {...form.register("confirmPassword")} />
            </div>
          </Field>
          <Button type="submit" className="w-full" size="lg" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting ? <Loader2 className="animate-spin" /> : <KeyRound />} Réinitialiser mon mot de passe
          </Button>
        </form>
      )}
    </AuthShell>
  );
}

/* ---------------------- Confirmation email Supabase ---------------------- */

export function AuthCallbackPage() {
  const { completeSupabaseCallback } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const startedRef = useRef(false);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    let cancelled = false;
    (async () => {
      try {
        const next = await completeSupabaseCallback();
        if (!cancelled) {
          toast.success("Email confirmé. Bienvenue sur PDFly Flow !");
          navigate(next, { replace: true });
        }
      } catch (err) {
        if (!cancelled) setError(errorMessage(err, "Lien de confirmation invalide ou expiré."));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [completeSupabaseCallback, navigate]);

  return (
    <AuthShell title="Confirmation de votre email" subtitle="Validation de votre lien de confirmation en cours…">
      {error ? (
        <div className="space-y-5">
          <Alert variant="danger" title="Confirmation impossible">{error}</Alert>
          <Button className="w-full" size="lg" asChild>
            <Link to="/login">Aller à la connexion</Link>
          </Button>
          <p className="text-center text-sm text-muted-foreground">
            <Link to="/verify-otp" className="link-inline font-medium">Renvoyer un email de confirmation</Link>
          </p>
        </div>
      ) : (
        <div className="flex items-center gap-3 text-sm text-muted-foreground">
          <Loader2 className="animate-spin" /> Connexion en cours…
        </div>
      )}
    </AuthShell>
  );
}
