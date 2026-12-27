import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  ArrowUpRight,
  CreditCard,
  FileStack,
  FolderOpen,
  Image as ImageIcon,
  Merge,
  Minimize2,
  Scissors,
  Sparkles,
  Clock,
  ReceiptText,
  FileText,
  Bookmark,
  RefreshCw,
} from "lucide-react";
import { PLANS, formatBytes } from "@pdfly/shared";
import { api, type DocumentsListResponse, type SerializedPayment, type TemplateRecord } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatDate, formatDateTime, formatFcfa, formatPercent } from "@/lib/utils";
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  Progress,
  Skeleton,
  StatusBadge,
} from "@/components/ui";

const QUICK_TOOLS = [
  { to: "/tools/merge", label: "Fusionner", icon: Merge },
  { to: "/tools/split", label: "Diviser", icon: Scissors },
  { to: "/tools/compress", label: "Compresser", icon: Minimize2 },
  { to: "/tools/images-to-pdf", label: "Image → PDF", icon: ImageIcon },
  { to: "/tools/sign", label: "Signer", icon: FileText },
  { to: "/ai", label: "PDFly AI", icon: Sparkles },
];

export default function DashboardPage() {
  const { user, entitlements, reload } = useAuth();

  const documentsQuery = useQuery({
    queryKey: ["documents", "dashboard"],
    queryFn: () => api.get<DocumentsListResponse>("/documents?limit=6"),
  });
  const paymentsQuery = useQuery({
    queryKey: ["payments", "mine"],
    queryFn: () => api.get<SerializedPayment[]>("/payments/mine"),
  });
  const templatesQuery = useQuery({
    queryKey: ["templates", "all", "dashboard"],
    queryFn: () => api.get<TemplateRecord[]>("/templates?limit=5"),
  });

  if (!user) return null;
  const plan = entitlements?.plan ?? "free";
  const planDef = PLANS[plan];
  const firstName = user.fullName.trim().split(/\s+/)[0] ?? user.fullName;
  const opsPercent = entitlements
    ? (entitlements.usage.operationsThisMonth / Math.max(1, entitlements.limits.monthlyOperations)) * 100
    : 0;
  const aiPercent = entitlements
    ? (entitlements.usage.aiCreditsUsedThisMonth / Math.max(1, entitlements.limits.aiCredits)) * 100
    : 0;

  return (
    <div className="page-container py-8 sm:py-10">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-muted-foreground">Tableau de bord</p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-[-0.03em]">Bonjour, {firstName}</h1>
          <p className="mt-2 text-sm text-muted-foreground">Retrouvez vos documents, votre consommation et vos paiements en un coup d'œil.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => { void reload(); void documentsQuery.refetch(); void paymentsQuery.refetch(); }} disabled={documentsQuery.isFetching}>
            <RefreshCw className={documentsQuery.isFetching ? "animate-spin" : undefined} /> Actualiser
          </Button>
          <Button asChild><Link to="/tools"><FileStack /> Nouveau traitement</Link></Button>
        </div>
      </div>

      {!user.emailVerified ? (
        <div className="mt-6">
          <Alert variant="warning" title="Adresse email non vérifiée">
            Vérifiez votre email pour accéder à toutes les fonctionnalités.
          </Alert>
        </div>
      ) : null}

      {/* KPIs */}
      <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardContent className="py-5">
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Plan actuel</p>
              <Badge tone={plan === "free" ? "outline" : "primary"}>{planDef.name}</Badge>
            </div>
            <p className="mt-3 text-2xl font-extrabold tracking-[-0.03em]">{planDef.price === 0 ? "Gratuit" : formatFcfa(planDef.price)}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              {entitlements?.expiresAt ? `Actif jusqu'au ${formatDate(entitlements.expiresAt)}` : "Sans expiration"}
            </p>
            {plan !== "pro" ? (
              <Link to="/pricing" className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-link hover:underline">
                Passer à {plan === "free" ? "Starter ou Pro" : "Pro"} <ArrowUpRight className="size-3.5" />
              </Link>
            ) : (
              <p className="mt-3 text-xs text-muted-foreground">Tous les outils avancés sont débloqués.</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="py-5">
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Traitements ce mois</p>
              <span className="flex size-8 items-center justify-center rounded-md border border-border bg-secondary"><FileStack className="size-4 text-muted-foreground" /></span>
            </div>
            {entitlements ? (
              <>
                <p className="mt-3 text-2xl font-extrabold tracking-[-0.03em]">
                  {entitlements.usage.operationsThisMonth}
                  <span className="text-base font-semibold text-muted-foreground"> / {entitlements.limits.monthlyOperations.toLocaleString("fr-FR")}</span>
                </p>
                <Progress value={opsPercent} className="mt-3" />
                <p className="mt-1.5 text-xs text-muted-foreground">{entitlements.usage.operationsRemaining.toLocaleString("fr-FR")} restant(s) · {formatPercent(opsPercent)} utilisé</p>
              </>
            ) : (
              <Skeleton className="mt-3 h-8 w-32" />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="py-5">
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Crédits PDFly AI</p>
              <span className="flex size-8 items-center justify-center rounded-md border border-border bg-secondary"><Sparkles className="size-4 text-muted-foreground" /></span>
            </div>
            {entitlements ? (
              <>
                <p className="mt-3 text-2xl font-extrabold tracking-[-0.03em]">
                  {entitlements.usage.aiCreditsUsedThisMonth}
                  <span className="text-base font-semibold text-muted-foreground"> / {entitlements.limits.aiCredits.toLocaleString("fr-FR")}</span>
                </p>
                <Progress value={aiPercent} className="mt-3" />
                <p className="mt-1.5 text-xs text-muted-foreground">{entitlements.usage.aiCreditsRemaining.toLocaleString("fr-FR")} crédit(s) restant(s) ce mois</p>
              </>
            ) : (
              <Skeleton className="mt-3 h-8 w-32" />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="py-5">
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Documents traités</p>
              <span className="flex size-8 items-center justify-center rounded-md border border-border bg-secondary"><FolderOpen className="size-4 text-muted-foreground" /></span>
            </div>
            {documentsQuery.data ? (
              <>
                <p className="mt-3 text-2xl font-extrabold tracking-[-0.03em]">{documentsQuery.data.total.toLocaleString("fr-FR")}</p>
                <p className="mt-1 text-xs text-muted-foreground">Depuis la création de votre compte</p>
              </>
            ) : (
              <Skeleton className="mt-3 h-8 w-20" />
            )}
            <Link to="/documents" className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-link hover:underline">
              Voir l'historique <ArrowRight className="size-3.5" />
            </Link>
          </CardContent>
        </Card>
      </div>

      {/* Actions rapides */}
      <section className="mt-8">
        <h2 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">Actions rapides</h2>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {QUICK_TOOLS.map(({ to, label, icon: Icon }) => (
            <Link key={to} to={to} className="group flex items-center gap-3 rounded-lg border border-border bg-white px-3.5 py-3 transition-colors hover:border-foreground/30 hover:bg-secondary/40">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-md border border-border bg-secondary text-foreground transition-colors group-hover:border-[#57d2ee]">
                <Icon className="size-4" aria-hidden />
              </span>
              <span className="truncate text-sm font-semibold">{label}</span>
            </Link>
          ))}
        </div>
      </section>

      <div className="mt-8 grid gap-6 lg:grid-cols-[1.35fr_1fr]">
        {/* Documents récents */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-3">
            <div>
              <CardTitle>Documents récents</CardTitle>
              <CardDescription>Vos derniers traitements et leur statut.</CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild><Link to="/documents">Tout voir <ArrowRight /></Link></Button>
          </CardHeader>
          <CardContent className="p-0">
            {documentsQuery.isLoading ? (
              <div className="space-y-3 p-5">
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
              </div>
            ) : documentsQuery.isError ? (
              <div className="p-5"><Alert variant="danger">Impossible de charger vos documents.</Alert></div>
            ) : (documentsQuery.data?.items.length ?? 0) === 0 ? (
              <div className="p-5">
                <EmptyState
                  icon={<FileText className="size-5" />}
                  title="Aucun document pour le moment"
                  description="Lancez votre premier traitement : fusion, division, compression ou conversion d'images."
                  action={<Button size="sm" asChild><Link to="/tools">Choisir un outil</Link></Button>}
                />
              </div>
            ) : (
              <ul className="divide-y divide-border">
                {documentsQuery.data?.items.map((doc) => (
                  <li key={doc.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-md border border-border bg-secondary text-[10px] font-bold">PDF</span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">{doc.originalName}</p>
                        <p className="text-xs text-muted-foreground">
                          {doc.operation} · {formatDateTime(doc.createdAt)}{doc.resultSize ? ` · ${formatBytes(doc.resultSize)}` : ""}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={doc.status} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        {/* Paiements */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-3">
            <div>
              <CardTitle>Mes paiements</CardTitle>
              <CardDescription>Suivi de vos souscriptions SasPay.</CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild><Link to="/pricing">Souscrire <ArrowRight /></Link></Button>
          </CardHeader>
          <CardContent className="p-0">
            {paymentsQuery.isLoading ? (
              <div className="space-y-3 p-5">
                <Skeleton className="h-14 w-full" />
                <Skeleton className="h-14 w-full" />
              </div>
            ) : paymentsQuery.isError ? (
              <div className="p-5"><Alert variant="danger">Impossible de charger vos paiements.</Alert></div>
            ) : (paymentsQuery.data?.length ?? 0) === 0 ? (
              <div className="p-5">
                <EmptyState
                  icon={<ReceiptText className="size-5" />}
                  title="Aucun paiement"
                  description="Vous êtes sur le plan Free. Passez à Starter ou Pro pour débloquer plus de traitements et d'outils."
                  action={<Button size="sm" variant="secondary" asChild><Link to="/pricing">Voir les offres</Link></Button>}
                />
              </div>
            ) : (
              <ul className="divide-y divide-border">
                {(paymentsQuery.data ?? []).slice(0, 6).map((payment) => (
                  <li key={payment.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold">
                        Plan {PLANS[payment.plan]?.name ?? payment.plan} · {formatFcfa(payment.amount)}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {formatDateTime(payment.createdAt)} · {payment.network === "card" ? "Carte bancaire" : payment.network}
                      </p>
                      {payment.failureReason && payment.status === "failed" ? (
                        <p className="mt-1 text-xs text-destructive">{payment.failureReason}</p>
                      ) : null}
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={payment.status} />
                      {payment.status === "pending" ? (
                        <Button size="sm" variant="secondary" asChild>
                          <Link to={`/payment/success?payment_id=${payment.id}`}>Suivre</Link>
                        </Button>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Modèles & rappel sécurité */}
      <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_1.35fr]">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-3">
            <div>
              <CardTitle>Modèles enregistrés</CardTitle>
              <CardDescription>Vos réglages prêts à l'emploi.</CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild><Link to="/templates">Gérer <ArrowRight /></Link></Button>
          </CardHeader>
          <CardContent>
            {templatesQuery.isLoading ? (
              <Skeleton className="h-16 w-full" />
            ) : (templatesQuery.data?.length ?? 0) === 0 ? (
              <div className="flex items-center gap-3 rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">
                <Bookmark className="size-4 shrink-0" /> Aucun modèle. Enregistrez vos réglages depuis un outil.
              </div>
            ) : (
              <ul className="space-y-2">
                {(templatesQuery.data ?? []).map((template) => (
                  <li key={template.id}>
                    <Link to={`/tools/${template.toolId}`} className="flex items-center justify-between gap-2 rounded-lg border border-border px-3.5 py-2.5 text-sm transition-colors hover:bg-secondary/40">
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{template.name}</span>
                        <span className="block text-xs text-muted-foreground">{template.toolId}</span>
                      </span>
                      <ArrowRight className="size-4 shrink-0 text-muted-foreground" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card className="border-[#bfe9f4] bg-[#f3fbfd]">
          <CardContent className="flex h-full flex-col justify-between gap-5 py-6 sm:flex-row sm:items-center">
            <div>
              <div className="flex items-center gap-2">
                <Sparkles className="size-5 text-link" />
                <h2 className="text-lg font-bold">Besoin de comprendre un document ?</h2>
              </div>
              <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
                Résumez, extrayez les informations clés, traduisez, comparez deux versions ou discutez avec vos PDF grâce à PDFly AI. Les résultats s'appuient uniquement sur le contenu de vos fichiers.
              </p>
            </div>
            <Button className="shrink-0" asChild><Link to="/ai">Ouvrir PDFly AI <ArrowRight /></Link></Button>
          </CardContent>
        </Card>
      </div>

      <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 rounded-lg border border-border px-4 py-3 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5"><CreditCard className="size-3.5" /> Paiements opérés par SasPay</span>
        <span className="inline-flex items-center gap-1.5"><Clock className="size-3.5" /> Traitements asynchrones suivis côté serveur</span>
        <span>Compte créé le {formatDate(user.createdAt)}</span>
      </div>
    </div>
  );
}
