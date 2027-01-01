import { useMemo } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowRight, Clock, Search, SlidersHorizontal, X } from "lucide-react";
import { PLANS, TOOLS, TOOL_CATEGORIES, hasPlan, type PlanId, type ToolCategory } from "@pdfly/shared";
import { useAuth } from "@/lib/auth";
import { ToolIcon } from "@/lib/toolIcons";
import { cn } from "@/lib/utils";
import { Badge, Button, EmptyState, Input, PageHeader, Select } from "@/components/ui";

const PLAN_FILTERS: Array<{ value: "all" | PlanId; label: string }> = [
  { value: "all", label: "Tous les plans" },
  { value: "free", label: "Free" },
  { value: "starter", label: "Starter" },
  { value: "pro", label: "Pro" },
];

export default function ToolsPage() {
  const [params, setParams] = useSearchParams();
  const { entitlements } = useAuth();
  const q = params.get("q") ?? "";
  const category = (params.get("category") ?? "all") as "all" | ToolCategory;
  const plan = (params.get("plan") ?? "all") as "all" | PlanId;
  const userPlan = entitlements?.plan ?? null;

  const update = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (!value || value === "all") next.delete(key);
    else next.set(key, value);
    setParams(next, { replace: true });
  };

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return TOOLS.filter((tool) => {
      if (category !== "all" && tool.category !== category) return false;
      if (plan !== "all" && tool.plan !== plan) return false;
      if (!needle) return true;
      return [tool.name, tool.description, tool.category, tool.id].join(" ").toLowerCase().includes(needle);
    });
  }, [q, category, plan]);

  const hasFilters = Boolean(q || category !== "all" || plan !== "all");

  return (
    <div className="page-container py-10 sm:py-14">
      <PageHeader
        eyebrow="Boîte à outils"
        title="Tous les outils PDF"
        description="Choisissez un outil, téléversez votre fichier et récupérez le résultat en quelques secondes. Les limites applicables sont celles de votre plan, contrôlées côté serveur."
        actions={
          !userPlan ? (
            <Button variant="secondary" asChild>
              <Link to="/pricing">Voir les plans</Link>
            </Button>
          ) : undefined
        }
      />

      <div className="mt-8 rounded-lg border border-border bg-secondary/40 p-4 sm:p-5">
        <div className="grid gap-3 md:grid-cols-[1.6fr_1fr_1fr_auto]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input
              value={q}
              onChange={(e) => update("q", e.target.value)}
              placeholder="Rechercher un outil (fusionner, filigrane…)"
              className="pl-10"
              aria-label="Rechercher un outil"
            />
          </div>
          <Select value={category} onChange={(e) => update("category", e.target.value)} aria-label="Filtrer par catégorie">
            <option value="all">Toutes les catégories</option>
            {TOOL_CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </Select>
          <Select value={plan} onChange={(e) => update("plan", e.target.value)} aria-label="Filtrer par plan">
            {PLAN_FILTERS.map((p) => (
              <option key={p.value} value={p.value}>{p.label}</option>
            ))}
          </Select>
          {hasFilters ? (
            <Button variant="ghost" onClick={() => setParams(new URLSearchParams(), { replace: true })}>
              <X /> Réinitialiser
            </Button>
          ) : (
            <span className="hidden items-center gap-2 text-xs text-muted-foreground md:flex">
              <SlidersHorizontal className="size-4" /> {filtered.length} outil{filtered.length > 1 ? "s" : ""}
            </span>
          )}
        </div>
        {hasFilters ? (
          <p className="mt-3 text-xs text-muted-foreground">
            {filtered.length} outil{filtered.length > 1 ? "s" : ""} correspond{filtered.length > 1 ? "ent" : ""} à votre recherche.
          </p>
        ) : null}
      </div>

      {filtered.length === 0 ? (
        <div className="mt-8">
          <EmptyState
            icon={<Search className="size-5" />}
            title="Aucun outil trouvé"
            description="Essayez un autre mot-clé ou retirez les filtres."
            action={
              <Button variant="secondary" onClick={() => setParams(new URLSearchParams(), { replace: true })}>
                Réinitialiser les filtres
              </Button>
            }
          />
        </div>
      ) : (
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((tool) => {
            const locked = userPlan !== null && !hasPlan(userPlan, tool.plan);
            return (
              <Link
                key={tool.id}
                to={`/tools/${tool.id}`}
                className={cn(
                  "group flex flex-col rounded-lg border bg-white p-5 transition-colors hover:border-foreground/30 hover:bg-secondary/30",
                  "border-border",
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="flex size-11 items-center justify-center rounded-lg border border-border bg-secondary text-foreground">
                    <ToolIcon toolId={tool.id} className="size-5" />
                  </span>
                  <div className="flex flex-wrap justify-end gap-1.5">
                    <Badge tone={tool.plan === "free" ? "outline" : tool.plan === "starter" ? "primary" : "warning"}>
                      {tool.plan === "free" ? "Free" : PLANS[tool.plan].name}
                    </Badge>
                    {!tool.implemented ? (
                      <Badge tone="neutral"><Clock className="size-3" /> Bientôt</Badge>
                    ) : locked ? (
                      <Badge tone="neutral">Verrouillé</Badge>
                    ) : null}
                  </div>
                </div>
                <h2 className="mt-4 text-lg font-bold tracking-[-0.02em]">{tool.name}</h2>
                <p className="mt-1.5 flex-1 text-sm leading-relaxed text-muted-foreground">{tool.description}</p>
                <div className="mt-4 flex items-center justify-between border-t border-border pt-4">
                  <span className="text-xs font-medium text-muted-foreground">{tool.category}</span>
                  <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-link">
                    {tool.implemented ? "Ouvrir" : "En savoir plus"}
                    <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden />
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      )}

      <div className="mt-10 rounded-lg border border-border p-5 sm:flex sm:items-center sm:justify-between sm:gap-6">
        <div>
          <p className="text-sm font-semibold">Un outil arrive bientôt</p>
          <p className="mt-1 text-sm text-muted-foreground">
            « Protéger PDF » (Pro) est visible dans le catalogue mais désactivé tant que la protection par mot de passe n'est pas livrée. Aucun résultat factice n'est généré. « PDF → Image » (Starter) est désormais disponible.
          </p>
        </div>
        <Button variant="secondary" className="mt-4 shrink-0 sm:mt-0" asChild>
          <Link to="/pricing">Passer à Starter ou Pro</Link>
        </Button>
      </div>
    </div>
  );
}
