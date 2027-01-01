import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BookmarkPlus,
  CheckCircle2,
  Clock,
  Download,
  File as FileIcon,
  FileText,
  Image as ImageIcon,
  Info,
  Loader2,
  Play,
  RotateCcw,
  Save,
  ShieldAlert,
  Sparkles,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import {
  PLANS,
  formatBytes,
  getTool,
  hasPlan,
  validateToolOptions,
  type PlanId,
  type ToolDefinition,
  type ToolOptions,
} from "@pdfly/shared";
import {
  ApiError,
  api,
  createUploadAndUpload,
  deleteDocument,
  saveTemplate,
  updateTemplate,
  type DocumentsListResponse,
  type SerializedDocument,
  type TemplateRecord,
} from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { ToolIcon } from "@/lib/toolIcons";
import { cn, formatDate, formatDateTime } from "@/lib/utils";
import { processPdfClient, downloadBlob } from "@/lib/pdfClient";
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
  DialogTrigger,
  EmptyState,
  Input,
  Label,
  Progress,
  Select,
  StatusBadge,
} from "@/components/ui";

interface OptionsState {
  ranges: string;
  angle: 90 | 180 | 270;
  watermarkText: string;
  watermarkOpacity: number;
  numberingStart: number;
  pageOrder: string;
  signPage: number;
  signX: number;
  signY: number;
  signWidth: number;
  compressionLevel: "light" | "balanced" | "strong";
  layout: "none" | "classique" | "editorial" | "minimal" | "corporate";
  format: "original" | "A4" | "A5" | "A3";
  language: "fr" | "en" | "es";
  title: string;
}

const DEFAULT_OPTIONS: OptionsState = {
  ranges: "",
  angle: 90,
  watermarkText: "",
  watermarkOpacity: 0.18,
  numberingStart: 1,
  pageOrder: "",
  signPage: 1,
  signX: 0.62,
  signY: 0.08,
  signWidth: 0.28,
  compressionLevel: "balanced",
  layout: "none",
  format: "original",
  language: "fr",
  title: "",
};

function normalizeMime(file: File): string {
  const raw = (file.type || "").split(";")[0]!.trim().toLowerCase();
  if (raw === "image/jpg" || raw === "image/pjpeg") return "image/jpeg";
  if (raw) return raw;
  const lower = file.name.toLowerCase();
  if (lower.endsWith(".pdf")) return "application/pdf";
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  return "application/octet-stream";
}

function fileKindLabel(file: File): string {
  const mime = normalizeMime(file);
  if (mime === "application/pdf") return "PDF";
  if (mime === "image/png") return "PNG";
  if (mime === "image/jpeg") return "JPG";
  return mime.split("/").pop()?.toUpperCase() ?? "Fichier";
}

function planTone(plan: PlanId): "outline" | "primary" | "warning" {
  return plan === "free" ? "outline" : plan === "starter" ? "primary" : "warning";
}

export default function ToolWorkspacePage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user, entitlements, reload } = useAuth();
  const tool = getTool(id);

  const [files, setFiles] = useState<File[]>([]);
  const [options, setOptions] = useState<OptionsState>(DEFAULT_OPTIONS);
  const [dragging, setDragging] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [progress, setProgress] = useState<{ active: boolean; step: string; done: number; total: number }>({
    active: false,
    step: "",
    done: 0,
    total: 0,
  });
  const [doc, setDoc] = useState<SerializedDocument | null>(null);
  const [pollTimedOut, setPollTimedOut] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [saveOpen, setSaveOpen] = useState(false);
  const [templateName, setTemplateName] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const pollCount = useRef(0);
  const pollTimer = useRef<number | null>(null);

  const userPlan: PlanId = entitlements?.plan ?? "free";
  const plan = PLANS[userPlan];
  const locked = tool ? !hasPlan(userPlan, tool.plan) : false;

  const templatesQuery = useQuery({
    queryKey: ["templates", tool?.id],
    queryFn: () => api.get<TemplateRecord[]>(`/templates?toolId=${encodeURIComponent(tool!.id)}`),
    enabled: Boolean(user && tool),
  });

  // Réinitialise l'état quand on change d'outil.
  useEffect(() => {
    setFiles([]);
    setOptions(DEFAULT_OPTIONS);
    setFileError(null);
    setSubmitError(null);
    setDoc(null);
    setPollTimedOut(false);
    setProgress({ active: false, step: "", done: 0, total: 0 });
    pollCount.current = 0;
    if (pollTimer.current) {
      window.clearTimeout(pollTimer.current);
      pollTimer.current = null;
    }
  }, [id]);

  useEffect(
    () => () => {
      if (pollTimer.current) window.clearTimeout(pollTimer.current);
    },
    [],
  );

  const isSign = tool?.id === "sign";
  const acceptsMultiple = tool ? tool.input === "multiple" || isSign : false;
  const acceptAttr = tool ? (isSign ? ".pdf,.png,application/pdf,image/png" : tool.accept.join(",")) : "";

  const selectedTotal = useMemo(() => files.reduce((sum, f) => sum + f.size, 0), [files]);
  const maxBytes = plan.limits.maxFileSizeMB * 1024 * 1024;

  const validateAndAddFiles = useCallback(
    (incoming: File[]) => {
      if (!tool) return;
      setFileError(null);
      const existing = acceptsMultiple ? [...files] : [];
      const errors: string[] = [];
      const accepted: File[] = [];

      const maxCount = isSign ? 2 : tool.input === "single" ? 1 : tool.id === "merge" || tool.id === "images-to-pdf" ? 20 : 20;
      for (const file of incoming) {
        const mime = normalizeMime(file);
        const lower = file.name.toLowerCase();
        const isPdf = mime === "application/pdf" && lower.endsWith(".pdf");
        const isImage = (mime === "image/jpeg" || mime === "image/png") && /\.(jpe?g|png)$/.test(lower);
        if (isSign) {
          if (!isPdf && !(mime === "image/png" && lower.endsWith(".png"))) {
            errors.push(`« ${file.name} » : Signer PDF attend un PDF et une image PNG.`);
            continue;
          }
        } else if (!tool.accept.includes(mime)) {
          errors.push(`« ${file.name} » : type non accepté (${tool.accept.map((a) => (a === "application/pdf" ? "PDF" : a === "image/png" ? "PNG" : "JPG")).join(", ")}).`);
          continue;
        } else if (mime === "application/pdf" && !lower.endsWith(".pdf")) {
          errors.push(`« ${file.name} » : l'extension ne correspond pas à un PDF.`);
          continue;
        } else if (mime !== "application/pdf" && !isImage) {
          errors.push(`« ${file.name} » : image JPG ou PNG attendue.`);
          continue;
        }
        if (file.size <= 0) {
          errors.push(`« ${file.name} » est vide.`);
          continue;
        }
        if (file.size > maxBytes) {
          errors.push(`« ${file.name} » dépasse la limite de ${plan.limits.maxFileSizeMB} Mo de votre plan ${plan.name}.`);
          continue;
        }
        if (existing.length + accepted.length >= maxCount) {
          errors.push(`Maximum ${maxCount} fichier${maxCount > 1 ? "s" : ""} pour cet outil.`);
          break;
        }
        if (isSign) {
          const pdfCount = [...existing, ...accepted].filter((f) => normalizeMime(f) === "application/pdf").length + (isPdf ? 1 : 0);
          const pngCount = [...existing, ...accepted].filter((f) => normalizeMime(f) === "image/png").length + (mime === "image/png" ? 1 : 0);
          if (pdfCount > 1) {
            errors.push("Un seul PDF à signer à la fois.");
            continue;
          }
          if (pngCount > 1) {
            errors.push("Une seule image de signature PNG à la fois.");
            continue;
          }
        }
        const duplicate = [...existing, ...accepted].some((f) => f.name === file.name && f.size === file.size && f.lastModified === file.lastModified);
        if (duplicate) continue;
        accepted.push(file);
      }
      let next = [...existing, ...accepted];
      if (tool.input === "single" && !isSign) next = next.slice(-1);
      if (isSign) {
        // Le premier fichier doit toujours être le PDF, le second la signature PNG.
        next = [...next.filter((f) => normalizeMime(f) === "application/pdf"), ...next.filter((f) => normalizeMime(f) === "image/png")];
      }
      setFiles(next);
      if (errors.length > 0) {
        setFileError(errors.join(" "));
      } else if (accepted.length > 0) {
        toast.success(`${accepted.length} fichier${accepted.length > 1 ? "s" : ""} ajouté${accepted.length > 1 ? "s" : ""}.`);
      }
    },
    [acceptsMultiple, files, isSign, maxBytes, plan.limits.maxFileSizeMB, plan.name, tool],
  );

  const onDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    if (locked || !tool?.implemented) return;
    const dropped = Array.from(event.dataTransfer.files ?? []);
    if (dropped.length > 0) validateAndAddFiles(dropped);
  };

  const removeFile = (index: number) => {
    setFiles((prev) => prev.filter((_, i) => i !== index));
    setFileError(null);
  };

  const moveFile = (index: number, direction: -1 | 1) => {
    setFiles((prev) => {
      const target = index + direction;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      [next[index], next[target]] = [next[target]!, next[index]!];
      return next;
    });
  };

  const refreshEntitlements = useCallback(() => {
    void reload();
    void queryClient.invalidateQueries({ queryKey: ["documents"] });
    void queryClient.invalidateQueries({ queryKey: ["notifications"] });
  }, [queryClient, reload]);

  // Interrogation du statut tant que le traitement est en attente (mode BullMQ).
  useEffect(() => {
    if (!doc || (doc.status !== "pending" && doc.status !== "processing")) return;
    if (pollTimedOut) return;
    let cancelled = false;
    pollTimer.current = window.setTimeout(async () => {
      if (cancelled) return;
      pollCount.current += 1;
      try {
        const fresh = await api.get<SerializedDocument>(`/documents/${doc.id}`);
        if (cancelled) return;
        setDoc(fresh);
        if (fresh.status === "completed" || fresh.status === "failed") {
          refreshEntitlements();
          if (fresh.status === "completed") toast.success("Traitement terminé. Votre document est prêt.");
          else toast.error(fresh.errorMessage ?? "Le traitement a échoué.");
          return;
        }
      } catch {
        /* nouvelle tentative au prochain tick */
      }
      if (pollCount.current >= 120) {
        setPollTimedOut(true);
      }
    }, 1800);
    return () => {
      cancelled = true;
      if (pollTimer.current) {
        window.clearTimeout(pollTimer.current);
        pollTimer.current = null;
      }
    };
  }, [doc, pollTimedOut, refreshEntitlements]);

  const resetAll = () => {
    if (pollTimer.current) window.clearTimeout(pollTimer.current);
    pollTimer.current = null;
    pollCount.current = 0;
    setFiles([]);
    setOptions(DEFAULT_OPTIONS);
    setFileError(null);
    setSubmitError(null);
    setDoc(null);
    setPollTimedOut(false);
    setProgress({ active: false, step: "", done: 0, total: 0 });
    if (inputRef.current) inputRef.current.value = "";
  };

  const buildPayloadOptions = (): ToolOptions => {
    const payload: Record<string, unknown> = {
      layout: options.layout,
      format: options.format,
      language: options.language,
    };
    if (tool?.optionFields.includes("ranges") && options.ranges.trim()) payload.ranges = options.ranges.trim();
    if (tool?.optionFields.includes("angle")) payload.angle = options.angle;
    if (tool?.optionFields.includes("watermarkText")) {
      payload.watermarkText = options.watermarkText.trim();
      payload.watermarkOpacity = options.watermarkOpacity;
    }
    if (tool?.optionFields.includes("numberingStart")) payload.numberingStart = Math.max(1, Math.round(options.numberingStart || 1));
    if (tool?.optionFields.includes("pageOrder") && options.pageOrder.trim()) payload.pageOrder = options.pageOrder.trim();
    if (tool?.optionFields.includes("compressionLevel")) payload.compressionLevel = options.compressionLevel;
    if (tool?.optionFields.includes("signPage")) {
      payload.signPage = Math.max(1, Math.round(options.signPage || 1));
      payload.signX = options.signX;
      payload.signY = options.signY;
      payload.signWidth = options.signWidth;
    }
    if (options.title.trim()) payload.title = options.title.trim();
    return payload as unknown as ToolOptions;
  };

  const handleRun = async () => {
    if (!tool) return;
    setSubmitError(null);
    if (!tool.implemented) {
      setSubmitError("Cet outil n'est pas encore disponible.");
      return;
    }
    if (locked) {
      setSubmitError(`L'outil « ${tool.name} » nécessite le plan ${PLANS[tool.plan].name}.`);
      return;
    }
    if (files.length === 0) {
      setSubmitError("Ajoutez au moins un fichier pour lancer le traitement.");
      return;
    }
    if (tool.input === "multiple" && tool.id === "merge" && files.length < 2) {
      setSubmitError("Sélectionnez au moins deux PDF à fusionner.");
      return;
    }
    if (isSign) {
      const pdfs = files.filter((f) => normalizeMime(f) === "application/pdf");
      const pngs = files.filter((f) => normalizeMime(f) === "image/png");
      if (pdfs.length !== 1 || pngs.length !== 1) {
        setSubmitError("Fournissez exactement un PDF à signer et une image PNG de signature.");
        return;
      }
    }
    const payloadOptions = buildPayloadOptions();
    const optionErrors = validateToolOptions(tool.id, payloadOptions);
    if (optionErrors.length > 0) {
      setSubmitError(optionErrors.join(" "));
      return;
    }

    const orderedFiles = isSign
      ? [...files.filter((f) => normalizeMime(f) === "application/pdf"), ...files.filter((f) => normalizeMime(f) === "image/png")]
      : files;

    setDoc(null);
    setPollTimedOut(false);
    pollCount.current = 0;
    setProgress({ active: true, step: "Traitement local en cours…", done: 0, total: orderedFiles.length });
    try {
      // Mode local (fonctionne sans backend) : traitement réel dans le navigateur
      const result = await processPdfClient({
        toolId: tool.id,
        files: orderedFiles,
        options: payloadOptions as any,
        maxPages: plan.limits.maxPagesPerFile,
        planName: plan.name,
      });
      const blobUrl = URL.createObjectURL(result.blob);
      const sourceSize = orderedFiles.reduce((sum, f) => sum + f.size, 0);
      const localDoc: any = {
        id: "local-" + Date.now(),
        toolId: tool.id,
        operation: tool.name,
        originalName: orderedFiles[0]?.name || "document.pdf",
        status: "completed",
        fileSize: sourceSize,
        resultSize: result.blob.size,
        resultPages: result.pages ?? null,
        downloadUrl: blobUrl,
        note: result.note || "Traitement effectué localement dans votre navigateur.",
        createdAt: new Date().toISOString(),
        completedAt: new Date().toISOString(),
        errorMessage: null,
      };
      (window as any).__pdflyLastBlob = { blob: result.blob, filename: result.filename };
      setDoc(localDoc);
      toast.success("Traitement terminé. Votre document est prêt.");
      // Enregistrement best-effort dans l'historique (si connecté)
      try {
        const { getAccessToken } = await import("@/lib/api");
        if (getAccessToken()) {
          await api.post("/documents", {
            originalName: localDoc.originalName,
            toolId: tool.id,
            operation: tool.name,
            status: "completed",
            inputs: { files: orderedFiles.map((f) => f.name) },
            fileSize: result.blob.size,
            fileType: "application/pdf",
            resultSize: result.blob.size,
            resultPages: result.pages ?? null,
            options: payloadOptions ?? {},
            note: localDoc.note,
          });
          void historyQuery.refetch();
        }
      } catch { /* historique non bloquant */ }
    } catch (error) {
      if (error instanceof ApiError) {
        setSubmitError(error.message);
      } else {
        setSubmitError(error instanceof Error ? error.message : "Une erreur inattendue est survenue. Réessayez.");
      }
    } finally {
      setProgress({ active: false, step: "", done: 0, total: 0 });
    }
  };

    const handleDownload = async () => {
    if (!doc) return;
    setDownloading(true);
    try {
      const local = (window as any).__pdflyLastBlob;
      if (local?.blob) {
        const url = URL.createObjectURL(local.blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = local.filename || "resultat.pdf";
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        return;
      }
      if (doc.downloadUrl) {
        const link = document.createElement("a");
        link.href = doc.downloadUrl;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        document.body.appendChild(link);
        link.click();
        link.remove();
        return;
      }
      const result = await api.get<{ url: string; filename: string }>(`/documents/${doc.id}/download`);
      const link = document.createElement("a");
      link.href = result.url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Téléchargement impossible.");
    } finally {
      setDownloading(false);
    }
  };

const handleDeleteDoc = async () => {
    if (!doc) return;
    try {
      await deleteDocument(doc.id);
      toast.success("Document et fichiers supprimés.");
      resetAll();
      void queryClient.invalidateQueries({ queryKey: ["documents"] });
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Suppression impossible.");
    }
  };

  const applyTemplate = (template: TemplateRecord) => {
    const s = template.settings ?? {};
    setOptions((prev) => ({
      ...prev,
      ...(s.ranges !== undefined ? { ranges: s.ranges } : {}),
      ...(s.angle !== undefined ? { angle: s.angle } : {}),
      ...(s.layout !== undefined ? { layout: s.layout as OptionsState["layout"] } : {}),
      ...(s.format !== undefined ? { format: s.format as OptionsState["format"] } : {}),
      ...(s.language !== undefined ? { language: s.language as OptionsState["language"] } : {}),
    }));
    toast.success(`Modèle « ${template.name} » appliqué.`);
  };

  const createTemplate = useMutation({
    mutationFn: async (name: string) => {
      if (!tool) throw new Error("Outil inconnu");
      const settings: TemplateRecord["settings"] = {
        layout: options.layout,
        format: options.format,
        language: options.language,
        ...(tool.optionFields.includes("ranges") && options.ranges.trim() ? { ranges: options.ranges.trim() } : {}),
        ...(tool.optionFields.includes("angle") ? { angle: options.angle } : {}),
      };
      return saveTemplate({ name, toolId: tool.id, settings });
    },
    onSuccess: () => {
      toast.success("Modèle enregistré.");
      setSaveOpen(false);
      setTemplateName("");
      void queryClient.invalidateQueries({ queryKey: ["templates", tool?.id] });
      void queryClient.invalidateQueries({ queryKey: ["templates", "all"] });
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Enregistrement impossible."),
  });

  const removeTemplate = useMutation({
    mutationFn: (templateId: string) => api.delete(`/templates/${templateId}`),
    onSuccess: () => {
      toast.success("Modèle supprimé.");
      void queryClient.invalidateQueries({ queryKey: ["templates", tool?.id] });
      void queryClient.invalidateQueries({ queryKey: ["templates", "all"] });
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Suppression impossible."),
  });

  const historyQuery = useQuery({
    queryKey: ["documents", "recent", tool?.id],
    queryFn: () => api.get<DocumentsListResponse>(`/documents?toolId=${encodeURIComponent(tool!.id)}&limit=5`),
    enabled: Boolean(user && tool),
  });

  if (!tool) {
    return (
      <div className="page-container py-16">
        <EmptyState
          icon={<FileText className="size-5" />}
          title="Outil introuvable"
          description="Cet outil n'existe pas ou n'est plus disponible."
          action={<Button onClick={() => navigate("/tools")}>Retour aux outils</Button>}
        />
      </div>
    );
  }

  const busy = progress.active;
  const downloadLabel = tool.id === "pdf-to-images" ? "Télécharger le ZIP" : "Télécharger le PDF";
  const isLocalResult = doc?.id?.startsWith("local-") ?? false;
  const quotaWindowLabel = userPlan === "free" ? "ce mois" : "sur votre période de 30 jours";
  const quotaExhausted = entitlements ? entitlements.usage.operationsRemaining <= 0 : false;
  const planExpired = entitlements?.expiresAt ? new Date(entitlements.expiresAt).getTime() <= Date.now() : false;

  return (
    <div className="page-container py-8 sm:py-10">
      <Link to="/tools" className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Tous les outils
      </Link>

      <div className="mt-5 flex flex-col gap-5 border-b border-border pb-7 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-4">
          <span className="flex size-14 shrink-0 items-center justify-center rounded-lg border border-border bg-secondary">
            <ToolIcon toolId={tool.id} className="size-6" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-extrabold tracking-[-0.03em] sm:text-3xl">{tool.name}</h1>
              <Badge tone={planTone(tool.plan)}>Plan {tool.plan === "free" ? "Free" : PLANS[tool.plan].name}</Badge>
              {!tool.implemented ? <Badge tone="neutral"><Clock className="size-3" /> Bientôt disponible</Badge> : null}
            </div>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base">{tool.description}</p>
          </div>
        </div>
      </div>

      {!tool.implemented ? (
        <div className="mt-8 max-w-2xl">
          <Alert variant="warning" title="Cet outil n'est pas encore disponible">
            Le moteur de « {tool.name} » n'est pas encore livré. Aucun résultat factice n'est généré : l'outil sera activé dès que le traitement réel sera disponible.
            {tool.plan !== "free" ? ` Il est prévu pour le plan ${PLANS[tool.plan].name}.` : ""}
          </Alert>
          <div className="mt-5 flex flex-wrap gap-3">
            <Button onClick={() => navigate("/tools")}>Voir les outils disponibles</Button>
            <Button variant="secondary" asChild>
              <Link to="/pricing">Voir les plans</Link>
            </Button>
          </div>
        </div>
      ) : locked ? (
        <div className="mt-8 max-w-2xl">
          <Card>
            <CardContent className="py-7">
              <div className="flex items-start gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-border bg-secondary"><ShieldAlert className="size-5 text-warning" /></span>
                <div>
                  <h2 className="text-lg font-bold">Plan {PLANS[tool.plan].name} requis</h2>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                    L'outil « {tool.name} » est inclus à partir du plan {PLANS[tool.plan].name}. Votre plan actuel est {plan.name}
                    {entitlements?.expiresAt ? ` (valable jusqu'au ${formatDate(entitlements.expiresAt)})` : ""}.
                  </p>
                  <ul className="mt-4 space-y-1.5 text-sm text-muted-foreground">
                    {PLANS[tool.plan].features.slice(0, 3).map((f) => (
                      <li key={f} className="flex items-center gap-2"><CheckCircle2 className="size-4 text-success" aria-hidden /> {f}</li>
                    ))}
                  </ul>
                  <div className="mt-5 flex flex-wrap gap-3">
                    <Button asChild><Link to={`/pricing?plan=${tool.plan}`}>Passer à {PLANS[tool.plan].name} · {PLANS[tool.plan].price.toLocaleString("fr-FR").replace(/\u202f|\u00a0/g, " ")} FCFA</Link></Button>
                    <Button variant="secondary" asChild><Link to="/tools">Choisir un autre outil</Link></Button>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      ) : (
        <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_330px]">
          {/* Colonne principale */}
          <div className="min-w-0 space-y-6">
            {tool.note ? (
              <Alert variant="info"><span className="font-medium">Bon à savoir :</span> {tool.note}</Alert>
            ) : null}

            {/* 1. Fichiers */}
            <Card>
              <CardHeader className="flex flex-row items-center justify-between gap-3">
                <div>
                  <CardTitle>1. Vos fichiers</CardTitle>
                  <CardDescription>
                    {isSign
                      ? "Ajoutez le PDF à signer puis votre signature manuscrite au format PNG (fond transparent recommandé)."
                      : tool.input === "single"
                        ? "Ajoutez un seul fichier. Formats acceptés : PDF uniquement."
                        : tool.id === "images-to-pdf"
                          ? "Ajoutez vos images JPG ou PNG (20 maximum). Chaque image devient une page, dans l'ordre affiché."
                          : "Ajoutez au moins deux PDF (20 maximum). L'ordre de la liste détermine l'ordre de fusion."}
                  </CardDescription>
                </div>
                <Badge tone="outline">{files.length} fichier{files.length > 1 ? "s" : ""}</Badge>
              </CardHeader>
              <CardContent className="space-y-4">
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragging(true);
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={onDrop}
                  className={cn(
                    "flex flex-col items-center justify-center rounded-lg border border-dashed px-5 py-8 text-center transition-colors",
                    dragging ? "border-[#57d2ee] bg-accent" : "border-border bg-secondary/30",
                  )}
                >
                  <span className="flex size-11 items-center justify-center rounded-lg border border-border bg-white">
                    <UploadCloud className="size-5 text-muted-foreground" aria-hidden />
                  </span>
                  <p className="mt-3 text-sm font-semibold">Glissez-déposez vos fichiers ici</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    ou sélectionnez-les depuis votre appareil · max {plan.limits.maxFileSizeMB} Mo par fichier ({plan.name})
                  </p>
                  <input
                    ref={inputRef}
                    type="file"
                    className="sr-only"
                    accept={acceptAttr}
                    multiple={acceptsMultiple}
                    onChange={(e) => {
                      const picked = Array.from(e.target.files ?? []);
                      if (picked.length > 0) validateAndAddFiles(picked);
                      e.target.value = "";
                    }}
                    aria-label="Choisir des fichiers"
                  />
                  <Button variant="secondary" size="sm" className="mt-4" onClick={() => inputRef.current?.click()} disabled={busy}>
                    <FileIcon /> Choisir {acceptsMultiple ? "des fichiers" : "un fichier"}
                  </Button>
                  {isSign && files.length === 0 ? (
                    <p className="mt-3 text-xs text-muted-foreground">Astuce : sélectionnez le PDF et le PNG en une seule fois (Ctrl/Cmd + clic).</p>
                  ) : null}
                </div>

                {fileError ? <Alert variant="danger">{fileError}</Alert> : null}

                {files.length > 0 ? (
                  <div>
                    <ul className="divide-y divide-border rounded-lg border border-border">
                      {files.map((file, index) => (
                        <li key={`${file.name}-${file.size}-${file.lastModified}`} className="flex items-center gap-3 px-3 py-2.5">
                          <span className="flex size-9 shrink-0 items-center justify-center rounded-md border border-border bg-secondary text-[10px] font-bold">
                            {fileKindLabel(file)}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium">{file.name}</p>
                            <p className="text-xs text-muted-foreground">
                              {formatBytes(file.size)}
                              {tool.input === "multiple" && !isSign ? ` · position ${index + 1}` : ""}
                              {isSign ? (normalizeMime(file) === "application/pdf" ? " · document à signer" : " · signature PNG") : ""}
                            </p>
                          </div>
                          {tool.input === "multiple" && !isSign && files.length > 1 ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                className="flex size-8 items-center justify-center rounded-md border border-border text-muted-foreground hover:bg-secondary hover:text-foreground disabled:opacity-40"
                                onClick={() => moveFile(index, -1)}
                                disabled={index === 0 || busy}
                                aria-label={`Monter ${file.name}`}
                              >
                                <ArrowUp className="size-3.5" />
                              </button>
                              <button
                                type="button"
                                className="flex size-8 items-center justify-center rounded-md border border-border text-muted-foreground hover:bg-secondary hover:text-foreground disabled:opacity-40"
                                onClick={() => moveFile(index, 1)}
                                disabled={index === files.length - 1 || busy}
                                aria-label={`Descendre ${file.name}`}
                              >
                                <ArrowDown className="size-3.5" />
                              </button>
                            </div>
                          ) : null}
                          <button
                            type="button"
                            className="flex size-8 items-center justify-center rounded-md border border-border text-muted-foreground hover:bg-secondary hover:text-destructive disabled:opacity-40"
                            onClick={() => removeFile(index)}
                            disabled={busy}
                            aria-label={`Retirer ${file.name}`}
                          >
                            <X className="size-3.5" />
                          </button>
                        </li>
                      ))}
                    </ul>
                    <p className="mt-2 text-xs text-muted-foreground">
                      Total : {formatBytes(selectedTotal)} · {files.length} fichier{files.length > 1 ? "s" : ""}
                    </p>
                  </div>
                ) : null}
              </CardContent>
            </Card>

            {/* 2. Options */}
            <Card>
              <CardHeader>
                <CardTitle>2. Options de l'outil</CardTitle>
                <CardDescription>Ces réglages sont appliqués lors du traitement de votre document.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-5">
                {tool.optionFields.length === 0 && tool.id !== "sign" ? (
                  <p className="text-sm text-muted-foreground">Aucune option spécifique n'est nécessaire pour cet outil : lancez le traitement directement.</p>
                ) : null}

                {tool.optionFields.includes("ranges") ? (
                  <div>
                    <Label htmlFor="opt-ranges">Pages {tool.id === "delete-pages" ? "à supprimer" : "à extraire"}</Label>
                    <Input
                      id="opt-ranges"
                      value={options.ranges}
                      onChange={(e) => setOptions((o) => ({ ...o, ranges: e.target.value }))}
                      placeholder="ex. 1-3,5"
                      disabled={busy}
                    />
                    <p className="mt-1.5 text-xs text-muted-foreground">
                      Utilisez des plages séparées par des virgules : <code>1-3,5,8-10</code>.
                      {tool.id === "delete-pages" ? " Toutes les pages ne peuvent pas être supprimées." : ""}
                    </p>
                  </div>
                ) : null}

                {tool.optionFields.includes("angle") ? (
                  <div>
                    <Label htmlFor="opt-angle">Angle de rotation</Label>
                    <Select
                      id="opt-angle"
                      value={options.angle}
                      onChange={(e) => setOptions((o) => ({ ...o, angle: Number(e.target.value) as 90 | 180 | 270 }))}
                      disabled={busy}
                    >
                      <option value={90}>90° (horaire)</option>
                      <option value={180}>180°</option>
                      <option value={270}>270° (anti-horaire)</option>
                    </Select>
                  </div>
                ) : null}

                {tool.optionFields.includes("compressionLevel") ? (
                  <div>
                    <Label htmlFor="opt-compression">Niveau de compression</Label>
                    <Select
                      id="opt-compression"
                      value={options.compressionLevel}
                      onChange={(e) => setOptions((o) => ({ ...o, compressionLevel: e.target.value as OptionsState["compressionLevel"] }))}
                      disabled={busy}
                    >
                      <option value="light">Structure seule — sans perte</option>
                      <option value="balanced">Équilibré — images JPEG recompressées (qualité ~72 %)</option>
                      <option value="strong">Fort — images JPEG réduites (qualité ~50 %)</option>
                    </Select>
                    <p className="mt-1.5 text-xs text-muted-foreground">
                      Les niveaux Équilibré et Fort recompressent les images JPEG intégrées (légère perte visuelle) ; le texte reste sélectionnable. Le poids avant/après est indiqué dans le résultat. Si aucune réduction n'est possible, le fichier d'origine est renvoyé.
                    </p>
                  </div>
                ) : null}

                {tool.optionFields.includes("watermarkText") ? (
                  <div className="grid gap-4 sm:grid-cols-[1fr_200px]">
                    <div>
                      <Label htmlFor="opt-watermark">Texte du filigrane</Label>
                      <Input
                        id="opt-watermark"
                        value={options.watermarkText}
                        onChange={(e) => setOptions((o) => ({ ...o, watermarkText: e.target.value }))}
                        placeholder="ex. CONFIDENTIEL"
                        maxLength={120}
                        disabled={busy}
                      />
                    </div>
                    <div>
                      <Label htmlFor="opt-opacity">Opacité : {Math.round(options.watermarkOpacity * 100)} %</Label>
                      <input
                        id="opt-opacity"
                        type="range"
                        min={0.05}
                        max={1}
                        step={0.01}
                        value={options.watermarkOpacity}
                        onChange={(e) => setOptions((o) => ({ ...o, watermarkOpacity: Number(e.target.value) }))}
                        className="mt-3 h-2 w-full accent-[#57d2ee]"
                        disabled={busy}
                      />
                      <p className="mt-2 text-xs text-muted-foreground">De 5 % (discret) à 100 % (opaque).</p>
                    </div>
                  </div>
                ) : null}

                {tool.optionFields.includes("numberingStart") ? (
                  <div className="max-w-[220px]">
                    <Label htmlFor="opt-start">Numéro de départ</Label>
                    <Input
                      id="opt-start"
                      type="number"
                      min={1}
                      max={100000}
                      value={options.numberingStart}
                      onChange={(e) => setOptions((o) => ({ ...o, numberingStart: Number(e.target.value) }))}
                      disabled={busy}
                    />
                    <p className="mt-1.5 text-xs text-muted-foreground">La première page portera ce numéro, en bas au centre.</p>
                  </div>
                ) : null}

                {tool.optionFields.includes("pageOrder") ? (
                  <div>
                    <Label htmlFor="opt-order">Nouvel ordre des pages</Label>
                    <Input
                      id="opt-order"
                      value={options.pageOrder}
                      onChange={(e) => setOptions((o) => ({ ...o, pageOrder: e.target.value }))}
                      placeholder="ex. 3,1,2"
                      disabled={busy}
                    />
                    <p className="mt-1.5 text-xs text-muted-foreground">Indiquez les numéros de pages dans l'ordre souhaité. Vous pouvez répéter une page (ex. 1,1,2).</p>
                  </div>
                ) : null}

                {tool.optionFields.includes("signPage") ? (
                  <div className="space-y-4">
                    <div className="grid gap-4 sm:grid-cols-[1fr_1fr]">
                      <div>
                        <Label htmlFor="opt-sign-page">Page de signature</Label>
                        <Input
                          id="opt-sign-page"
                          type="number"
                          min={1}
                          value={options.signPage}
                          onChange={(e) => setOptions((o) => ({ ...o, signPage: Number(e.target.value) }))}
                          disabled={busy}
                        />
                      </div>
                      <div>
                        <Label htmlFor="opt-sign-width">Largeur de la signature : {Math.round(options.signWidth * 100)} %</Label>
                        <input
                          id="opt-sign-width"
                          type="range"
                          min={0.05}
                          max={0.8}
                          step={0.01}
                          value={options.signWidth}
                          onChange={(e) => setOptions((o) => ({ ...o, signWidth: Number(e.target.value) }))}
                          className="mt-3 h-2 w-full accent-[#57d2ee]"
                          disabled={busy}
                        />
                      </div>
                    </div>
                    <details className="rounded-lg border border-border px-4 py-3">
                      <summary className="cursor-pointer text-sm font-medium">Position avancée (facultatif)</summary>
                      <div className="mt-4 grid gap-4 sm:grid-cols-2">
                        <div>
                          <Label htmlFor="opt-sign-x">Position horizontale : {Math.round(options.signX * 100)} %</Label>
                          <input
                            id="opt-sign-x"
                            type="range"
                            min={0}
                            max={1}
                            step={0.01}
                            value={options.signX}
                            onChange={(e) => setOptions((o) => ({ ...o, signX: Number(e.target.value) }))}
                            className="mt-3 h-2 w-full accent-[#57d2ee]"
                            disabled={busy}
                          />
                          <p className="mt-1 text-xs text-muted-foreground">0 % = bord gauche, 100 % = bord droit.</p>
                        </div>
                        <div>
                          <Label htmlFor="opt-sign-y">Position verticale : {Math.round(options.signY * 100)} %</Label>
                          <input
                            id="opt-sign-y"
                            type="range"
                            min={0}
                            max={1}
                            step={0.01}
                            value={options.signY}
                            onChange={(e) => setOptions((o) => ({ ...o, signY: Number(e.target.value) }))}
                            className="mt-3 h-2 w-full accent-[#57d2ee]"
                            disabled={busy}
                          />
                          <p className="mt-1 text-xs text-muted-foreground">0 % = bas de page, 100 % = haut de page.</p>
                        </div>
                      </div>
                    </details>
                  </div>
                ) : null}

{/* Mise en page / couverture */}
                <details className="rounded-lg border border-border px-4 py-3" open={options.layout !== "none" || options.format !== "original" || Boolean(options.title)}>
                  <summary className="cursor-pointer text-sm font-medium">Mise en page, format & couverture (facultatif)</summary>
                  <div className="mt-4 grid gap-4 sm:grid-cols-2">
                    <div>
                      <Label htmlFor="opt-layout">Modèle de couverture</Label>
                      <Select
                        id="opt-layout"
                        value={options.layout}
                        onChange={(e) => setOptions((o) => ({ ...o, layout: e.target.value as OptionsState["layout"] }))}
                        disabled={busy}
                      >
                        <option value="none">Aucune</option>
                        <option value="classique">Classique</option>
                        <option value="editorial">Éditorial</option>
                        <option value="minimal">Minimal</option>
                        <option value="corporate">Corporate</option>
                      </Select>
                    </div>
                    <div>
                      <Label htmlFor="opt-format">Format des pages</Label>
                      <Select
                        id="opt-format"
                        value={options.format}
                        onChange={(e) => setOptions((o) => ({ ...o, format: e.target.value as OptionsState["format"] }))}
                        disabled={busy}
                      >
                        <option value="original">Format d'origine</option>
                        <option value="A4">A4</option>
                        <option value="A5">A5</option>
                        <option value="A3">A3</option>
                      </Select>
                    </div>
                    <div>
                      <Label htmlFor="opt-language">Langue de la couverture</Label>
                      <Select
                        id="opt-language"
                        value={options.language}
                        onChange={(e) => setOptions((o) => ({ ...o, language: e.target.value as OptionsState["language"] }))}
                        disabled={busy}
                      >
                        <option value="fr">Français</option>
                        <option value="en">English</option>
                        <option value="es">Español</option>
                      </Select>
                    </div>
                    <div>
                      <Label htmlFor="opt-title">Titre (facultatif)</Label>
                      <Input
                        id="opt-title"
                        value={options.title}
                        onChange={(e) => setOptions((o) => ({ ...o, title: e.target.value }))}
                        placeholder="Titre affiché sur la couverture"
                        maxLength={200}
                        disabled={busy}
                      />
                    </div>
                  </div>
                  <p className="mt-3 text-xs text-muted-foreground">
                    Un modèle de couverture ajoute une page de garde « Généré avec PDFly FLOW » avant le document. Choisir un format A4, A5 ou A3 adapte la taille des pages.
                  </p>
                </details>
              </CardContent>
            </Card>

            {/* 3. Lancer */}
            <Card>
              <CardHeader>
                <CardTitle>3. Lancer le traitement</CardTitle>
                <CardDescription>
                  {progress.active
                    ? progress.step
                    : "Vos fichiers sont traités localement dans votre navigateur, puis le résultat est prêt à télécharger."}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {progress.active ? (
                  <div>
                    <div className="mb-2 flex items-center justify-between text-xs text-muted-foreground">
                      <span>{progress.step}</span>
                      <span>{progress.total > 0 ? `${progress.done}/${progress.total}` : ""}</span>
                    </div>
                    <Progress value={progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 15} />
                  </div>
                ) : null}

                {planExpired ? (
                  <Alert variant="warning" title="Abonnement expiré">
                    Votre abonnement {plan.name} a expiré. Vous êtes repassé sur les limites Free.{" "}
                    <Link to="/pricing" className="link-inline">Renouveler votre offre</Link>.
                  </Alert>
                ) : quotaExhausted ? (
                  <Alert variant="warning" title="Quota de traitements atteint">
                    Vous avez utilisé tous vos traitements {quotaWindowLabel} ({entitlements?.limits.monthlyOperations.toLocaleString("fr-FR")}).
                    {" "}<Link to="/pricing" className="link-inline">Passer à un plan supérieur</Link> pour continuer.
                  </Alert>
                ) : null}
                {submitError ? <Alert variant="danger" title="Impossible de lancer le traitement">{submitError}</Alert> : null}

                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-xs text-muted-foreground">
                    {entitlements
                      ? `${entitlements.usage.operationsRemaining} traitement${entitlements.usage.operationsRemaining > 1 ? "s" : ""} restant${entitlements.usage.operationsRemaining > 1 ? "s" : ""} ${quotaWindowLabel} · ${plan.name}`
                      : "Traitement local dans votre navigateur"}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="ghost" onClick={resetAll} disabled={busy}>
                      <RotateCcw /> Réinitialiser
                    </Button>
                    <Button onClick={() => void handleRun()} disabled={busy || files.length === 0}>
                      {busy ? <Loader2 className="animate-spin" /> : <Play />}
                      {busy ? "Traitement…" : `Lancer « ${tool.name} »`}
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Résultat */}
            {doc ? (
              <Card className={cn(doc.status === "completed" && "border-success/40", doc.status === "failed" && "border-destructive/40")}>
                <CardHeader className="flex flex-row items-start justify-between gap-3">
                  <div>
                    <CardTitle className="flex items-center gap-2">
                      {doc.status === "completed" ? <CheckCircle2 className="size-5 text-success" /> : doc.status === "failed" ? <AlertTriangle className="size-5 text-destructive" /> : <Loader2 className="size-5 animate-spin text-warning" />}
                      {doc.status === "completed" ? "Votre document est prêt" : doc.status === "failed" ? "Le traitement a échoué" : "Traitement en cours…"}
                    </CardTitle>
                    <CardDescription>{doc.operation} · « {doc.originalName} »</CardDescription>
                  </div>
                  <StatusBadge status={doc.status} />
                </CardHeader>
                <CardContent className="space-y-4">
                  {doc.status === "completed" ? (
                    <>
                      <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                        <div className="rounded-lg border border-border p-3">
                          <dt className="text-xs text-muted-foreground">Pages</dt>
                          <dd className="mt-1 font-semibold">{doc.resultPages ?? "—"}</dd>
                        </div>
                        <div className="rounded-lg border border-border p-3">
                          <dt className="text-xs text-muted-foreground">Taille du résultat</dt>
                          <dd className="mt-1 font-semibold">{doc.resultSize ? formatBytes(doc.resultSize) : "—"}</dd>
                        </div>
                        <div className="rounded-lg border border-border p-3">
                          <dt className="text-xs text-muted-foreground">Taille source</dt>
                          <dd className="mt-1 font-semibold">{formatBytes(doc.fileSize)}</dd>
                        </div>
                        <div className="rounded-lg border border-border p-3">
                          <dt className="text-xs text-muted-foreground">Terminé le</dt>
                          <dd className="mt-1 font-semibold">{formatDate(doc.completedAt)}</dd>
                        </div>
                      </dl>
                      {doc.note ? <Alert variant="info">{doc.note}</Alert> : null}
                      <div className="flex flex-wrap items-center gap-3">
                        {doc.downloadUrl ? (
                          <Button asChild>
                            <a href={doc.downloadUrl} target="_blank" rel="noopener noreferrer" download>
                              <Download /> {downloadLabel}
                            </a>
                          </Button>
                        ) : (
                          <Button onClick={() => void handleDownload()} disabled={downloading}>
                            {downloading ? <Loader2 className="animate-spin" /> : <Download />} {downloadLabel}
                          </Button>
                        )}
                        <Button variant="secondary" asChild>
                          <Link to="/documents">Voir mes documents</Link>
                        </Button>
                        <Button variant="ghost" onClick={resetAll}>
                          <RotateCcw /> Nouveau traitement
                        </Button>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {isLocalResult
                          ? "Le résultat est généré localement dans votre navigateur et n'est pas conservé sur nos serveurs : téléchargez-le avant de quitter la page."
                          : "Le lien de téléchargement est signé et expire automatiquement. Retrouvez ce document dans votre historique."}
                      </p>
                    </>
                  ) : doc.status === "failed" ? (
                    <>
                      <Alert variant="danger" title="Détail de l'erreur">{doc.errorMessage ?? "Le traitement n'a pas pu aboutir."}</Alert>
                      <div className="flex flex-wrap gap-2">
                        <Button variant="secondary" onClick={resetAll}><RotateCcw /> Réessayer</Button>
                        <Button variant="ghost" onClick={() => void handleDeleteDoc()}>Supprimer l'entrée</Button>
                      </div>
                    </>
                  ) : (
                    <>
                      {pollTimedOut ? (
                        <Alert variant="warning" title="Le traitement prend plus de temps que prévu">
                          Le document est en cours de traitement. Restez sur cette page quelques instants.
                          <div className="mt-3">
                            <Button size="sm" variant="secondary" onClick={() => { pollCount.current = 0; setPollTimedOut(false); }}>Actualiser le statut</Button>
                          </div>
                        </Alert>
                      ) : (
                        <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Le document est en file de traitement. Cette page se met à jour automatiquement.</p>
                      )}
                      <Button variant="ghost" size="sm" onClick={() => void handleDeleteDoc()}>Annuler et supprimer l'entrée</Button>
                    </>
                  )}
                </CardContent>
              </Card>
            ) : null}

            {historyQuery.data && historyQuery.data.items.length > 0 ? (
              <Card>
                <CardHeader>
                  <CardTitle>Récemment avec cet outil</CardTitle>
                  <CardDescription>Vos 5 derniers traitements pour « {tool.name} ».</CardDescription>
                </CardHeader>
                <CardContent className="p-0">
                  <ul className="divide-y divide-border">
                    {historyQuery.data.items.map((item) => (
                      <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 sm:px-6">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">{item.originalName}</p>
                          <p className="text-xs text-muted-foreground">{formatDateTime(item.createdAt)}{item.resultSize ? ` · ${formatBytes(item.resultSize)}` : ""}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <StatusBadge status={item.status} />
                          <Button variant="ghost" size="sm" asChild><Link to="/documents">Ouvrir</Link></Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            ) : null}
          </div>

          {/* Colonne latérale */}
          <aside className="space-y-5">
            <Card>
              <CardHeader>
                <CardTitle>Votre quota</CardTitle>
                <CardDescription>Plan {plan.name}{entitlements?.expiresAt ? ` · expire le ${formatDate(entitlements.expiresAt)}` : ""}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {entitlements ? (
                  <>
                    <div>
                      <div className="mb-1.5 flex items-center justify-between text-xs">
                        <span className="text-muted-foreground">Traitements ({quotaWindowLabel})</span>
                        <span className="font-semibold">{entitlements.usage.operationsThisMonth} / {entitlements.limits.monthlyOperations.toLocaleString("fr-FR")}</span>
                      </div>
                      <Progress value={(entitlements.usage.operationsThisMonth / Math.max(1, entitlements.limits.monthlyOperations)) * 100} />
                      <p className="mt-1.5 text-xs text-muted-foreground">{entitlements.usage.operationsRemaining.toLocaleString("fr-FR")} restant(s){planExpired ? " · abonnement expiré" : ""}</p>
                    </div>
                    <div>
                      <div className="mb-1.5 flex items-center justify-between text-xs">
                        <span className="text-muted-foreground">Crédits PDFly AI</span>
                        <span className="font-semibold">{entitlements.usage.aiCreditsUsedThisMonth} / {entitlements.limits.aiCredits.toLocaleString("fr-FR")}</span>
                      </div>
                      <Progress value={(entitlements.usage.aiCreditsUsedThisMonth / Math.max(1, entitlements.limits.aiCredits)) * 100} />
                    </div>
                    <dl className="space-y-1.5 border-t border-border pt-4 text-xs text-muted-foreground">
                      <div className="flex justify-between gap-2"><dt>Fichier max</dt><dd className="font-semibold text-foreground">{plan.limits.maxFileSizeMB} Mo</dd></div>
                      <div className="flex justify-between gap-2"><dt>Pages max / fichier</dt><dd className="font-semibold text-foreground">{plan.limits.maxPagesPerFile.toLocaleString("fr-FR")}</dd></div>
                    </dl>
                    {plan.id !== "pro" ? (
                      <Button variant="secondary" className="w-full" asChild>
                        <Link to="/pricing">Augmenter mes limites <ArrowRight /></Link>
                      </Button>
                    ) : null}
                  </>
                ) : (
                  <div className="mt-3 space-y-3">
                <div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">Traitements (ce mois)</span>
                    <span className="font-semibold">— / 20</span>
                  </div>
                  <p className="mt-1.5 text-xs text-muted-foreground">Connectez-vous pour suivre votre quota.</p>
                </div>
              </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between gap-2">
                <div>
                  <CardTitle>Mes modèles</CardTitle>
                  <CardDescription>Réutilisez vos réglages.</CardDescription>
                </div>
                <Dialog open={saveOpen} onOpenChange={setSaveOpen}>
                  <DialogTrigger asChild>
                    <Button variant="secondary" size="sm" disabled={busy}>
                      <BookmarkPlus /> Enregistrer
                    </Button>
                  </DialogTrigger>
                  <DialogContent title="Enregistrer un modèle" description="Le modèle mémorise la mise en page, le format, la langue et les options de pages de cet outil.">
                    <form
                      className="space-y-4"
                      onSubmit={(e) => {
                        e.preventDefault();
                        const name = templateName.trim();
                        if (name.length < 1) {
                          toast.error("Donnez un nom à votre modèle.");
                          return;
                        }
                        createTemplate.mutate(name);
                      }}
                    >
                      <div>
                        <Label htmlFor="template-name">Nom du modèle</Label>
                        <Input
                          id="template-name"
                          value={templateName}
                          onChange={(e) => setTemplateName(e.target.value)}
                          placeholder="ex. Rapport mensuel A4"
                          maxLength={80}
                          autoFocus
                        />
                      </div>
                      <div className="flex justify-end gap-2">
                        <Button variant="secondary" type="button" onClick={() => setSaveOpen(false)}>Annuler</Button>
                        <Button type="submit" disabled={createTemplate.isPending}>
                          {createTemplate.isPending ? <Loader2 className="animate-spin" /> : <Save />} Enregistrer
                        </Button>
                      </div>
                    </form>
                  </DialogContent>
                </Dialog>
              </CardHeader>
              <CardContent>
                {templatesQuery.isLoading ? (
                  <p className="text-sm text-muted-foreground">Chargement…</p>
                ) : (templatesQuery.data ?? []).length === 0 ? (
                  <div className="rounded-lg border border-dashed border-border p-4 text-center">
                    <p className="text-sm font-medium">Aucun modèle pour cet outil</p>
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">Configurez vos options puis cliquez sur « Enregistrer » pour les retrouver ici.</p>
                  </div>
                ) : (
                  <ul className="space-y-2">
                    {(templatesQuery.data ?? []).map((template) => (
                      <li key={template.id} className="flex items-center justify-between gap-2 rounded-lg border border-border px-3 py-2.5">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">{template.name}</p>
                          <p className="truncate text-[11px] text-muted-foreground">
                            {[template.settings.layout && template.settings.layout !== "none" ? template.settings.layout : null, template.settings.format && template.settings.format !== "original" ? template.settings.format : null, template.settings.language, template.settings.ranges ? `pages ${template.settings.ranges}` : null].filter(Boolean).join(" · ") || "Réglages par défaut"}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <Button variant="ghost" size="sm" onClick={() => applyTemplate(template)} disabled={busy}>Appliquer</Button>
                          <button
                            type="button"
                            className="flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-destructive"
                            onClick={() => removeTemplate.mutate(template.id)}
                            aria-label={`Supprimer le modèle ${template.name}`}
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
                <p className="mt-3 text-xs text-muted-foreground">
                  Gérez tous vos modèles dans <Link to="/templates" className="link-inline">Mes modèles</Link>.
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Comment ça marche</CardTitle>
              </CardHeader>
              <CardContent>
                <ol className="space-y-3 text-sm text-muted-foreground">
                  <li className="flex gap-2.5"><span className="flex size-5 shrink-0 items-center justify-center rounded-full border border-border text-[11px] font-bold text-foreground">1</span> Vos fichiers sont sélectionnés localement dans votre navigateur.</li>
                  <li className="flex gap-2.5"><span className="flex size-5 shrink-0 items-center justify-center rounded-full border border-border text-[11px] font-bold text-foreground">2</span> Le moteur PDF traite le document localement, sur votre appareil.</li>
                  <li className="flex gap-2.5"><span className="flex size-5 shrink-0 items-center justify-center rounded-full border border-border text-[11px] font-bold text-foreground">3</span> Le résultat est généré instantanément et prêt à être téléchargé.</li>
                </ol>
                <p className="mt-4 flex items-start gap-2 border-t border-border pt-4 text-xs text-muted-foreground">
                  <Sparkles className="mt-0.5 size-3.5 shrink-0 text-link" />
                  Besoin de comprendre le document ? Essayez <Link to="/ai" className="link-inline">PDFly AI</Link> après le traitement.
                </p>
              </CardContent>
            </Card>
          </aside>
        </div>
      )}
    </div>
  );
}
