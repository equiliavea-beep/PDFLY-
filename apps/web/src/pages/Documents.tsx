import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  FileText,
  FolderOpen,
  Loader2,
  RefreshCw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { TOOLS, formatBytes, getTool } from "@pdfly/shared";
import { ApiError, api, deleteDocument, type DocumentsListResponse, type SerializedDocument } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatDateTime } from "@/lib/utils";
import {
  Alert,
  Badge,
  Button,
  Card,
  Dialog,
  DialogContent,
  EmptyState,
  Input,
  PageHeader,
  Select,
  Skeleton,
  StatusBadge,
} from "@/components/ui";
import { ToolIcon } from "@/lib/toolIcons";

const PAGE_SIZE = 10;

async function triggerDownload(id: string): Promise<void> {
  const result = await api.get<{ url: string; filename: string }>(`/documents/${id}/download`);
  const link = document.createElement("a");
  link.href = result.url;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  document.body.appendChild(link);
  link.click();
  link.remove();
}

function DocumentDetailDialog({
  documentId,
  open,
  onOpenChange,
  onDelete,
}: {
  documentId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDelete: (doc: SerializedDocument) => void;
}) {
  const [downloading, setDownloading] = useState(false);
  const query = useQuery({
    queryKey: ["document", documentId],
    queryFn: () => api.get<SerializedDocument>(`/documents/${documentId}`),
    enabled: open && Boolean(documentId),
    refetchInterval: (q) => {
      const status = q.state.data?.status;
      return status === "pending" || status === "processing" ? 2500 : false;
    },
  });
  const doc = query.data;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Détails du document" description={doc ? `« ${doc.originalName} »` : "Chargement…"} wide>
        {query.isLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-28 w-full" />
          </div>
        ) : query.isError || !doc ? (
          <Alert variant="danger">Impossible de charger ce document.</Alert>
        ) : (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={doc.status} />
              <Badge tone="outline">{doc.operation}</Badge>
              {doc.resultPages ? <Badge tone="outline">{doc.resultPages} page(s)</Badge> : null}
            </div>

            {doc.status === "failed" ? (
              <Alert variant="danger" title="Motif de l'échec">{doc.errorMessage ?? "Le traitement a échoué."}</Alert>
            ) : null}
            {doc.note ? <Alert variant="info">{doc.note}</Alert> : null}
            {doc.status === "pending" || doc.status === "processing" ? (
              <Alert variant="info">Le traitement est en cours côté serveur. Cette fenêtre se met à jour automatiquement.</Alert>
            ) : null}

            <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
              <div className="rounded-lg border border-border p-3"><dt className="text-xs text-muted-foreground">Outil</dt><dd className="mt-1 font-semibold">{getTool(doc.toolId)?.name ?? doc.toolId}</dd></div>
              <div className="rounded-lg border border-border p-3"><dt className="text-xs text-muted-foreground">Taille source</dt><dd className="mt-1 font-semibold">{formatBytes(doc.fileSize)}</dd></div>
              <div className="rounded-lg border border-border p-3"><dt className="text-xs text-muted-foreground">Taille résultat</dt><dd className="mt-1 font-semibold">{doc.resultSize ? formatBytes(doc.resultSize) : "—"}</dd></div>
              <div className="rounded-lg border border-border p-3"><dt className="text-xs text-muted-foreground">Créé le</dt><dd className="mt-1 font-semibold">{formatDateTime(doc.createdAt)}</dd></div>
              <div className="rounded-lg border border-border p-3"><dt className="text-xs text-muted-foreground">Terminé le</dt><dd className="mt-1 font-semibold">{formatDateTime(doc.completedAt)}</dd></div>
              <div className="rounded-lg border border-border p-3"><dt className="text-xs text-muted-foreground">Pages résultat</dt><dd className="mt-1 font-semibold">{doc.resultPages ?? "—"}</dd></div>
              {doc.layoutTemplate ? <div className="rounded-lg border border-border p-3"><dt className="text-xs text-muted-foreground">Couverture</dt><dd className="mt-1 font-semibold capitalize">{doc.layoutTemplate}</dd></div> : null}
              {doc.pageFormat ? <div className="rounded-lg border border-border p-3"><dt className="text-xs text-muted-foreground">Format</dt><dd className="mt-1 font-semibold">{doc.pageFormat}</dd></div> : null}
              {doc.docLanguage ? <div className="rounded-lg border border-border p-3"><dt className="text-xs text-muted-foreground">Langue</dt><dd className="mt-1 font-semibold uppercase">{doc.docLanguage}</dd></div> : null}
            </dl>

            {doc.options && typeof doc.options === "object" ? (
              <div>
                <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Options envoyées</p>
                <pre className="max-h-36 overflow-auto rounded-lg border border-border bg-secondary/50 p-3 text-xs leading-relaxed">{JSON.stringify(doc.options, null, 2)}</pre>
              </div>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
              <Button variant="ghost" size="sm" onClick={() => { void query.refetch(); }}>
                <RefreshCw className={query.isFetching ? "animate-spin" : undefined} /> Actualiser
              </Button>
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" size="sm" onClick={() => { onOpenChange(false); onDelete(doc); }}>
                  <Trash2 /> Supprimer
                </Button>
                <Button size="sm" disabled={doc.status !== "completed" || downloading} onClick={async () => {
                  setDownloading(true);
                  try {
                    await triggerDownload(doc.id);
                  } catch (error) {
                    toast.error(error instanceof ApiError ? error.message : "Téléchargement impossible.");
                  } finally {
                    setDownloading(false);
                  }
                }}>
                  {downloading ? <Loader2 className="animate-spin" /> : <Download />} Télécharger
                </Button>
              </div>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

export default function DocumentsPage() {
  const queryClient = useQueryClient();
  const { reload } = useAuth();
  const [searchInput, setSearchInput] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [toolId, setToolId] = useState("all");
  const [offset, setOffset] = useState(0);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<SerializedDocument | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  // Recherche différée pour éviter une requête à chaque frappe.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setQuery(searchInput.trim());
      setOffset(0);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const params = new URLSearchParams({ limit: String(PAGE_SIZE), offset: String(offset) });
  if (query) params.set("q", query);
  if (status !== "all") params.set("status", status);
  if (toolId !== "all") params.set("toolId", toolId);

  const documentsQuery = useQuery({
    queryKey: ["documents", "list", query, status, toolId, offset],
    queryFn: () => api.get<DocumentsListResponse>(`/documents?${params.toString()}`),
    placeholderData: (previous) => previous,
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteDocument(id),
    onSuccess: () => {
      toast.success("Document et fichiers supprimés.");
      setDeleteTarget(null);
      void queryClient.invalidateQueries({ queryKey: ["documents"] });
      void reload();
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Suppression impossible."),
  });

  const data = documentsQuery.data;
  const total = data?.total ?? 0;
  const from = total === 0 ? 0 : offset + 1;
  const to = Math.min(offset + PAGE_SIZE, total);
  const hasFilters = Boolean(searchInput || status !== "all" || toolId !== "all");

  const resetFilters = () => {
    setSearchInput("");
    setQuery("");
    setStatus("all");
    setToolId("all");
    setOffset(0);
  };

  const handleDownload = async (id: string) => {
    setDownloadingId(id);
    try {
      await triggerDownload(id);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Téléchargement impossible.");
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <div className="page-container py-8 sm:py-10">
      <PageHeader
        eyebrow="Historique"
        title="Mes documents"
        description="Retrouvez tous vos traitements, téléchargez vos résultats via des liens signés ou supprimez définitivement un document et ses fichiers sources."
        actions={
          <Button asChild>
            <Link to="/tools"><FolderOpen /> Nouveau traitement</Link>
          </Button>
        }
      />

      <Card className="mt-7">
        <div className="grid gap-3 border-b border-border p-4 sm:p-5 md:grid-cols-[1.5fr_1fr_1fr_auto]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Rechercher par nom de fichier…"
              className="pl-10"
              aria-label="Rechercher un document"
            />
          </div>
          <Select value={status} onChange={(e) => { setStatus(e.target.value); setOffset(0); }} aria-label="Filtrer par statut">
            <option value="all">Tous les statuts</option>
            <option value="completed">Terminé</option>
            <option value="processing">En cours</option>
            <option value="pending">En attente</option>
            <option value="failed">Échoué</option>
          </Select>
          <Select value={toolId} onChange={(e) => { setToolId(e.target.value); setOffset(0); }} aria-label="Filtrer par outil">
            <option value="all">Tous les outils</option>
            {TOOLS.map((tool) => (
              <option key={tool.id} value={tool.id}>{tool.name}</option>
            ))}
          </Select>
          {hasFilters ? (
            <Button variant="ghost" onClick={resetFilters}><X /> Effacer</Button>
          ) : <span className="hidden md:block" />}
        </div>

        {documentsQuery.isLoading ? (
          <div className="space-y-3 p-5">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-16 w-full" />
            ))}
          </div>
        ) : documentsQuery.isError ? (
          <div className="p-5">
            <Alert variant="danger" title="Chargement impossible">Impossible de récupérer vos documents pour le moment.</Alert>
          </div>
        ) : (data?.items.length ?? 0) === 0 ? (
          <div className="p-5 sm:p-8">
            <EmptyState
              icon={<FileText className="size-5" />}
              title={hasFilters ? "Aucun document ne correspond aux filtres" : "Vous n'avez encore traité aucun document"}
              description={hasFilters ? "Modifiez votre recherche ou effacez les filtres pour voir tous vos documents." : "Choisissez un outil, téléversez un fichier et retrouvez le résultat ici."}
              action={hasFilters ? <Button variant="secondary" onClick={resetFilters}>Effacer les filtres</Button> : <Button asChild><Link to="/tools">Choisir un outil</Link></Button>}
            />
          </div>
        ) : (
          <>
            {/* Tableau desktop */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border bg-secondary/40 text-xs uppercase tracking-wider text-muted-foreground">
                  <tr>
                    <th className="px-5 py-3 font-semibold">Document</th>
                    <th className="px-4 py-3 font-semibold">Outil</th>
                    <th className="px-4 py-3 font-semibold">Statut</th>
                    <th className="px-4 py-3 font-semibold">Taille</th>
                    <th className="px-4 py-3 font-semibold">Date</th>
                    <th className="px-5 py-3 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {(data?.items ?? []).map((doc) => (
                    <tr key={doc.id} className="align-middle hover:bg-secondary/20">
                      <td className="max-w-[280px] px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <span className="flex size-9 shrink-0 items-center justify-center rounded-md border border-border bg-secondary">
                            <ToolIcon toolId={doc.toolId} className="size-4" />
                          </span>
                          <div className="min-w-0">
                            <p className="truncate font-semibold">{doc.originalName}</p>
                            <p className="truncate text-xs text-muted-foreground">{doc.resultPages ? `${doc.resultPages} page(s)` : doc.operation}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-muted-foreground">{getTool(doc.toolId)?.name ?? doc.operation}</td>
                      <td className="px-4 py-3.5"><StatusBadge status={doc.status} /></td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-muted-foreground">
                        {formatBytes(doc.fileSize)}
                        {doc.resultSize ? <span className="block text-xs">→ {formatBytes(doc.resultSize)}</span> : null}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-muted-foreground">{formatDateTime(doc.createdAt)}</td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => { setDetailId(doc.id); setDetailOpen(true); }}
                            aria-label={`Détails de ${doc.originalName}`}
                          >
                            <Eye /> Détails
                          </Button>
                          {doc.status === "completed" ? (
                            <Button variant="secondary" size="sm" onClick={() => void handleDownload(doc.id)} disabled={downloadingId === doc.id}>
                              {downloadingId === doc.id ? <Loader2 className="animate-spin" /> : <Download />} Télécharger
                            </Button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Cartes mobile */}
            <ul className="divide-y divide-border md:hidden">
              {(data?.items ?? []).map((doc) => (
                <li key={doc.id} className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-md border border-border bg-secondary">
                        <ToolIcon toolId={doc.toolId} className="size-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">{doc.originalName}</p>
                        <p className="text-xs text-muted-foreground">{getTool(doc.toolId)?.name ?? doc.operation} · {formatDateTime(doc.createdAt)}</p>
                      </div>
                    </div>
                    <StatusBadge status={doc.status} />
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button variant="secondary" size="sm" onClick={() => { setDetailId(doc.id); setDetailOpen(true); }}><Eye /> Détails</Button>
                    {doc.status === "completed" ? (
                      <Button size="sm" onClick={() => void handleDownload(doc.id)} disabled={downloadingId === doc.id}>
                        {downloadingId === doc.id ? <Loader2 className="animate-spin" /> : <Download />} Télécharger
                      </Button>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>

            <div className="flex flex-col items-center justify-between gap-3 border-t border-border px-5 py-3.5 text-sm text-muted-foreground sm:flex-row">
              <p>{from}–{to} sur {total.toLocaleString("fr-FR")} document{total > 1 ? "s" : ""}</p>
              <div className="flex items-center gap-2">
                <Button variant="secondary" size="sm" onClick={() => setOffset((o) => Math.max(0, o - PAGE_SIZE))} disabled={offset === 0 || documentsQuery.isFetching}>
                  <ChevronLeft /> Précédent
                </Button>
                <Button variant="secondary" size="sm" onClick={() => setOffset((o) => o + PAGE_SIZE)} disabled={offset + PAGE_SIZE >= total || documentsQuery.isFetching}>
                  Suivant <ChevronRight />
                </Button>
              </div>
            </div>
          </>
        )}
      </Card>

      <DocumentDetailDialog
        documentId={detailId}
        open={detailOpen}
        onOpenChange={(open) => {
          setDetailOpen(open);
          if (!open) setDetailId(null);
        }}
        onDelete={(doc) => setDeleteTarget(doc)}
      />

      {/* Confirmation de suppression */}
      <Dialog open={Boolean(deleteTarget)} onOpenChange={(open) => { if (!open) setDeleteTarget(null); }}>
        <DialogContent title="Supprimer ce document ?" description="Cette action est définitive.">
          {deleteTarget ? (
            <div className="space-y-4">
              <p className="text-sm leading-relaxed text-muted-foreground">
                Le document <span className="font-semibold text-foreground">« {deleteTarget.originalName} »</span>, ses fichiers sources et son résultat seront définitivement supprimés de votre stockage privé. Le quota mensuel consommé n'est pas restauré.
              </p>
              <div className="flex justify-end gap-2">
                <Button variant="secondary" onClick={() => setDeleteTarget(null)} disabled={deleteMutation.isPending}>Annuler</Button>
                <Button variant="destructive" onClick={() => deleteMutation.mutate(deleteTarget.id)} disabled={deleteMutation.isPending}>
                  {deleteMutation.isPending ? <Loader2 className="animate-spin" /> : <Trash2 />} Supprimer définitivement
                </Button>
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
