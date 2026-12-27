import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowRight, Bookmark, Loader2, Pencil, Plus, Save, Trash2 } from "lucide-react";
import {
  TOOLS,
  getTool,
  templateSchema,
  type TemplateInput,
  type TemplateSettings,
} from "@pdfly/shared";
import {
  ApiError,
  api,
  saveTemplate,
  updateTemplate,
  type TemplateRecord,
} from "@/lib/api";
import { formatDateTime } from "@/lib/utils";
import { ToolIcon } from "@/lib/toolIcons";
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  Dialog,
  DialogContent,
  EmptyState,
  Field,
  Input,
  Label,
  PageHeader,
  Select,
  Skeleton,
} from "@/components/ui";

interface FormState {
  name: string;
  toolId: string;
  ranges: string;
  angle: "" | "90" | "180" | "270";
  layout: "default" | "none" | "classique" | "editorial" | "minimal" | "corporate";
  format: "default" | "original" | "A4" | "A5" | "A3";
  language: "default" | "fr" | "en" | "es";
}

const EMPTY_FORM: FormState = {
  name: "",
  toolId: "split",
  ranges: "",
  angle: "",
  layout: "default",
  format: "default",
  language: "default",
};

function templateToForm(template: TemplateRecord): FormState {
  const s = template.settings ?? {};
  return {
    name: template.name,
    toolId: template.toolId,
    ranges: s.ranges ?? "",
    angle: s.angle ? (String(s.angle) as FormState["angle"]) : "",
    layout: (s.layout as FormState["layout"]) ?? "default",
    format: (s.format as FormState["format"]) ?? "default",
    language: (s.language as FormState["language"]) ?? "default",
  };
}

function describeSettings(template: TemplateRecord): string[] {
  const s = template.settings ?? {};
  const parts: string[] = [];
  if (s.layout && s.layout !== "none") parts.push(`Couverture ${s.layout}`);
  if (s.format && s.format !== "original") parts.push(`Format ${s.format}`);
  if (s.language) parts.push(`Langue ${s.language.toUpperCase()}`);
  if (s.ranges) parts.push(`Pages ${s.ranges}`);
  if (s.angle) parts.push(`Rotation ${s.angle}°`);
  return parts.length > 0 ? parts : ["Réglages par défaut"];
}

function formToInput(form: FormState): { input?: TemplateInput; errors: string[] } {
  const settings: TemplateSettings = {};
  if (form.ranges.trim()) settings.ranges = form.ranges.trim();
  if (form.angle) settings.angle = Number(form.angle) as 90 | 180 | 270;
  if (form.layout !== "default") settings.layout = form.layout;
  if (form.format !== "default") settings.format = form.format;
  if (form.language !== "default") settings.language = form.language;
  const parsed = templateSchema.safeParse({
    name: form.name.trim(),
    toolId: form.toolId,
    settings,
  });
  if (!parsed.success) {
    return { errors: parsed.error.issues.map((issue) => issue.message) };
  }
  return { input: parsed.data, errors: [] };
}

export default function TemplatesPage() {
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<TemplateRecord | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [formErrors, setFormErrors] = useState<string[]>([]);
  const [deleteTarget, setDeleteTarget] = useState<TemplateRecord | null>(null);

  const templatesQuery = useQuery({
    queryKey: ["templates", "all"],
    queryFn: () => api.get<TemplateRecord[]>("/templates?limit=100"),
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["templates"] });
  };

  const createMutation = useMutation({
    mutationFn: (input: TemplateInput) => saveTemplate(input),
    onSuccess: () => {
      toast.success("Modèle créé.");
      setDialogOpen(false);
      invalidate();
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Création impossible."),
  });

  const editMutation = useMutation({
    mutationFn: ({ id, input }: { id: string; input: TemplateInput }) => updateTemplate(id, input),
    onSuccess: () => {
      toast.success("Modèle mis à jour.");
      setDialogOpen(false);
      invalidate();
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Mise à jour impossible."),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/templates/${id}`),
    onSuccess: () => {
      toast.success("Modèle supprimé.");
      setDeleteTarget(null);
      invalidate();
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Suppression impossible."),
  });

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormErrors([]);
    setDialogOpen(true);
  };

  const openEdit = (template: TemplateRecord) => {
    setEditing(template);
    setForm(templateToForm(template));
    setFormErrors([]);
    setDialogOpen(true);
  };

  const selectedTool = getTool(form.toolId);
  const isSaving = createMutation.isPending || editMutation.isPending;

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const { input, errors } = formToInput(form);
    if (!input) {
      setFormErrors(errors);
      return;
    }
    setFormErrors([]);
    if (editing) editMutation.mutate({ id: editing.id, input });
    else createMutation.mutate(input);
  };

  return (
    <div className="page-container py-8 sm:py-10">
      <PageHeader
        eyebrow="Gain de temps"
        title="Mes modèles"
        description="Enregistrez vos réglages récurrents (pages, couverture, format, langue, rotation) et réappliquez-les en un clic dans chaque outil. Les modèles sont propres à votre compte."
        actions={
          <Button onClick={openCreate}>
            <Plus /> Nouveau modèle
          </Button>
        }
      />

      <div className="mt-7">
        {templatesQuery.isLoading ? (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-44 w-full" />
            ))}
          </div>
        ) : templatesQuery.isError ? (
          <Alert variant="danger" title="Chargement impossible">Impossible de récupérer vos modèles pour le moment.</Alert>
        ) : (templatesQuery.data?.length ?? 0) === 0 ? (
          <EmptyState
            icon={<Bookmark className="size-5" />}
            title="Aucun modèle enregistré"
            description="Créez votre premier modèle ici, ou enregistrez directement vos réglages depuis un outil grâce au bouton « Enregistrer »."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Button onClick={openCreate}><Plus /> Nouveau modèle</Button>
                <Button variant="secondary" asChild><Link to="/tools">Parcourir les outils</Link></Button>
              </div>
            }
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {(templatesQuery.data ?? []).map((template) => {
              const tool = getTool(template.toolId);
              return (
                <Card key={template.id} className="flex flex-col">
                  <CardContent className="flex flex-1 flex-col py-5">
                    <div className="flex items-start justify-between gap-3">
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-border bg-secondary">
                        <ToolIcon toolId={template.toolId} className="size-[18px]" />
                      </span>
                      <Badge tone={tool?.plan === "free" ? "outline" : tool?.plan === "starter" ? "primary" : "warning"}>
                        {tool?.name ?? template.toolId}
                      </Badge>
                    </div>
                    <h2 className="mt-4 truncate text-base font-bold" title={template.name}>{template.name}</h2>
                    <p className="mt-1 text-xs text-muted-foreground">Modifié le {formatDateTime(template.updatedAt)}</p>
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {describeSettings(template).map((part) => (
                        <span key={part} className="rounded-md border border-border bg-secondary/60 px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                          {part}
                        </span>
                      ))}
                    </div>
                    {template.toolId === "sign" ? (
                      <p className="mt-2.5 text-[11px] leading-relaxed text-muted-foreground">
                        Le modèle mémorise la mise en page ; la page de signature et le PNG restent à préciser dans l'outil.
                      </p>
                    ) : null}
                    <div className="mt-auto flex items-center justify-between gap-2 border-t border-border pt-4">
                      <Button size="sm" asChild>
                        <Link to={`/tools/${template.toolId}`}>Utiliser <ArrowRight /></Link>
                      </Button>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEdit(template)}
                          className="flex size-9 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                          aria-label={`Modifier le modèle ${template.name}`}
                        >
                          <Pencil className="size-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(template)}
                          className="flex size-9 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-secondary hover:text-destructive"
                          aria-label={`Supprimer le modèle ${template.name}`}
                        >
                          <Trash2 className="size-4" />
                        </button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      <div className="mt-8 rounded-lg border border-border bg-secondary/40 px-4 py-3.5 text-xs leading-relaxed text-muted-foreground">
        Astuce : dans un outil, configurez vos options puis cliquez sur « Enregistrer » dans la carte « Mes modèles ». Le modèle retient la mise en page, le format, la langue et les options de pages (plages ou angle de rotation).
      </div>

      {/* Création / édition */}
      <Dialog open={dialogOpen} onOpenChange={(open) => { setDialogOpen(open); if (!open) setFormErrors([]); }}>
        <DialogContent
          title={editing ? "Modifier le modèle" : "Nouveau modèle"}
          description="Choisissez l'outil et les réglages à mémoriser. Le modèle apparaîtra dans la carte « Mes modèles » de cet outil."
          wide
        >
          <form onSubmit={submit} className="space-y-4" noValidate>
            {formErrors.length > 0 ? (
              <Alert variant="danger" title="Vérifiez le formulaire">
                <ul className="list-disc space-y-0.5 pl-4">
                  {formErrors.map((message) => (
                    <li key={message}>{message}</li>
                  ))}
                </ul>
              </Alert>
            ) : null}

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Nom du modèle" htmlFor="tpl-name">
                <Input
                  id="tpl-name"
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="ex. Rapport mensuel A4"
                  maxLength={80}
                  autoFocus
                />
              </Field>
              <Field
                label="Outil associé"
                htmlFor="tpl-tool"
                hint={editing ? "L'outil d'un modèle existant ne peut pas être changé." : selectedTool && !selectedTool.implemented ? "Cet outil est encore en développement." : undefined}
              >
                <Select
                  id="tpl-tool"
                  value={form.toolId}
                  onChange={(e) => setForm((f) => ({ ...f, toolId: e.target.value }))}
                  disabled={Boolean(editing)}
                >
                  {TOOLS.map((tool) => (
                    <option key={tool.id} value={tool.id}>
                      {tool.name} · {tool.plan === "free" ? "Free" : tool.plan === "starter" ? "Starter" : "Pro"}{tool.implemented ? "" : " (bientôt)"}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>

            <div className="rounded-lg border border-border p-4">
              <p className="text-sm font-semibold">Réglages mémorisés</p>
              <p className="mt-0.5 text-xs text-muted-foreground">Laissez sur « Par défaut » pour ne pas verrouiller un réglage.</p>
              <div className="mt-4 grid gap-4 sm:grid-cols-3">
                <div>
                  <Label htmlFor="tpl-layout">Couverture</Label>
                  <Select
                    id="tpl-layout"
                    value={form.layout}
                    onChange={(e) => setForm((f) => ({ ...f, layout: e.target.value as FormState["layout"] }))}
                  >
                    <option value="default">Par défaut</option>
                    <option value="none">Aucune</option>
                    <option value="classique">Classique</option>
                    <option value="editorial">Éditorial</option>
                    <option value="minimal">Minimal</option>
                    <option value="corporate">Corporate</option>
                  </Select>
                </div>
                <div>
                  <Label htmlFor="tpl-format">Format</Label>
                  <Select
                    id="tpl-format"
                    value={form.format}
                    onChange={(e) => setForm((f) => ({ ...f, format: e.target.value as FormState["format"] }))}
                  >
                    <option value="default">Par défaut</option>
                    <option value="original">Original</option>
                    <option value="A4">A4</option>
                    <option value="A5">A5</option>
                    <option value="A3">A3</option>
                  </Select>
                </div>
                <div>
                  <Label htmlFor="tpl-language">Langue</Label>
                  <Select
                    id="tpl-language"
                    value={form.language}
                    onChange={(e) => setForm((f) => ({ ...f, language: e.target.value as FormState["language"] }))}
                  >
                    <option value="default">Par défaut</option>
                    <option value="fr">Français</option>
                    <option value="en">English</option>
                    <option value="es">Español</option>
                  </Select>
                </div>
                <div>
                  <Label htmlFor="tpl-ranges">Pages (plages)</Label>
                  <Input
                    id="tpl-ranges"
                    value={form.ranges}
                    onChange={(e) => setForm((f) => ({ ...f, ranges: e.target.value }))}
                    placeholder="ex. 1-3,5"
                    maxLength={500}
                  />
                </div>
                <div>
                  <Label htmlFor="tpl-angle">Angle de rotation</Label>
                  <Select
                    id="tpl-angle"
                    value={form.angle}
                    onChange={(e) => setForm((f) => ({ ...f, angle: e.target.value as FormState["angle"] }))}
                  >
                    <option value="">Par défaut</option>
                    <option value="90">90°</option>
                    <option value="180">180°</option>
                    <option value="270">270°</option>
                  </Select>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <Button type="button" variant="secondary" onClick={() => setDialogOpen(false)} disabled={isSaving}>Annuler</Button>
              <Button type="submit" disabled={isSaving}>
                {isSaving ? <Loader2 className="animate-spin" /> : <Save />}
                {editing ? "Enregistrer les modifications" : "Créer le modèle"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Suppression */}
      <Dialog open={Boolean(deleteTarget)} onOpenChange={(open) => { if (!open) setDeleteTarget(null); }}>
        <DialogContent title="Supprimer ce modèle ?" description="Cette action est définitive.">
          {deleteTarget ? (
            <div className="space-y-4">
              <p className="text-sm leading-relaxed text-muted-foreground">
                Le modèle <span className="font-semibold text-foreground">« {deleteTarget.name} »</span> sera supprimé de votre compte. Vos documents déjà traités ne sont pas affectés.
              </p>
              <div className="flex justify-end gap-2">
                <Button variant="secondary" onClick={() => setDeleteTarget(null)} disabled={deleteMutation.isPending}>Annuler</Button>
                <Button variant="destructive" onClick={() => deleteMutation.mutate(deleteTarget.id)} disabled={deleteMutation.isPending}>
                  {deleteMutation.isPending ? <Loader2 className="animate-spin" /> : <Trash2 />} Supprimer
                </Button>
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
