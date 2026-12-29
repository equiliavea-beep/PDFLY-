import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  AlertTriangle,
  Check,
  Copy,
  FileText,
  Languages,
  Loader2,
  Lock,
  RefreshCw,
  Sparkles,
  Wand2,
} from "lucide-react";
import {
  AI_FEATURES,
  AI_FEATURE_LIST,
  AI_TRANSLATE_LANGUAGES,
  PLANS,
  formatBytes,
  hasPlan,
  isAiFeature,
  type AiFeature,
  type AiFeatureDefinition,
  type PlanId,
} from "@pdfly/shared";
import {
  ApiError,
  api,
  runAi,
  type AiFeaturesResponse,
  type AiRunResponse,
  type DocumentsListResponse,
  type SerializedDocument,
} from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { AiIcon } from "@/lib/toolIcons";
import { cn, formatDate, formatDateTime } from "@/lib/utils";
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
  Field,
  Label,
  PageHeader,
  Progress,
  Select,
  Skeleton,
  Textarea,
} from "@/components/ui";

const FALLBACK_FEATURES: AiFeatureDefinition[] = AI_FEATURE_LIST;

interface ResultEntry {
  id: string;
  feature: AiFeature;
  label: string;
  result: string;
  filename?: string;
  model: string;
  credits: number;
  createdAt: string;
  documentNames: string[];
}

function planLabel(plan: PlanId): string {
  return plan === "free" ? "Free" : PLANS[plan].name;
}

export default function AiPage() {
  const queryClient = useQueryClient();
  const { user, entitlements, reload } = useAuth();
  const userPlan: PlanId = entitlements?.plan ?? "free";

  const featuresQuery = useQuery({
    queryKey: ["ai", "features"],
    queryFn: () => api.get<AiFeaturesResponse>("/ai/features"),
    staleTime: 5 * 60_000,
  });
  const documentsQuery = useQuery({
    queryKey: ["documents", "ai-completed"],
    queryFn: () => api.get<DocumentsListResponse>("/documents?status=completed&limit=50"),
  });

  const features = featuresQuery.data?.features?.length ? featuresQuery.data.features : FALLBACK_FEATURES;
  const configured = featuresQuery.data?.configured ?? true;
  const documents = useMemo(() => documentsQuery.data?.items ?? [], [documentsQuery.data]);

  const [featureId, setFeatureId] = useState<AiFeature>("summarize");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [question, setQuestion] = useState("");
  const [targetLanguage, setTargetLanguage] = useState("en");
  const [sourceText, setSourceText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [results, setResults] = useState<ResultEntry[]>([]);
  const [activeResultId, setActiveResultId] = useState<string | null>(null);

  const definition = features.find((f) => f.id === featureId) ?? AI_FEATURES[featureId];
  const planLocked = !hasPlan(userPlan, definition.minPlan);
  const maxDocs = definition.documents.max;

  // Ajuste la sélection de documents quand on change de fonctionnalité.
  useEffect(() => {
    setSelectedIds((prev) => {
      const available = prev.filter((id) => documents.some((d) => d.id === id));
      const next = available.slice(0, maxDocs);
      if (definition.documents.min === 2 && next.length === 1 && documents.length >= 2) {
        const extra = documents.find((d) => d.id !== next[0])!;
        return [...next, extra.id];
      }
      return next;
    });
    setError(null);
    setErrorCode(null);
  }, [featureId, maxDocs, definition.documents.min, documents]);

  const toggleDocument = (id: string) => {
    setSelectedIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= maxDocs) {
        toast.message(`Maximum ${maxDocs} document${maxDocs > 1 ? "s" : ""} pour « ${definition.label} ».`);
        return prev;
      }
      return [...prev, id];
    });
  };

  const invalidate = () => {
    void reload();
    void queryClient.invalidateQueries({ queryKey: ["notifications"] });
  };

  const runMutation = useMutation({
    mutationFn: async () => {
      const input: { feature: AiFeature; documentIds: string[]; question?: string; targetLanguage?: string; text?: string } = {
        feature: featureId,
        documentIds: selectedIds,
      };
      if (featureId === "chat") input.question = question.trim();
      if (featureId === "translate") input.targetLanguage = targetLanguage;
      if (sourceText.trim()) input.text = sourceText.trim();
      return runAi(input as any);
    },
    onSuccess: (response: AiRunResponse) => {
      const entry: ResultEntry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        feature: response.feature,
        label: response.label,
        result: response.result,
        filename: response.filename,
        model: response.model,
        credits: response.usage.credits,
        createdAt: new Date().toISOString(),
        documentNames: selectedIds
          .map((id) => documents.find((d) => d.id === id)?.originalName)
          .filter((name): name is string => Boolean(name)),
      };
      setResults((prev) => [entry, ...prev].slice(0, 10));
      setActiveResultId(entry.id);
      setError(null);
      setErrorCode(null);
      invalidate();
      toast.success(`PDFly AI · ${response.label} terminé (${response.usage.credits} crédit${response.usage.credits > 1 ? "s" : ""}).`);
    },
    onError: (err) => {
      if (err instanceof ApiError) {
        setError(err.message);
        setErrorCode(err.code);
        if (err.code === "AI_CREDITS_EXCEEDED" || err.code === "PLAN_REQUIRED") {
          void reload();
        }
      } else {
        setError("L'analyse IA a échoué. Réessayez dans quelques instants.");
        setErrorCode(null);
      }
    },
  });

  const activeResult = results.find((r) => r.id === activeResultId) ?? results[0] ?? null;

  const validationErrors: string[] = [];
  if (!planLocked) {
    if (!configured) validationErrors.push("Le service PDFly AI n'est pas configuré sur cette instance.");
    const hasText = sourceText.trim().length > 20;
    if (!hasText && (selectedIds.length < definition.documents.min || selectedIds.length > maxDocs)) {
      validationErrors.push("Collez le texte du document ci-dessous (ou sélectionnez un document traité).");
    }
    if (featureId === "chat" && question.trim().length < 2) validationErrors.push("Posez une question (2 caractères minimum).");
    if (featureId === "translate" && !targetLanguage) validationErrors.push("Choisissez la langue cible.");
    if (entitlements && entitlements.usage.aiCreditsRemaining < definition.credits) {
      validationErrors.push(`Crédits PDFly AI insuffisants : ${entitlements.usage.aiCreditsRemaining} restant(s), ${definition.credits} requis.`);
    }
  }

  const handleRun = () => {
    setError(null);
    setErrorCode(null);
    if (planLocked) return;
    if (validationErrors.length > 0) {
      setError(validationErrors[0]!);
      return;
    }
    runMutation.mutate();
  };

  const copyResult = async () => {
    if (!activeResult) return;
    try {
      await navigator.clipboard.writeText(activeResult.filename ?? activeResult.result);
      toast.success("Copié dans le presse-papiers.");
    } catch {
      toast.error("Copie impossible dans ce navigateur.");
    }
  };

  const aiPercent = entitlements
    ? (entitlements.usage.aiCreditsUsedThisMonth / Math.max(1, entitlements.limits.aiCredits)) * 100
    : 0;

  return (
    <div className="page-container py-8 sm:py-10">
      <PageHeader
        eyebrow="PDFly AI"
        title="Comprenez vos documents en quelques secondes"
        description="Résumez, extrayez les informations clés, traduisez, comparez deux versions, renommez intelligemment ou discutez avec vos PDF. Chaque analyse consomme des crédits et s'appuie uniquement sur le texte extrait de vos documents."
        actions={
          <Button variant="secondary" asChild>
            <Link to="/documents"><FileText /> Mes documents</Link>
          </Button>
        }
      />

      {!user ? (
        <div className="mt-8">
          <EmptyState
            icon={<Sparkles className="size-5" />}
            title="Connectez-vous pour utiliser PDFly AI"
            description="PDFly AI est inclus dans tous les plans, avec 5 crédits par mois dès l'offre Free."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Button asChild><Link to={`/login?next=${encodeURIComponent("/ai")}`}>Se connecter</Link></Button>
                <Button variant="secondary" asChild><Link to="/register">Créer un compte gratuit</Link></Button>
              </div>
            }
          />
        </div>
      ) : (
        <>
          {featuresQuery.isError ? (
            <div className="mt-6"><Alert variant="danger">Impossible de charger les fonctionnalités IA. Les fonctionnalités par défaut sont affichées.</Alert></div>
          ) : null}
          {!configured ? (
            <div className="mt-6">
              <Alert variant="warning" title="PDFly AI n'est pas encore configuré sur cette instance">
                Aucune clé de fournisseur IA compatible OpenAI n'est renseignée côté serveur (<code>AI_API_KEY</code>). Les fonctionnalités PDFly AI seront disponibles dès que l'administrateur aura configuré le service. Aucun résultat factice n'est généré.
              </Alert>
            </div>
          ) : null}

          <div className="mt-8 grid gap-6 lg:grid-cols-[320px_1fr]">
            {/* Colonne gauche : crédits + fonctionnalités */}
            <aside className="space-y-5">
              <Card>
                <CardHeader>
                  <CardTitle>Vos crédits PDFly AI</CardTitle>
                  <CardDescription>Plan {PLANS[userPlan].name} · réinitialisés chaque mois calendaire.</CardDescription>
                </CardHeader>
                <CardContent>
                  {entitlements ? (
                    <>
                      <p className="text-2xl font-extrabold tracking-[-0.03em]">
                        {entitlements.usage.aiCreditsUsedThisMonth}
                        <span className="text-base font-semibold text-muted-foreground"> / {entitlements.limits.aiCredits.toLocaleString("fr-FR")}</span>
                      </p>
                      <Progress value={aiPercent} className="mt-3" />
                      <p className="mt-2 text-xs text-muted-foreground">
                        {entitlements.usage.aiCreditsRemaining.toLocaleString("fr-FR")} crédit(s) restant(s) ce mois · 1 crédit par analyse.
                      </p>
                      {userPlan !== "pro" ? (
                        <Button variant="secondary" size="sm" className="mt-4 w-full" asChild>
                          <Link to="/pricing">Obtenir plus de crédits</Link>
                        </Button>
                      ) : null}
                    </>
                  ) : (
                    <Skeleton className="h-16 w-full" />
                  )}
                </CardContent>
              </Card>

              <div>
                <p className="mb-2.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">Fonctionnalités</p>
                <div className="space-y-2">
                  {features.map((feature) => {
                    const locked = !hasPlan(userPlan, feature.minPlan);
                    const active = featureId === feature.id;
                    return (
                      <button
                        key={feature.id}
                        type="button"
                        onClick={() => setFeatureId(feature.id)}
                        className={cn(
                          "flex w-full items-start gap-3 rounded-lg border p-3.5 text-left transition-colors",
                          active ? "border-[#57d2ee] bg-accent/60" : "border-border bg-white hover:border-foreground/25 hover:bg-secondary/40",
                        )}
                        aria-pressed={active}
                      >
                        <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg border", active ? "border-[#57d2ee] bg-white" : "border-border bg-secondary")}>
                          <AiIcon feature={feature.id} className="size-4" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center justify-between gap-2">
                            <span className="text-sm font-semibold">{feature.label}</span>
                            {locked ? (
                              <Lock className="size-3.5 shrink-0 text-muted-foreground" aria-label={`Plan ${planLabel(feature.minPlan)} requis`} />
                            ) : (
                              <Badge tone={feature.minPlan === "free" ? "outline" : feature.minPlan === "starter" ? "primary" : "warning"}>
                                {planLabel(feature.minPlan)}
                              </Badge>
                            )}
                          </span>
                          <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">{feature.description}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </aside>

            {/* Colonne principale */}
            <div className="min-w-0 space-y-6">
              {planLocked ? (
                <Card>
                  <CardContent className="py-8">
                    <div className="flex items-start gap-3">
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-border bg-secondary"><Lock className="size-5 text-warning" /></span>
                      <div>
                        <h2 className="text-lg font-bold">{definition.label} nécessite le plan {planLabel(definition.minPlan)}</h2>
                        <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                          Votre plan actuel est {PLANS[userPlan].name}. Passez au plan {planLabel(definition.minPlan)} pour débloquer « {definition.label} » et davantage de crédits PDFly AI.
                        </p>
                        <div className="mt-5 flex flex-wrap gap-2">
                          <Button asChild><Link to={`/pricing?plan=${definition.minPlan}`}>Passer à {planLabel(definition.minPlan)}</Link></Button>
                          <Button variant="secondary" onClick={() => setFeatureId("summarize")}>Utiliser le résumé (Free)</Button>
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ) : (
                <>
                  {/* Étape 1 : documents */}
                  <Card>
                    <CardHeader className="flex flex-row items-start justify-between gap-3">
                      <div>
                        <CardTitle>1. Document traité (optionnel)</CardTitle>
                        <CardDescription>
                          {definition.documents.min === 2
                            ? "Sélectionnez exactement deux documents traités (PDF) à comparer."
                            : maxDocs > 1
                              ? `Sélectionnez de 1 à ${maxDocs} documents traités (PDF).`
                              : "Si vous avez déjà traité un document sur PDFly, vous pouvez le sélectionner. Sinon, collez le texte à l'étape suivante."}
                        </CardDescription>
                      </div>
                      <Badge tone={selectedIds.length >= definition.documents.min ? "primary" : "outline"}>
                        {selectedIds.length}/{maxDocs} sélectionné{selectedIds.length > 1 ? "s" : ""}
                      </Badge>
                    </CardHeader>
                    <CardContent>
                      {documentsQuery.isLoading ? (
                        <div className="space-y-2.5">
                          <Skeleton className="h-14 w-full" />
                          <Skeleton className="h-14 w-full" />
                        </div>
                      ) : documentsQuery.isError ? (
                        <Alert variant="danger">Impossible de charger vos documents.</Alert>
                      ) : documents.length === 0 ? (
                        <EmptyState
                          icon={<FileText className="size-5" />}
                          title="Aucun document traité"
                          description="PDFly AI analyse les documents que vous avez traités sur PDFly Flow. Commencez par fusionner, diviser ou compresser un PDF."
                          action={<Button size="sm" asChild><Link to="/tools">Traiter un document</Link></Button>}
                        />
                      ) : (
                        <>
                          <ul className="max-h-[300px] space-y-2 overflow-y-auto pr-1">
                            {documents.map((doc: SerializedDocument) => {
                              const checked = selectedIds.includes(doc.id);
                              const disabled = !checked && selectedIds.length >= maxDocs;
                              return (
                                <li key={doc.id}>
                                  <label
                                    className={cn(
                                      "flex cursor-pointer items-center gap-3 rounded-lg border px-3.5 py-2.5 transition-colors",
                                      checked ? "border-[#57d2ee] bg-accent/50" : "border-border hover:bg-secondary/40",
                                      disabled && "cursor-not-allowed opacity-55",
                                    )}
                                  >
                                    <input
                                      type="checkbox"
                                      className="peer sr-only"
                                      checked={checked}
                                      disabled={disabled}
                                      onChange={() => toggleDocument(doc.id)}
                                    />
                                    <span className={cn("flex size-5 shrink-0 items-center justify-center rounded border", checked ? "border-[#57d2ee] bg-primary text-primary-foreground" : "border-border bg-white")}>
                                      {checked ? <Check className="size-3" aria-hidden /> : null}
                                    </span>
                                    <span className="min-w-0 flex-1">
                                      <span className="block truncate text-sm font-semibold">{doc.originalName}</span>
                                      <span className="block text-xs text-muted-foreground">
                                        {doc.operation} · {doc.resultPages ? `${doc.resultPages} page(s) · ` : ""}{formatDateTime(doc.createdAt)}
                                        {doc.resultSize ? ` · ${formatBytes(doc.resultSize)}` : ""}
                                      </span>
                                    </span>
                                  </label>
                                </li>
                              );
                            })}
                          </ul>
                          {documents.length >= maxDocs && selectedIds.length === 0 ? (
                            <p className="mt-2 text-xs text-muted-foreground">Cliquez sur un document pour le sélectionner.</p>
                          ) : null}
                        </>
                      )}
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader>
                      <CardTitle>2. Texte du document (recommandé)</CardTitle>
                      <CardDescription>Collez ici le texte à analyser. C'est la façon la plus fiable d'utiliser PDFly AI sur ce déploiement.</CardDescription>
                    </CardHeader>
                    <CardContent>
                      <Textarea
                        id="ai-source-text"
                        value={sourceText}
                        onChange={(e) => setSourceText(e.target.value)}
                        placeholder="Collez le texte du document ici…"
                        rows={8}
                        maxLength={60000}
                      />
                      <p className="mt-1.5 text-xs text-muted-foreground">{sourceText.trim().length.toLocaleString("fr-FR")}/60 000 caractères</p>
                    </CardContent>
                  </Card>

                  {/* Étape 2 : paramètres */}
                  {(featureId === "chat" || featureId === "translate") && (
                    <Card>
                      <CardHeader>
                        <CardTitle>2. {featureId === "chat" ? "Votre question" : "Langue cible"}</CardTitle>
                        <CardDescription>
                          {featureId === "chat"
                            ? "La réponse s'appuie uniquement sur le contenu des documents sélectionnés."
                            : "Le document est traduit vers la langue choisie."}
                        </CardDescription>
                      </CardHeader>
                      <CardContent className="space-y-4">
                        {featureId === "chat" ? (
                          <div>
                            <Label htmlFor="ai-question">Question</Label>
                            <Textarea
                              id="ai-question"
                              value={question}
                              onChange={(e) => setQuestion(e.target.value)}
                              placeholder="ex. Quelles sont les échéances de paiement et les pénalités prévues ?"
                              maxLength={2000}
                              rows={4}
                            />
                            <p className="mt-1.5 text-xs text-muted-foreground">{question.trim().length}/2000 caractères</p>
                          </div>
                        ) : (
                          <Field label="Traduire vers" htmlFor="ai-language">
                            <Select id="ai-language" value={targetLanguage} onChange={(e) => setTargetLanguage(e.target.value)}>
                              {AI_TRANSLATE_LANGUAGES.map((lang) => (
                                <option key={lang.code} value={lang.code}>{lang.label}</option>
                              ))}
                            </Select>
                          </Field>
                        )}
                      </CardContent>
                    </Card>
                  )}

                  {/* Lancer */}
                  <Card>
                    <CardHeader>
                      <CardTitle>{featureId === "chat" || featureId === "translate" ? "4." : "3."} Lancer l'analyse</CardTitle>
                      <CardDescription>{definition.label} · {definition.credits} crédit par analyse · le texte fourni est envoyé au fournisseur IA configuré.</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      {error ? (
                        <Alert variant={errorCode === "AI_NOT_CONFIGURED" ? "warning" : "danger"} title={errorCode === "AI_NOT_CONFIGURED" ? "Service IA non configuré" : "Analyse impossible"}>
                          {error}
                          {errorCode === "AI_CREDITS_EXCEEDED" || errorCode === "PLAN_REQUIRED" ? (
                            <div className="mt-3">
                              <Button size="sm" variant="secondary" asChild><Link to="/pricing">Voir les plans</Link></Button>
                            </div>
                          ) : null}
                        </Alert>
                      ) : null}

                      {!error && validationErrors.length > 0 && selectedIds.length > 0 ? (
                        <Alert variant="info">{validationErrors[0]}</Alert>
                      ) : null}

                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <p className="text-xs text-muted-foreground">
                          {selectedIds.length === 0
                            ? "Sélectionnez au moins un document pour continuer."
                            : `${selectedIds.length} document${selectedIds.length > 1 ? "s" : ""} prêt${selectedIds.length > 1 ? "s" : ""} · ${definition.credits} crédit consommé.`}
                        </p>
                        <Button onClick={handleRun} disabled={runMutation.isPending || validationErrors.length > 0}>
                          {runMutation.isPending ? <Loader2 className="animate-spin" /> : featureId === "rename" ? <Wand2 /> : <Sparkles />}
                          {runMutation.isPending ? "Analyse en cours…" : `Lancer « ${definition.label} »`}
                        </Button>
                      </div>
                    </CardContent>
                  </Card>

                  {/* Résultats */}
                  {results.length > 0 ? (
                    <Card>
                      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
                        <div>
                          <CardTitle>Résultat</CardTitle>
                          <CardDescription>
                            {activeResult ? `${activeResult.label} · ${formatDateTime(activeResult.createdAt)} · modèle ${activeResult.model}` : ""}
                          </CardDescription>
                        </div>
                        <div className="flex items-center gap-2">
                          {activeResult ? (
                            <Button variant="secondary" size="sm" onClick={() => void copyResult()}>
                              <Copy /> {activeResult.filename ? "Copier le nom" : "Copier"}
                            </Button>
                          ) : null}
                        </div>
                      </CardHeader>
                      <CardContent className="space-y-5">
                        {results.length > 1 ? (
                          <div className="flex flex-wrap gap-2">
                            {results.map((entry) => (
                              <button
                                key={entry.id}
                                type="button"
                                onClick={() => setActiveResultId(entry.id)}
                                className={cn(
                                  "rounded-md border px-2.5 py-1 text-xs font-medium transition-colors",
                                  activeResult?.id === entry.id ? "border-foreground/30 bg-secondary text-foreground" : "border-border text-muted-foreground hover:bg-secondary/50",
                                )}
                              >
                                {entry.label} · {formatDate(entry.createdAt)} {new Date(entry.createdAt).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}
                              </button>
                            ))}
                          </div>
                        ) : null}

                        {activeResult?.feature === "rename" && activeResult.filename ? (
                          <div className="rounded-lg border border-[#bfe9f4] bg-[#f3fbfd] p-4">
                            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Nom de fichier suggéré</p>
                            <p className="mt-1.5 break-all font-mono text-lg font-bold text-foreground">{activeResult.filename}</p>
                            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                              Copiez ce nom et renommez votre fichier lors du téléchargement. PDFly Flow ne modifie pas le nom du document stocké.
                            </p>
                          </div>
                        ) : null}

                        <div className="rounded-lg border border-border bg-secondary/30 p-4">
                          <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground">{activeResult?.result}</p>
                        </div>

                        <p className="text-xs leading-relaxed text-muted-foreground">
                          Documents analysés : {activeResult?.documentNames.join(", ") || "—"}. PDFly AI peut se tromper : vérifiez les informations importantes dans le document d'origine. Les résultats ne sont pas conservés côté serveur au-delà du journal d'usage.
                        </p>
                      </CardContent>
                    </Card>
                  ) : null}
                </>
              )}

              {/* Avertissement honnête */}
              <div className="flex items-start gap-3 rounded-lg border border-border px-4 py-3.5 text-xs leading-relaxed text-muted-foreground">
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
                <p>
                  PDFly AI fonctionne à partir du texte extractible de vos PDF. Les documents scannés sans couche de texte (nécessitant de l'OCR) ne peuvent pas être analysés tant que l'OCR n'est pas intégré. Aucune réponse factice n'est générée en cas d'échec.
                </p>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
