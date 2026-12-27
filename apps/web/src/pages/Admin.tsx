import { useEffect, useMemo, useState } from "react";
import { Link, NavLink, Outlet } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Activity,
  ArrowLeft,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Download,
  FileSpreadsheet,
  FileText,
  Loader2,
  RefreshCw,
  Search,
  Shield,
  ShieldCheck,
  UserCog,
  Users,
  X,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { PLANS, PLAN_ORDER, formatBytes, type PlanId } from "@pdfly/shared";
import {
  ApiError,
  api,
  downloadAdminExport,
  type AdminActivityRow,
  type AdminPaymentRow,
  type AdminStats,
  type AdminUserRow,
} from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { cn, formatDate, formatDateTime, formatFcfa, formatMoney, formatPercent, humanAction } from "@/lib/utils";
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Dialog,
  DialogContent,
  EmptyState,
  Field,
  Input,
  Label,
  PageHeader,
  Select,
  Skeleton,
  StatusBadge,
} from "@/components/ui";

const CHART_COLORS = {
  primary: "#57d2ee",
  link: "#0299e0",
  dark: "#0b1220",
  slate: "#94a3b8",
  green: "#16a34a",
  red: "#dc2626",
  amber: "#d97706",
  violet: "#7c3aed",
};

const TOOLTIP_STYLE = {
  borderRadius: 10,
  border: "1px solid #e2e8f0",
  boxShadow: "none",
  fontSize: 12,
  background: "#ffffff",
} as const;

function TableShell({ children }: { children: React.ReactNode }) {
  return <div className="overflow-x-auto">{children}</div>;
}

function Pager({
  total,
  limit,
  offset,
  onChange,
  busy,
}: {
  total: number;
  limit: number;
  offset: number;
  onChange: (offset: number) => void;
  busy?: boolean;
}) {
  const from = total === 0 ? 0 : offset + 1;
  const to = Math.min(offset + limit, total);
  return (
    <div className="flex flex-col items-center justify-between gap-3 border-t border-border px-5 py-3.5 text-sm text-muted-foreground sm:flex-row">
      <p>{from}–{to} sur {total.toLocaleString("fr-FR")}</p>
      <div className="flex items-center gap-2">
        <Button variant="secondary" size="sm" onClick={() => onChange(Math.max(0, offset - limit))} disabled={offset === 0 || busy}>
          <ChevronLeft /> Précédent
        </Button>
        <Button variant="secondary" size="sm" onClick={() => onChange(offset + limit)} disabled={offset + limit >= total || busy}>
          Suivant <ChevronRight />
        </Button>
      </div>
    </div>
  );
}

/* ============================== Layout ============================== */

const ADMIN_NAV = [
  { to: "/admin", label: "Vue d'ensemble", icon: BarChart3, end: true },
  { to: "/admin/activity", label: "Activité", icon: Activity, end: false },
  { to: "/admin/users", label: "Utilisateurs", icon: Users, end: false },
  { to: "/admin/payments", label: "Paiements", icon: CreditCard, end: false },
];

export function AdminLayout() {
  return (
    <div className="page-container py-8 sm:py-10">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.14em] text-muted-foreground">
            <Shield className="size-3.5" /> Administration
          </p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-[-0.03em]">Console d'administration</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            Pilotage de PDFly Flow : indicateurs, activité, utilisateurs et paiements SasPay. Toutes les actions sont contrôlées côté serveur et journalisées.
          </p>
        </div>
        <Button variant="secondary" asChild>
          <Link to="/dashboard"><ArrowLeft /> Mon espace</Link>
        </Button>
      </div>

      <nav className="mt-7 flex gap-1 overflow-x-auto border-b border-border" aria-label="Navigation administration">
        {ADMIN_NAV.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  "-mb-px inline-flex shrink-0 items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold transition-colors",
                  isActive
                    ? "border-[#57d2ee] text-foreground"
                    : "border-transparent text-muted-foreground hover:border-border hover:text-foreground",
                )
              }
            >
              <Icon className="size-4" /> {item.label}
            </NavLink>
          );
        })}
      </nav>

      <div className="mt-7">
        <Outlet />
      </div>
    </div>
  );
}

/* ============================== Overview ============================== */

function ExportButton({ type, label }: { type: string; label: string }) {
  const [busy, setBusy] = useState(false);
  return (
    <Button
      variant="secondary"
      size="sm"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          await downloadAdminExport(type);
          toast.success(`Export « ${label} » téléchargé.`);
        } catch (error) {
          toast.error(error instanceof ApiError ? error.message : "Export impossible.");
        } finally {
          setBusy(false);
        }
      }}
    >
      {busy ? <Loader2 className="animate-spin" /> : <Download />} {label}
    </Button>
  );
}

export function AdminOverviewPage() {
  const { data, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["admin", "stats"],
    queryFn: () => api.get<AdminStats>("/admin/stats"),
    refetchInterval: 60_000,
  });

  if (isLoading) {
    return (
      <div className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-32 w-full" />
          ))}
        </div>
        <div className="grid gap-5 lg:grid-cols-2">
          <Skeleton className="h-80 w-full" />
          <Skeleton className="h-80 w-full" />
        </div>
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="space-y-4">
        <Alert variant="danger" title="Chargement impossible">Les statistiques d'administration n'ont pas pu être récupérées.</Alert>
        <Button variant="secondary" onClick={() => void refetch()}><RefreshCw /> Réessayer</Button>
      </div>
    );
  }

  const { kpis, mrr } = data;
  const totalRevenueXof = kpis.revenueByCurrency.find((r) => r.currency === "XOF");
  const otherRevenues = kpis.revenueByCurrency.filter((r) => r.currency !== "XOF");
  const conversionRate = kpis.users > 0 ? ((mrr.starter > 0 ? 1 : 0) * 0) : 0; // remplacé ci-dessous
  void conversionRate;
  const paidActive = data.activeSubscriptions.filter((s) => s.plan !== "free").reduce((sum, s) => sum + s.count, 0);
  const paidShare = kpis.users > 0 ? (paidActive / kpis.users) * 100 : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">
          Dernière génération : {formatDateTime(data.generatedAt)} · actualisation automatique toutes les 60 s
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => void refetch()} disabled={isFetching}>
            <RefreshCw className={isFetching ? "animate-spin" : undefined} /> Actualiser
          </Button>
          <ExportButton type="history" label="Historique complet" />
        </div>
      </div>

      {/* KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardContent className="py-5">
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Revenus encaissés</p>
              <CreditCard className="size-4 text-muted-foreground" />
            </div>
            <p className="mt-3 text-2xl font-extrabold tracking-[-0.03em]">{totalRevenueXof ? formatFcfa(totalRevenueXof.amount) : "0 FCFA"}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              {totalRevenueXof ? `${totalRevenueXof.count} paiement(s) réussi(s) en XOF` : "Aucun paiement réussi pour le moment"}
            </p>
            {otherRevenues.length > 0 ? (
              <p className="mt-1.5 text-[11px] text-muted-foreground">
                Autres devises : {otherRevenues.map((r) => `${formatMoney(r.amount, r.currency)} (${r.count})`).join(" · ")}
              </p>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="py-5">
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">MRR estimé (XOF)</p>
              <BarChart3 className="size-4 text-muted-foreground" />
            </div>
            <p className="mt-3 text-2xl font-extrabold tracking-[-0.03em]">{formatFcfa(mrr.total)}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Starter {formatFcfa(mrr.starter)} + Pro {formatFcfa(mrr.pro)}
            </p>
            <p className="mt-1.5 text-[11px] text-muted-foreground">Abonnements actifs × prix mensuel (30 jours)</p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="py-5">
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Utilisateurs</p>
              <Users className="size-4 text-muted-foreground" />
            </div>
            <p className="mt-3 text-2xl font-extrabold tracking-[-0.03em]">{kpis.users.toLocaleString("fr-FR")}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              {paidActive.toLocaleString("fr-FR")} abonnement(s) payant(s) actif(s) · {formatPercent(paidShare)} des comptes
            </p>
            <p className="mt-1.5 text-[11px] text-muted-foreground">
              Free {data.activeSubscriptions.find((s) => s.plan === "free")?.count ?? 0} · Starter {data.activeSubscriptions.find((s) => s.plan === "starter")?.count ?? 0} · Pro {data.activeSubscriptions.find((s) => s.plan === "pro")?.count ?? 0}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="py-5">
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Documents traités</p>
              <FileText className="size-4 text-muted-foreground" />
            </div>
            <p className="mt-3 text-2xl font-extrabold tracking-[-0.03em]">
              {kpis.completedDocuments.toLocaleString("fr-FR")}
              <span className="text-base font-semibold text-muted-foreground"> / {kpis.documents.toLocaleString("fr-FR")}</span>
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Taux de réussite {formatPercent(kpis.documents > 0 ? (kpis.completedDocuments / kpis.documents) * 100 : 0)} · {kpis.pendingPayments} paiement(s) en attente
            </p>
            <p className="mt-1.5 text-[11px] text-muted-foreground">{kpis.payments.toLocaleString("fr-FR")} paiement(s) confirmé(s) au total</p>
          </CardContent>
        </Card>
      </div>

      {/* Charts */}
      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Revenus encaissés en XOF (6 mois)</CardTitle>
            <CardDescription>Somme des paiements au statut « réussi », par mois de création (UTC).</CardDescription>
          </CardHeader>
          <CardContent className="pt-4">
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.revenueByMonth} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 12, fill: "#64748b" }} axisLine={{ stroke: "#e2e8f0" }} tickLine={false} />
                  <YAxis tick={{ fontSize: 12, fill: "#64748b" }} axisLine={false} tickLine={false} tickFormatter={(v: number) => (v >= 1000 ? `${Math.round(v / 1000)}k` : String(v))} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(value) => [formatFcfa(Number(value)), "Revenus"]} labelStyle={{ fontWeight: 700, color: "#0b1220" }} />
                  <Bar dataKey="xof" name="Revenus XOF" fill={CHART_COLORS.primary} radius={[6, 6, 0, 0]} maxBarSize={44} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Abonnements souscrits par mois (6 mois)</CardTitle>
            <CardDescription>Nombre d'abonnements Starter et Pro créés chaque mois (hors plan Free).</CardDescription>
          </CardHeader>
          <CardContent className="pt-4">
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.subscriptionsByMonth} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 12, fill: "#64748b" }} axisLine={{ stroke: "#e2e8f0" }} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: "#64748b" }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} labelStyle={{ fontWeight: 700, color: "#0b1220" }} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="starter" name="Starter" stackId="subs" fill={CHART_COLORS.primary} maxBarSize={44} />
                  <Bar dataKey="pro" name="Pro" stackId="subs" fill={CHART_COLORS.dark} radius={[6, 6, 0, 0]} maxBarSize={44} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Activité de traitement (14 jours)</CardTitle>
            <CardDescription>Documents créés par jour, répartition réussis / échoués / en cours.</CardDescription>
          </CardHeader>
          <CardContent className="pt-4">
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data.docsByDay} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#64748b" }} axisLine={{ stroke: "#e2e8f0" }} tickLine={false} interval="preserveStartEnd" />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: "#64748b" }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} labelStyle={{ fontWeight: 700, color: "#0b1220" }} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Line type="monotone" dataKey="completed" name="Terminés" stroke={CHART_COLORS.green} strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="failed" name="Échoués" stroke={CHART_COLORS.red} strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="other" name="En cours / attente" stroke={CHART_COLORS.amber} strokeWidth={2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Répartition des abonnements actifs</CardTitle>
            <CardDescription>Comptes actifs par plan effectif (Free = comptes sans abonnement payant actif).</CardDescription>
          </CardHeader>
          <CardContent className="pt-4">
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={data.activeSubscriptions}
                    dataKey="count"
                    nameKey="label"
                    innerRadius={55}
                    outerRadius={88}
                    paddingAngle={2}
                    stroke="#ffffff"
                  >
                    {data.activeSubscriptions.map((entry) => (
                      <Cell
                        key={entry.plan}
                        fill={entry.plan === "pro" ? CHART_COLORS.dark : entry.plan === "starter" ? CHART_COLORS.primary : CHART_COLORS.slate}
                      />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={TOOLTIP_STYLE} labelStyle={{ fontWeight: 700, color: "#0b1220" }} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Tables récentes */}
      <div className="grid gap-5 xl:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-3">
            <div>
              <CardTitle>Paiements récents</CardTitle>
              <CardDescription>8 derniers paiements toutes devises.</CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <ExportButton type="payments" label="CSV" />
              <Button variant="ghost" size="sm" asChild><Link to="/admin/payments">Tout voir</Link></Button>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            {data.recentPayments.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-muted-foreground">Aucun paiement enregistré.</p>
            ) : (
              <TableShell>
                <table className="w-full min-w-[620px] text-left text-sm">
                  <thead className="border-b border-border bg-secondary/40 text-xs uppercase tracking-wider text-muted-foreground">
                    <tr>
                      <th className="px-5 py-2.5 font-semibold">Utilisateur</th>
                      <th className="px-4 py-2.5 font-semibold">Plan</th>
                      <th className="px-4 py-2.5 font-semibold">Montant</th>
                      <th className="px-4 py-2.5 font-semibold">Statut</th>
                      <th className="px-5 py-2.5 font-semibold">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {data.recentPayments.map((p) => (
                      <tr key={p.id}>
                        <td className="max-w-[180px] px-5 py-2.5"><p className="truncate font-medium">{p.userEmail}</p></td>
                        <td className="px-4 py-2.5">{PLANS[p.plan]?.name ?? p.plan}</td>
                        <td className="whitespace-nowrap px-4 py-2.5">{formatMoney(p.amount, p.currency)}</td>
                        <td className="px-4 py-2.5"><StatusBadge status={p.status} /></td>
                        <td className="whitespace-nowrap px-5 py-2.5 text-muted-foreground">{formatDate(p.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableShell>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-3">
            <div>
              <CardTitle>Derniers utilisateurs</CardTitle>
              <CardDescription>6 comptes créés le plus récemment.</CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild><Link to="/admin/users">Tout voir</Link></Button>
          </CardHeader>
          <CardContent className="p-0">
            {data.recentUsers.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-muted-foreground">Aucun utilisateur.</p>
            ) : (
              <ul className="divide-y divide-border">
                {data.recentUsers.map((u) => (
                  <li key={u.id} className="flex items-center justify-between gap-3 px-5 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{u.fullName}</p>
                      <p className="truncate text-xs text-muted-foreground">{u.email}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {u.role === "admin" ? <Badge tone="primary"><Shield className="size-3" /> Admin</Badge> : null}
                      <span className="text-xs text-muted-foreground">{formatDate(u.createdAt)}</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-3">
            <div>
              <CardTitle>Derniers documents traités</CardTitle>
              <CardDescription>8 traitements les plus récents, tous utilisateurs.</CardDescription>
            </div>
            <ExportButton type="documents" label="CSV" />
          </CardHeader>
          <CardContent className="p-0">
            {data.recentDocuments.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-muted-foreground">Aucun document traité.</p>
            ) : (
              <TableShell>
                <table className="w-full min-w-[560px] text-left text-sm">
                  <thead className="border-b border-border bg-secondary/40 text-xs uppercase tracking-wider text-muted-foreground">
                    <tr>
                      <th className="px-5 py-2.5 font-semibold">Document</th>
                      <th className="px-4 py-2.5 font-semibold">Utilisateur</th>
                      <th className="px-4 py-2.5 font-semibold">Statut</th>
                      <th className="px-5 py-2.5 font-semibold">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {data.recentDocuments.map((d) => (
                      <tr key={d.id}>
                        <td className="max-w-[200px] px-5 py-2.5">
                          <p className="truncate font-medium">{d.originalName}</p>
                          <p className="truncate text-xs text-muted-foreground">{d.operation} · {formatBytes(d.fileSize)}</p>
                        </td>
                        <td className="max-w-[170px] truncate px-4 py-2.5 text-muted-foreground">{d.userEmail}</td>
                        <td className="px-4 py-2.5"><StatusBadge status={d.status} /></td>
                        <td className="whitespace-nowrap px-5 py-2.5 text-muted-foreground">{formatDate(d.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableShell>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-3">
            <div>
              <CardTitle>Derniers abonnements</CardTitle>
              <CardDescription>6 abonnements les plus récents.</CardDescription>
            </div>
            <ExportButton type="subscriptions" label="CSV" />
          </CardHeader>
          <CardContent className="p-0">
            {data.recentSubscriptions.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-muted-foreground">Aucun abonnement payant enregistré.</p>
            ) : (
              <TableShell>
                <table className="w-full min-w-[560px] text-left text-sm">
                  <thead className="border-b border-border bg-secondary/40 text-xs uppercase tracking-wider text-muted-foreground">
                    <tr>
                      <th className="px-5 py-2.5 font-semibold">Utilisateur</th>
                      <th className="px-4 py-2.5 font-semibold">Plan</th>
                      <th className="px-4 py-2.5 font-semibold">Statut</th>
                      <th className="px-4 py-2.5 font-semibold">Expiration</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {data.recentSubscriptions.map((s) => (
                      <tr key={s.id}>
                        <td className="max-w-[200px] px-5 py-2.5">
                          <p className="truncate font-medium">{s.userName}</p>
                          <p className="truncate text-xs text-muted-foreground">{s.userEmail}</p>
                        </td>
                        <td className="px-4 py-2.5">{PLANS[s.plan]?.name ?? s.plan}</td>
                        <td className="px-4 py-2.5"><StatusBadge status={s.status} /></td>
                        <td className="whitespace-nowrap px-4 py-2.5 text-muted-foreground">{s.expiresAt ? formatDate(s.expiresAt) : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableShell>
            )}
          </CardContent>
        </Card>

        <Card className="xl:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between gap-3">
            <div>
              <CardTitle>Activité récente</CardTitle>
              <CardDescription>10 dernières actions journalisées sur la plateforme.</CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <ExportButton type="activity" label="CSV" />
              <Button variant="ghost" size="sm" asChild><Link to="/admin/activity">Journal complet</Link></Button>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            {data.latestActivity.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-muted-foreground">Aucune activité enregistrée.</p>
            ) : (
              <ul className="divide-y divide-border">
                {data.latestActivity.map((a) => (
                  <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-sm">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="rounded-md border border-border bg-secondary px-2 py-0.5 text-xs font-semibold">{humanAction(a.action)}</span>
                      <span className="truncate text-muted-foreground">{a.userEmail ?? "Système"}</span>
                    </div>
                    <span className="text-xs text-muted-foreground">{formatDateTime(a.createdAt)}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border px-4 py-3 text-xs text-muted-foreground">
        <span>Exports disponibles : utilisateurs, paiements, documents, abonnements, activité, historique complet.</span>
        <div className="flex flex-wrap gap-2">
          <ExportButton type="users" label="Utilisateurs" />
          <ExportButton type="payments" label="Paiements" />
          <ExportButton type="documents" label="Documents" />
          <ExportButton type="subscriptions" label="Abonnements" />
          <ExportButton type="activity" label="Activité" />
        </div>
      </div>
    </div>
  );
}

/* ============================== Activity ============================== */

interface ActivityListResponse {
  items: AdminActivityRow[];
  total: number;
  limit: number;
  offset: number;
  searchLimited?: boolean;
}

export function AdminActivityPage() {
  const [searchInput, setSearchInput] = useState("");
  const [query, setQuery] = useState("");
  const [offset, setOffset] = useState(0);
  const limit = 30;

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setQuery(searchInput.trim());
      setOffset(0);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const params = new URLSearchParams({ limit: String(limit), offset: String(offset) });
  if (query) params.set("q", query);

  const activityQuery = useQuery({
    queryKey: ["admin", "activity", query, offset],
    queryFn: () => api.get<ActivityListResponse>(`/admin/activity?${params.toString()}`),
    placeholderData: (previous) => previous,
  });

  const data = activityQuery.data;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Journal d'activité"
        description="Toutes les actions sensibles ou significatives : authentification, traitements, paiements, abonnements, modèles, IA et actions d'administration. Les adresses IP sont celles vues par le serveur."
        actions={<ExportButton type="activity" label="Exporter en CSV" />}
      />

      <Card>
        <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:p-5">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Rechercher par action, email, outil, détails…"
              className="pl-10"
              aria-label="Rechercher dans l'activité"
            />
          </div>
          {searchInput ? (
            <Button variant="ghost" onClick={() => setSearchInput("")}><X /> Effacer</Button>
          ) : null}
        </div>
        {query ? (
          <div className="border-b border-border bg-secondary/30 px-5 py-2.5 text-xs text-muted-foreground">
            La recherche texte s'effectue sur les 500 activités les plus récentes.
          </div>
        ) : null}

        {activityQuery.isLoading ? (
          <div className="space-y-3 p-5">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : activityQuery.isError ? (
          <div className="p-5"><Alert variant="danger" title="Chargement impossible">Impossible de charger le journal d'activité.</Alert></div>
        ) : (data?.items.length ?? 0) === 0 ? (
          <div className="p-5">
            <EmptyState
              icon={<Activity className="size-5" />}
              title={query ? "Aucune activité ne correspond à la recherche" : "Aucune activité enregistrée"}
              description={query ? "Essayez un autre terme ou effacez la recherche." : "Les actions des utilisateurs apparaîtront ici dès leur première interaction."}
              action={query ? <Button variant="secondary" onClick={() => setSearchInput("")}>Effacer la recherche</Button> : undefined}
            />
          </div>
        ) : (
          <>
            <TableShell>
              <table className="w-full min-w-[860px] text-left text-sm">
                <thead className="border-b border-border bg-secondary/40 text-xs uppercase tracking-wider text-muted-foreground">
                  <tr>
                    <th className="px-5 py-3 font-semibold">Date</th>
                    <th className="px-4 py-3 font-semibold">Action</th>
                    <th className="px-4 py-3 font-semibold">Utilisateur</th>
                    <th className="px-4 py-3 font-semibold">Outil</th>
                    <th className="px-4 py-3 font-semibold">Détails</th>
                    <th className="px-5 py-3 font-semibold">IP</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {(data?.items ?? []).map((row) => (
                    <tr key={row.id} className="align-top hover:bg-secondary/20">
                      <td className="whitespace-nowrap px-5 py-3.5 text-xs text-muted-foreground">{formatDateTime(row.createdAt)}</td>
                      <td className="px-4 py-3.5">
                        <span className="inline-block rounded-md border border-border bg-secondary px-2 py-0.5 text-xs font-semibold">{humanAction(row.action)}</span>
                        <p className="mt-1 font-mono text-[10px] text-muted-foreground">{row.action}</p>
                      </td>
                      <td className="max-w-[200px] px-4 py-3.5">
                        {row.userEmail ? (
                          <>
                            <p className="truncate text-sm font-medium">{row.userName ?? "—"}</p>
                            <p className="truncate text-xs text-muted-foreground">{row.userEmail}</p>
                          </>
                        ) : (
                          <span className="text-xs text-muted-foreground">Système</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-muted-foreground">{row.toolId ?? "—"}</td>
                      <td className="max-w-[300px] px-4 py-3.5">
                        <code className="block break-words whitespace-pre-wrap text-[11px] leading-relaxed text-muted-foreground">
                          {row.details ? JSON.stringify(row.details) : "—"}
                        </code>
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5 font-mono text-xs text-muted-foreground">{row.ip ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableShell>
            <Pager total={data?.total ?? 0} limit={limit} offset={offset} onChange={setOffset} busy={activityQuery.isFetching} />
          </>
        )}
      </Card>
    </div>
  );
}

/* ============================== Users ============================== */

interface UsersListResponse {
  items: AdminUserRow[];
  total: number;
  limit: number;
  offset: number;
}

export function AdminUsersPage() {
  const queryClient = useQueryClient();
  const { user: currentUser, reload } = useAuth();
  const [searchInput, setSearchInput] = useState("");
  const [query, setQuery] = useState("");
  const [offset, setOffset] = useState(0);
  const [planTarget, setPlanTarget] = useState<AdminUserRow | null>(null);
  const [planValue, setPlanValue] = useState<PlanId>("free");
  const [durationDays, setDurationDays] = useState("30");
  const [roleTarget, setRoleTarget] = useState<AdminUserRow | null>(null);
  const [roleValue, setRoleValue] = useState<"user" | "admin">("user");
  const limit = 20;

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setQuery(searchInput.trim());
      setOffset(0);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const params = new URLSearchParams({ limit: String(limit), offset: String(offset) });
  if (query) params.set("q", query);

  const usersQuery = useQuery({
    queryKey: ["admin", "users", query, offset],
    queryFn: () => api.get<UsersListResponse>(`/admin/users?${params.toString()}`),
    placeholderData: (previous) => previous,
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["admin"] });
  };

  const planMutation = useMutation({
    mutationFn: async () => {
      if (!planTarget) throw new Error("Aucun utilisateur sélectionné.");
      const body: { plan: PlanId; durationDays?: number } = { plan: planValue };
      if (planValue !== "free") {
        const days = Number(durationDays);
        if (!Number.isInteger(days) || days < 1 || days > 3650) {
          throw new ApiError(400, "VALIDATION", "La durée doit être un nombre entier de jours entre 1 et 3650.");
        }
        body.durationDays = days;
      }
      return api.patch(`/admin/users/${planTarget.id}/plan`, body);
    },
    onSuccess: () => {
      toast.success("Plan de l'utilisateur mis à jour.");
      const targetId = planTarget?.id;
      setPlanTarget(null);
      invalidate();
      if (targetId && currentUser?.id === targetId) void reload();
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Modification impossible."),
  });

  const roleMutation = useMutation({
    mutationFn: async () => {
      if (!roleTarget) throw new Error("Aucun utilisateur sélectionné.");
      return api.patch(`/admin/users/${roleTarget.id}/role`, { role: roleValue });
    },
    onSuccess: () => {
      toast.success("Rôle mis à jour.");
      setRoleTarget(null);
      invalidate();
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Modification du rôle impossible."),
  });

  const data = usersQuery.data;

  const openPlan = (row: AdminUserRow) => {
    setPlanTarget(row);
    setPlanValue(row.plan);
    setDurationDays("30");
  };

  const openRole = (row: AdminUserRow) => {
    setRoleTarget(row);
    setRoleValue(row.role);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Utilisateurs"
        description="Consultez les comptes, leur plan effectif, leur consommation du mois et ajustez manuellement un plan ou un rôle. Chaque modification est notifiée à l'utilisateur et journalisée."
        actions={<ExportButton type="users" label="Exporter en CSV" />}
      />

      <Card>
        <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:p-5">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Rechercher par nom ou email…"
              className="pl-10"
              aria-label="Rechercher un utilisateur"
            />
          </div>
          {searchInput ? <Button variant="ghost" onClick={() => setSearchInput("")}><X /> Effacer</Button> : null}
        </div>

        {usersQuery.isLoading ? (
          <div className="space-y-3 p-5">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : usersQuery.isError ? (
          <div className="p-5"><Alert variant="danger" title="Chargement impossible">Impossible de charger les utilisateurs.</Alert></div>
        ) : (data?.items.length ?? 0) === 0 ? (
          <div className="p-5">
            <EmptyState
              icon={<Users className="size-5" />}
              title={query ? "Aucun utilisateur trouvé" : "Aucun utilisateur inscrit"}
              description={query ? "Essayez un autre nom ou une autre adresse email." : "Les nouveaux comptes apparaîtront ici."}
              action={query ? <Button variant="secondary" onClick={() => setSearchInput("")}>Effacer la recherche</Button> : undefined}
            />
          </div>
        ) : (
          <>
            <TableShell>
              <table className="w-full min-w-[980px] text-left text-sm">
                <thead className="border-b border-border bg-secondary/40 text-xs uppercase tracking-wider text-muted-foreground">
                  <tr>
                    <th className="px-5 py-3 font-semibold">Utilisateur</th>
                    <th className="px-4 py-3 font-semibold">Rôle</th>
                    <th className="px-4 py-3 font-semibold">Plan effectif</th>
                    <th className="px-4 py-3 font-semibold">Consommation du mois</th>
                    <th className="px-4 py-3 font-semibold">Activité</th>
                    <th className="px-4 py-3 font-semibold">Inscription</th>
                    <th className="px-5 py-3 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {(data?.items ?? []).map((row) => (
                    <tr key={row.id} className="align-middle hover:bg-secondary/20">
                      <td className="max-w-[240px] px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-[#0b1220] text-xs font-bold text-white">
                            {row.fullName.trim().slice(0, 1).toUpperCase() || "?"}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate font-semibold">{row.fullName}{row.id === currentUser?.id ? " (vous)" : ""}</p>
                            <p className="truncate text-xs text-muted-foreground">{row.email}</p>
                            {!row.emailVerified ? <Badge tone="warning" className="mt-1">Email non vérifié</Badge> : null}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        {row.role === "admin" ? <Badge tone="primary"><Shield className="size-3" /> Admin</Badge> : <Badge tone="outline">Utilisateur</Badge>}
                      </td>
                      <td className="px-4 py-3.5">
                        <Badge tone={row.plan === "pro" ? "warning" : row.plan === "starter" ? "primary" : "outline"}>
                          {PLANS[row.plan].name}
                        </Badge>
                        {row.planExpiresAt ? (
                          <p className="mt-1 whitespace-nowrap text-[11px] text-muted-foreground">expire le {formatDate(row.planExpiresAt)}</p>
                        ) : null}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-xs text-muted-foreground">
                        <p>{row.operationsThisMonth.toLocaleString("fr-FR")} / {row.limits.monthlyOperations.toLocaleString("fr-FR")} traitements</p>
                        <p className="mt-0.5">{row.aiCreditsUsed.toLocaleString("fr-FR")} / {row.limits.aiCredits.toLocaleString("fr-FR")} crédits IA</p>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-xs text-muted-foreground">
                        <p>{row.documentsCount.toLocaleString("fr-FR")} document(s)</p>
                        <p className="mt-0.5">{row.paymentsCount.toLocaleString("fr-FR")} paiement(s)</p>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-muted-foreground">{formatDate(row.createdAt)}</td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center justify-end gap-1.5">
                          <Button variant="secondary" size="sm" onClick={() => openPlan(row)}>
                            <UserCog /> Plan
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => openRole(row)}>
                            <ShieldCheck /> Rôle
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableShell>
            <Pager total={data?.total ?? 0} limit={limit} offset={offset} onChange={setOffset} busy={usersQuery.isFetching} />
          </>
        )}
      </Card>

      {/* Dialog plan */}
      <Dialog open={Boolean(planTarget)} onOpenChange={(open) => { if (!open) setPlanTarget(null); }}>
        <DialogContent
          title="Modifier le plan"
          description={planTarget ? `Compte : ${planTarget.fullName} (${planTarget.email})` : undefined}
        >
          {planTarget ? (
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                planMutation.mutate();
              }}
            >
              <div className="rounded-lg border border-border bg-secondary/50 px-4 py-3 text-sm">
                <p className="flex justify-between gap-2"><span className="text-muted-foreground">Plan actuel</span><span className="font-semibold">{PLANS[planTarget.plan].name}{planTarget.planExpiresAt ? ` jusqu'au ${formatDate(planTarget.planExpiresAt)}` : ""}</span></p>
              </div>
              <Field label="Nouveau plan" htmlFor="admin-plan">
                <Select
                  id="admin-plan"
                  value={planValue}
                  onChange={(e) => setPlanValue(e.target.value as PlanId)}
                  disabled={planMutation.isPending}
                >
                  {(["free", "starter", "pro"] as PlanId[])
                    .sort((a, b) => PLAN_ORDER[a] - PLAN_ORDER[b])
                    .map((p) => (
                      <option key={p} value={p}>{PLANS[p].name}{p === "free" ? " (0 FCFA)" : ` (${PLANS[p].price.toLocaleString("fr-FR")} FCFA / 30 j)`}</option>
                    ))}
                </Select>
              </Field>
              {planValue !== "free" ? (
                <Field label="Durée d'activation (jours)" htmlFor="admin-plan-days" hint="À partir de maintenant. 30 jours correspond à un abonnement standard.">
                  <Input
                    id="admin-plan-days"
                    type="number"
                    min={1}
                    max={3650}
                    value={durationDays}
                    onChange={(e) => setDurationDays(e.target.value)}
                    disabled={planMutation.isPending}
                  />
                </Field>
              ) : (
                <Alert variant="info">Le compte basculera immédiatement sur le plan Free et ses abonnements payants actifs seront expirés.</Alert>
              )}
              <Alert variant="warning">
                Action administrateur : l'utilisateur recevra une notification et l'opération sera enregistrée dans le journal d'activité. Aucun paiement n'est créé ni remboursé par cette action.
              </Alert>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="secondary" onClick={() => setPlanTarget(null)} disabled={planMutation.isPending}>Annuler</Button>
                <Button type="submit" disabled={planMutation.isPending || planValue === planTarget.plan}>
                  {planMutation.isPending ? <Loader2 className="animate-spin" /> : <UserCog />} Appliquer le plan {PLANS[planValue].name}
                </Button>
              </div>
            </form>
          ) : null}
        </DialogContent>
      </Dialog>

      {/* Dialog rôle */}
      <Dialog open={Boolean(roleTarget)} onOpenChange={(open) => { if (!open) setRoleTarget(null); }}>
        <DialogContent
          title="Modifier le rôle"
          description={roleTarget ? `Compte : ${roleTarget.fullName} (${roleTarget.email})` : undefined}
        >
          {roleTarget ? (
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                roleMutation.mutate();
              }}
            >
              <Field label="Rôle" htmlFor="admin-role">
                <Select
                  id="admin-role"
                  value={roleValue}
                  onChange={(e) => setRoleValue(e.target.value as "user" | "admin")}
                  disabled={roleMutation.isPending || roleTarget.id === currentUser?.id}
                >
                  <option value="user">Utilisateur</option>
                  <option value="admin">Administrateur</option>
                </Select>
              </Field>
              {roleTarget.id === currentUser?.id ? (
                <Alert variant="warning">Vous ne pouvez pas modifier votre propre rôle.</Alert>
              ) : roleValue === "admin" ? (
                <Alert variant="warning">Un administrateur accède à la console, aux données de tous les utilisateurs et aux exports. Accordez ce rôle avec prudence.</Alert>
              ) : (
                <Alert variant="info">L'utilisateur perdra immédiatement l'accès à la console d'administration.</Alert>
              )}
              <div className="flex justify-end gap-2">
                <Button type="button" variant="secondary" onClick={() => setRoleTarget(null)} disabled={roleMutation.isPending}>Annuler</Button>
                <Button
                  type="submit"
                  disabled={roleMutation.isPending || roleTarget.id === currentUser?.id || roleValue === roleTarget.role}
                >
                  {roleMutation.isPending ? <Loader2 className="animate-spin" /> : <ShieldCheck />} Appliquer le rôle
                </Button>
              </div>
            </form>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

/* ============================== Payments ============================== */

interface PaymentsListResponse {
  items: AdminPaymentRow[];
  total: number;
  limit: number;
  offset: number;
}

export function AdminPaymentsPage() {
  const [searchInput, setSearchInput] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [offset, setOffset] = useState(0);
  const limit = 20;

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setQuery(searchInput.trim());
      setOffset(0);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const params = new URLSearchParams({ limit: String(limit), offset: String(offset) });
  if (query) params.set("q", query);
  if (status !== "all") params.set("status", status);

  const paymentsQuery = useQuery({
    queryKey: ["admin", "payments", query, status, offset],
    queryFn: () => api.get<PaymentsListResponse>(`/admin/payments?${params.toString()}`),
    placeholderData: (previous) => previous,
  });

  const data = paymentsQuery.data;
  const hasFilters = Boolean(searchInput || status !== "all");

  const totals = useMemo(() => {
    const success = (data?.items ?? []).filter((p) => p.status === "success");
    const byCurrency = new Map<string, number>();
    for (const p of success) byCurrency.set(p.currency, (byCurrency.get(p.currency) ?? 0) + Number(p.amount));
    return Array.from(byCurrency.entries());
  }, [data]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Paiements SasPay"
        description="Suivi de tous les paiements initiés : statut, montant, réseau, pays et identifiant SasPay. L'activation d'un abonnement n'est jamais forcée depuis cette page : seuls les paiements vérifiés « SUCCESS » auprès de SasPay donnent droit à un abonnement."
        actions={<ExportButton type="payments" label="Exporter en CSV" />}
      />

      <Card>
        <div className="grid gap-3 border-b border-border p-4 sm:p-5 md:grid-cols-[1.5fr_1fr_auto]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Rechercher par email, référence SasPay…"
              className="pl-10"
              aria-label="Rechercher un paiement"
            />
          </div>
          <Select value={status} onChange={(e) => { setStatus(e.target.value); setOffset(0); }} aria-label="Filtrer par statut">
            <option value="all">Tous les statuts</option>
            <option value="success">Réussi</option>
            <option value="pending">En attente</option>
            <option value="failed">Échoué</option>
            <option value="cancelled">Annulé</option>
          </Select>
          {hasFilters ? (
            <Button variant="ghost" onClick={() => { setSearchInput(""); setQuery(""); setStatus("all"); setOffset(0); }}><X /> Effacer</Button>
          ) : <span className="hidden md:block" />}
        </div>

        {totals.length > 0 ? (
          <div className="border-b border-border bg-secondary/30 px-5 py-2.5 text-xs text-muted-foreground">
            Total réussi sur cette page : {totals.map(([currency, sum]) => formatMoney(sum, currency)).join(" · ")}
          </div>
        ) : null}

        {paymentsQuery.isLoading ? (
          <div className="space-y-3 p-5">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : paymentsQuery.isError ? (
          <div className="p-5"><Alert variant="danger" title="Chargement impossible">Impossible de charger les paiements.</Alert></div>
        ) : (data?.items.length ?? 0) === 0 ? (
          <div className="p-5">
            <EmptyState
              icon={<FileSpreadsheet className="size-5" />}
              title={hasFilters ? "Aucun paiement ne correspond aux filtres" : "Aucun paiement enregistré"}
              description={hasFilters ? "Modifiez la recherche ou le statut." : "Les paiements initiés par les utilisateurs via SasPay apparaîtront ici."}
              action={hasFilters ? <Button variant="secondary" onClick={() => { setSearchInput(""); setQuery(""); setStatus("all"); setOffset(0); }}>Effacer les filtres</Button> : undefined}
            />
          </div>
        ) : (
          <>
            <TableShell>
              <table className="w-full min-w-[980px] text-left text-sm">
                <thead className="border-b border-border bg-secondary/40 text-xs uppercase tracking-wider text-muted-foreground">
                  <tr>
                    <th className="px-5 py-3 font-semibold">Utilisateur</th>
                    <th className="px-4 py-3 font-semibold">Plan</th>
                    <th className="px-4 py-3 font-semibold">Montant</th>
                    <th className="px-4 py-3 font-semibold">Moyen / pays</th>
                    <th className="px-4 py-3 font-semibold">Statut</th>
                    <th className="px-4 py-3 font-semibold">Référence SasPay</th>
                    <th className="px-4 py-3 font-semibold">Créé le</th>
                    <th className="px-5 py-3 font-semibold">Payé le</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {(data?.items ?? []).map((p) => (
                    <tr key={p.id} className="align-middle hover:bg-secondary/20">
                      <td className="max-w-[220px] px-5 py-3.5">
                        <p className="truncate font-medium">{p.userName}</p>
                        <p className="truncate text-xs text-muted-foreground">{p.userEmail}</p>
                      </td>
                      <td className="px-4 py-3.5">{PLANS[p.plan]?.name ?? p.plan}</td>
                      <td className="whitespace-nowrap px-4 py-3.5 font-semibold">{formatMoney(p.amount, p.currency)}</td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-xs text-muted-foreground">
                        <p>{p.network === "card" ? "Carte bancaire" : p.network}</p>
                        <p className="mt-0.5">{p.country}</p>
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge status={p.status} />
                        {p.failureReason ? <p className="mt-1 max-w-[180px] text-[11px] leading-snug text-destructive">{p.failureReason}</p> : null}
                      </td>
                      <td className="max-w-[170px] px-4 py-3.5">
                        <p className="truncate font-mono text-[11px] text-muted-foreground" title={p.providerPaymentId ?? undefined}>{p.providerPaymentId ?? "—"}</p>
                        <p className="truncate font-mono text-[10px] text-muted-foreground" title={p.id}>{p.id.slice(0, 8)}…</p>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-xs text-muted-foreground">{formatDateTime(p.createdAt)}</td>
                      <td className="whitespace-nowrap px-5 py-3.5 text-xs text-muted-foreground">{p.paidAt ? formatDateTime(p.paidAt) : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableShell>
            <Pager total={data?.total ?? 0} limit={limit} offset={offset} onChange={setOffset} busy={paymentsQuery.isFetching} />
          </>
        )}
      </Card>

      <Alert variant="info">
        Les paiements en attente sont revérifiés automatiquement côté serveur auprès de SasPay (toutes les 2 minutes, pendant 24 h) et à réception des webhooks signés. Un paiement échoué ou annulé n'a donné lieu à aucune activation.
      </Alert>
    </div>
  );
}
