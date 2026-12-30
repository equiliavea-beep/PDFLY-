import { lazy, Suspense, useEffect, type ReactNode } from "react";
import { Link, Navigate, Outlet, Route, Routes, useLocation } from "react-router-dom";
import { ShieldAlert } from "lucide-react";
import { getTool } from "@pdfly/shared";
import { useAuth } from "@/lib/auth";
import { SiteLayout } from "@/components/layout";
import { Button, Spinner } from "@/components/ui";

/* ------------------------------ Pages ------------------------------ */

const HomePage = lazy(() => import("@/pages/Home"));
const ToolsPage = lazy(() => import("@/pages/Tools"));
const ToolWorkspacePage = lazy(() => import("@/pages/ToolWorkspace"));
const PricingPage = lazy(() => import("@/pages/Pricing"));
const DashboardPage = lazy(() => import("@/pages/Dashboard"));
const DocumentsPage = lazy(() => import("@/pages/Documents"));
const TemplatesPage = lazy(() => import("@/pages/Templates"));
const AiPage = lazy(() => import("@/pages/Ai"));
const LegalPage = lazy(() => import("@/pages/Legal"));
const NotFoundPage = lazy(() => import("@/pages/NotFound"));

const LoginPage = lazy(() => import("@/pages/Auth").then((m) => ({ default: m.LoginPage })));
const RegisterPage = lazy(() => import("@/pages/Auth").then((m) => ({ default: m.RegisterPage })));
const VerifyOtpPage = lazy(() => import("@/pages/Auth").then((m) => ({ default: m.VerifyOtpPage })));
const ForgotPasswordPage = lazy(() => import("@/pages/Auth").then((m) => ({ default: m.ForgotPasswordPage })));
const ResetPasswordPage = lazy(() => import("@/pages/Auth").then((m) => ({ default: m.ResetPasswordPage })));
const AuthCallbackPage = lazy(() => import("@/pages/Auth").then((m) => ({ default: m.AuthCallbackPage })));

const PaymentSuccessPage = lazy(() => import("@/pages/PaymentResult").then((m) => ({ default: m.PaymentSuccessPage })));
const PaymentCancelPage = lazy(() => import("@/pages/PaymentResult").then((m) => ({ default: m.PaymentCancelPage })));
const ThankYouPage = lazy(() => import("@/pages/PaymentResult").then((m) => ({ default: m.ThankYouPage })));

const AdminLayout = lazy(() => import("@/pages/Admin").then((m) => ({ default: m.AdminLayout })));
const AdminOverviewPage = lazy(() => import("@/pages/Admin").then((m) => ({ default: m.AdminOverviewPage })));
const AdminActivityPage = lazy(() => import("@/pages/Admin").then((m) => ({ default: m.AdminActivityPage })));
const AdminUsersPage = lazy(() => import("@/pages/Admin").then((m) => ({ default: m.AdminUsersPage })));
const AdminPaymentsPage = lazy(() => import("@/pages/Admin").then((m) => ({ default: m.AdminPaymentsPage })));

/* ----------------------------- Guards ----------------------------- */

function FullPageLoader() {
  return (
    <div className="flex min-h-[55vh] items-center justify-center">
      <Spinner className="size-6" />
    </div>
  );
}

function Lazy({ children }: { children: ReactNode }) {
  return <Suspense fallback={<FullPageLoader />}>{children}</Suspense>;
}

/** Exige une session authentifiée ; sinon redirige vers /login avec le chemin de retour. */
function RequireAuth() {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <FullPageLoader />;
  if (!user) {
    const next = `${location.pathname}${location.search}`;
    return <Navigate to={`/login?next=${encodeURIComponent(next)}`} replace />;
  }
  return <Outlet />;
}

/** Exige le rôle administrateur (contrôlé côté serveur sur chaque route /admin). */
function RequireAdmin() {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <FullPageLoader />;
  if (!user) {
    const next = `${location.pathname}${location.search}`;
    return <Navigate to={`/login?next=${encodeURIComponent(next)}`} replace />;
  }
  if (user.role !== "admin") {
    return (
      <div className="page-container flex min-h-[55vh] max-w-xl flex-col items-center justify-center py-16 text-center">
        <span className="flex size-16 items-center justify-center rounded-lg border border-destructive/30 bg-[#fdf0f0]">
          <ShieldAlert className="size-8 text-destructive" aria-hidden />
        </span>
        <h1 className="mt-5 text-2xl font-extrabold">Accès réservé aux administrateurs</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Votre compte ne dispose pas du rôle administrateur. Cette zone est protégée côté serveur : toute requête aux routes d'administration est refusée pour votre compte.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Button asChild><Link to="/dashboard">Retour au tableau de bord</Link></Button>
          <Button variant="secondary" asChild><Link to="/">Accueil</Link></Button>
        </div>
      </div>
    );
  }
  return <Outlet />;
}

/* ----------------------------- Routes ----------------------------- */

/** Met à jour le titre de l'onglet lors de la navigation côté client. */
function useDocumentTitle() {
  const { pathname } = useLocation();
  useEffect(() => {
    let title = "PDFly SmartFlow — SaaS d'outils PDF en ligne : fusion, division, compression, signature, PDF AI";
    if (pathname === "/tools") title = "Tous les outils PDF en ligne — PDFly SmartFlow";
    else if (pathname.startsWith("/tools/")) {
      const tool = getTool(pathname.split("/")[2]);
      if (tool) title = `${tool.name} en ligne — PDFly SmartFlow`;
    } else if (pathname === "/pricing") title = "Tarifs PDFly SmartFlow — Free 0 FCFA, Starter 1 304 FCFA, Pro 1 967 FCFA";
    else if (pathname === "/ai") title = "PDFly AI — résumé, extraction et traduction de documents | PDFly SmartFlow";
    else if (pathname.startsWith("/legal/")) title = "Informations légales — PDFly SmartFlow";
    else if (pathname === "/login") title = "Connexion — PDFly SmartFlow";
    else if (pathname === "/register") title = "Créer un compte gratuit — PDFly SmartFlow";
    document.title = title;
  }, [pathname]);
}

export default function App() {
  useDocumentTitle();
  return (
    <Lazy>
      <Routes>
        <Route element={<SiteLayout />}>
          <Route index element={<HomePage />} />
          <Route path="tools" element={<ToolsPage />} />
          <Route path="pricing" element={<PricingPage />} />
          <Route path="legal" element={<Navigate to="/legal/mentions-legales" replace />} />
          <Route path="legal/:doc" element={<LegalPage />} />

          {/* Authentification */}
          <Route path="login" element={<LoginPage />} />
          <Route path="register" element={<RegisterPage />} />
          <Route path="verify-otp" element={<VerifyOtpPage />} />
          <Route path="forgot-password" element={<ForgotPasswordPage />} />
          <Route path="reset-password" element={<ResetPasswordPage />} />
          <Route path="auth/callback" element={<AuthCallbackPage />} />

          {/* Paiement */}
          <Route path="payment/success" element={<PaymentSuccessPage />} />
          <Route path="payment/cancel" element={<PaymentCancelPage />} />
          <Route path="payment" element={<Navigate to="/pricing" replace />} />
          <Route path="ThankYou" element={<ThankYouPage />} />

          {/* Espace connecté */}
          <Route path="tools/:id" element={<ToolWorkspacePage />} />
          <Route element={<RequireAuth />}>
            <Route path="dashboard" element={<DashboardPage />} />
            <Route path="documents" element={<DocumentsPage />} />
            <Route path="templates" element={<TemplatesPage />} />
            <Route path="ai" element={<AiPage />} />
          </Route>

          {/* Administration */}
          <Route path="admin" element={<RequireAdmin />}>
            <Route element={<AdminLayout />}>
              <Route index element={<AdminOverviewPage />} />
              <Route path="activity" element={<AdminActivityPage />} />
              <Route path="users" element={<AdminUsersPage />} />
              <Route path="payments" element={<AdminPaymentsPage />} />
            </Route>
          </Route>

          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </Lazy>
  );
}
