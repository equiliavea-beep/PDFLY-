import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, ChevronDown, FileText, FolderOpen, LayoutDashboard, LogOut, Menu, Shield, Sparkles, Wand2, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { PLANS } from "@pdfly/shared";
import { api, markAllNotificationsRead, type NotificationItem } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { openConsentManager } from "@/lib/consent";
import { ConsentBanner } from "./ConsentBanner";
import { cn, formatDateTime, initials } from "@/lib/utils";
import {
  Badge,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "./ui";

export function Logo({ className }: { className?: string }) {
  return (
    <Link to="/" className={cn("inline-flex items-center gap-2.5", className)} aria-label="PDFly Flow — accueil">
      <span className="relative flex size-9 items-center justify-center rounded-lg border border-border bg-[#0b1220]">
        <svg viewBox="0 0 24 24" className="size-5" aria-hidden>
          <path d="M6 3h8l4 4v13a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z" fill="#ffffff" />
          <path d="M14 3v4h4" fill="none" stroke="#57d2ee" strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M8 12h8M8 16h5" stroke="#0b1220" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      </span>
      <span className="flex items-baseline gap-1.5">
        <span className="text-[19px] font-extrabold tracking-[-0.04em] text-foreground">PDFly</span>
        <span className="rounded border border-border bg-secondary px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
          Flow
        </span>
      </span>
    </Link>
  );
}

const publicNav = [
  { to: "/tools", label: "Outils" },
  { to: "/pricing", label: "Tarifs" },
  { to: "/ai", label: "PDFly AI" },
];

function navClass({ isActive }: { isActive: boolean }): string {
  return cn(
    "rounded-md px-3 py-2 text-sm font-medium transition-colors",
    isActive ? "bg-secondary text-foreground" : "text-muted-foreground hover:bg-secondary hover:text-foreground",
  );
}

function NotificationBell() {
  const queryClient = useQueryClient();
  const { data } = useQuery({
    queryKey: ["notifications"],
    queryFn: () => api.get<NotificationItem[]>("/notifications?limit=20"),
    refetchInterval: 60_000,
  });
  const markAll = useMutation({
    mutationFn: markAllNotificationsRead,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
  });
  const unread = (data ?? []).filter((n) => !n.read).length;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="relative flex size-10 items-center justify-center rounded-lg border border-border bg-white text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
          aria-label={`Notifications${unread > 0 ? ` (${unread} non lues)` : ""}`}
        >
          <Bell className="size-4" />
          {unread > 0 ? (
            <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">
              {unread > 9 ? "9+" : unread}
            </span>
          ) : null}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-[min(360px,calc(100vw-2rem))] p-0">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <p className="text-sm font-bold">Notifications</p>
          <Button
            variant="link"
            className="text-xs"
            disabled={unread === 0 || markAll.isPending}
            onClick={() => {
              markAll.mutate(undefined, {
                onSuccess: () => toast.success("Notifications marquées comme lues."),
                onError: () => toast.error("Impossible de mettre à jour les notifications."),
              });
            }}
          >
            Tout marquer comme lu
          </Button>
        </div>
        <div className="max-h-[360px] overflow-y-auto">
          {(data ?? []).length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-muted-foreground">Aucune notification pour le moment.</p>
          ) : (
            (data ?? []).map((n) => (
              <div key={n.id} className={cn("border-b border-border px-4 py-3 last:border-b-0", !n.read && "bg-accent/60")}>
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-semibold text-foreground">{n.title}</p>
                  {!n.read ? <span className="mt-1.5 size-2 shrink-0 rounded-full bg-primary" aria-label="Non lue" /> : null}
                </div>
                <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">{n.message}</p>
                <p className="mt-1.5 text-[11px] text-muted-foreground">{formatDateTime(n.createdAt)}</p>
              </div>
            ))
          )}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function UserMenu() {
  const { user, entitlements, logout } = useAuth();
  const navigate = useNavigate();
  if (!user) return null;
  const plan = entitlements?.plan ?? "free";
  const planName = PLANS[plan].name;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="flex items-center gap-2 rounded-lg border border-border bg-white py-1.5 pl-1.5 pr-2.5 transition-colors hover:bg-secondary"
          aria-label="Menu du compte"
        >
          <span className="flex size-7 items-center justify-center rounded-md bg-[#0b1220] text-[11px] font-bold text-white">{initials(user.fullName)}</span>
          <span className="hidden max-w-[110px] truncate text-sm font-medium sm:inline">{user.fullName.split(" ")[0]}</span>
          <ChevronDown className="size-3.5 text-muted-foreground" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <div className="px-2.5 py-2">
          <p className="truncate text-sm font-semibold text-foreground">{user.fullName}</p>
          <p className="truncate text-xs text-muted-foreground">{user.email}</p>
          <div className="mt-2 flex items-center gap-1.5">
            <Badge tone={plan === "free" ? "outline" : "primary"}>Plan {planName}</Badge>
            {user.role === "admin" ? <Badge tone="neutral">Admin</Badge> : null}
          </div>
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link to="/dashboard"><LayoutDashboard /> Tableau de bord</Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/documents"><FolderOpen /> Mes documents</Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/templates"><FileText /> Mes modèles</Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/ai"><Sparkles /> PDFly AI</Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/pricing"><Wand2 /> Mon abonnement</Link>
        </DropdownMenuItem>
        {user.role === "admin" ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link to="/admin"><Shield /> Console admin</Link>
            </DropdownMenuItem>
          </>
        ) : null}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={(event) => {
            event.preventDefault();
            void logout().then(() => {
              navigate("/");
              toast.success("Vous êtes déconnecté.");
            });
          }}
        >
          <LogOut /> Se déconnecter
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function SiteLayout() {
  const { user, loading } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const closeMobile = () => setMobileOpen(false);

  return (
    <div className="flex min-h-screen flex-col bg-white">
      <header className="sticky top-0 z-40 border-b border-border bg-white/95 backdrop-blur">
        <div className="page-container flex h-16 items-center justify-between gap-4">
          <div className="flex items-center gap-6">
            <Logo />
            <nav className="hidden items-center gap-1 md:flex" aria-label="Navigation principale">
              {publicNav.map((item) => (
                <NavLink key={item.to} to={item.to} className={navClass}>
                  {item.label}
                </NavLink>
              ))}
              {user ? (
                <>
                  <NavLink to="/dashboard" className={navClass}>
                    Tableau de bord
                  </NavLink>
                  <NavLink to="/documents" className={navClass}>
                    Documents
                  </NavLink>
                </>
              ) : null}
            </nav>
          </div>

          <div className="flex items-center gap-2">
            {loading ? (
              <div className="h-9 w-24 animate-pulse rounded-lg bg-secondary" aria-hidden />
            ) : user ? (
              <>
                <NotificationBell />
                <div className="hidden sm:block">
                  <UserMenu />
                </div>
              </>
            ) : (
              <div className="hidden items-center gap-2 sm:flex">
                <Button variant="ghost" size="sm" asChild>
                  <Link to="/login">Connexion</Link>
                </Button>
                <Button size="sm" asChild>
                  <Link to="/register">Commencer gratuitement</Link>
                </Button>
              </div>
            )}
            <button
              type="button"
              className="flex size-10 items-center justify-center rounded-lg border border-border text-foreground md:hidden"
              aria-label={mobileOpen ? "Fermer le menu" : "Ouvrir le menu"}
              aria-expanded={mobileOpen}
              onClick={() => setMobileOpen((v) => !v)}
            >
              {mobileOpen ? <X className="size-4" /> : <Menu className="size-4" />}
            </button>
          </div>
        </div>

        {mobileOpen ? (
          <div className="border-t border-border bg-white md:hidden">
            <nav className="page-container flex flex-col gap-1 py-4" aria-label="Navigation mobile">
              {publicNav.map((item) => (
                <NavLink key={item.to} to={item.to} className={navClass} onClick={closeMobile}>
                  {item.label}
                </NavLink>
              ))}
              {user ? (
                <>
                  <NavLink to="/dashboard" className={navClass} onClick={closeMobile}>Tableau de bord</NavLink>
                  <NavLink to="/documents" className={navClass} onClick={closeMobile}>Mes documents</NavLink>
                  <NavLink to="/templates" className={navClass} onClick={closeMobile}>Mes modèles</NavLink>
                  {user.role === "admin" ? (
                    <NavLink to="/admin" className={navClass} onClick={closeMobile}>Console admin</NavLink>
                  ) : null}
                  <div className="mt-3 border-t border-border pt-3">
                    <UserMenu />
                  </div>
                </>
              ) : (
                <div className="mt-2 flex flex-col gap-2 border-t border-border pt-4">
                  <Button variant="secondary" asChild>
                    <Link to="/login" onClick={closeMobile}>Connexion</Link>
                  </Button>
                  <Button asChild>
                    <Link to="/register" onClick={closeMobile}>Commencer gratuitement</Link>
                  </Button>
                </div>
              )}
            </nav>
          </div>
        ) : null}
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="border-t border-border bg-white">
        <div className="page-container grid gap-10 py-12 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <Logo />
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-muted-foreground">
              Vos PDF, traités simplement. Fusion, division, compression, PDFly AI et paiements Mobile Money ou carte via SasPay.
            </p>
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-muted-foreground">Produit</p>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li><Link to="/tools" className="text-muted-foreground hover:text-foreground">Tous les outils</Link></li>
              <li><Link to="/pricing" className="text-muted-foreground hover:text-foreground">Tarifs</Link></li>
              <li><Link to="/ai" className="text-muted-foreground hover:text-foreground">PDFly AI</Link></li>
              <li><Link to="/templates" className="text-muted-foreground hover:text-foreground">Modèles enregistrés</Link></li>
            </ul>
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-muted-foreground">Compte</p>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li><Link to="/login" className="text-muted-foreground hover:text-foreground">Connexion</Link></li>
              <li><Link to="/register" className="text-muted-foreground hover:text-foreground">Créer un compte</Link></li>
              <li><Link to="/dashboard" className="text-muted-foreground hover:text-foreground">Tableau de bord</Link></li>
              <li><Link to="/documents" className="text-muted-foreground hover:text-foreground">Historique</Link></li>
            </ul>
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-muted-foreground">Légal</p>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li><Link to="/legal/mentions-legales" className="text-muted-foreground hover:text-foreground">Mentions légales</Link></li>
              <li><Link to="/legal/cgv" className="text-muted-foreground hover:text-foreground">Conditions générales de vente</Link></li>
              <li><Link to="/legal/confidentialite" className="text-muted-foreground hover:text-foreground">Confidentialité</Link></li>
              <li>
                <button type="button" onClick={openConsentManager} className="text-left text-muted-foreground hover:text-foreground">
                  Gérer mes cookies
                </button>
              </li>
              <li><Link to="/ThankYou" className="text-muted-foreground hover:text-foreground">Remerciements</Link></li>
            </ul>
          </div>
        </div>
        <div className="border-t border-border">
          <div className="page-container flex flex-col items-start justify-between gap-2 py-5 text-xs text-muted-foreground sm:flex-row sm:items-center">
            <p>© {new Date().getFullYear()} PDFly Flow. Tous droits réservés.</p>
            <p>Paiements sécurisés par SasPay · Mobile Money & carte bancaire</p>
          </div>
        </div>
      </footer>
      <ConsentBanner />
    </div>
  );
}
