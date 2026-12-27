import { Link } from "react-router-dom";
import { ArrowLeft, Compass, FileQuestion } from "lucide-react";
import { Button } from "@/components/ui";

export default function NotFoundPage() {
  return (
    <div className="page-container flex min-h-[60vh] max-w-xl flex-col items-center justify-center py-16 text-center">
      <span className="flex size-16 items-center justify-center rounded-lg border border-border bg-secondary">
        <FileQuestion className="size-8 text-muted-foreground" aria-hidden />
      </span>
      <p className="mt-6 text-xs font-bold uppercase tracking-[0.16em] text-muted-foreground">Erreur 404</p>
      <h1 className="mt-2 text-3xl font-extrabold tracking-[-0.03em]">Cette page est introuvable</h1>
      <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
        Le lien est peut-être erroné ou la page a été déplacée. Retournez à l'accueil ou explorez nos outils PDF.
      </p>
      <div className="mt-7 flex flex-wrap justify-center gap-3">
        <Button asChild><Link to="/"><ArrowLeft /> Retour à l'accueil</Link></Button>
        <Button variant="secondary" asChild><Link to="/tools"><Compass /> Voir les outils</Link></Button>
      </div>
    </div>
  );
}
