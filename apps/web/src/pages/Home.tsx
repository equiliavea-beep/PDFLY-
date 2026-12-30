import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Check,
  CreditCard,
  FileCheck2,
  Globe2,
  Lock,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Zap,
} from "lucide-react";
import {
  AI_FEATURE_LIST,
  PLANS,
  PLAN_ORDER,
  TOOLS,
  TOOL_CATEGORIES,
  type PlanId,
} from "@pdfly/shared";
import { AiIcon, ToolIcon } from "@/lib/toolIcons";
import { cn } from "@/lib/utils";
import { Badge, Button } from "@/components/ui";

type Lang = "fr" | "en";

const HOME_COPY: Record<Lang, Record<string, string>> = {
  fr: {
    eyebrow: "Nouveau · PDFly AI intégré à tous vos documents",
    title: "Vos PDF, traités simplement.",
    subtitle:
      "Fusionnez, divisez, compressez, signez et comprenez vos documents en quelques secondes. Un espace unique, sans installation, pensé pour aller droit au but.",
    ctaPrimary: "Commencer gratuitement",
    ctaSecondary: "Découvrir les outils",
    trust1: "Offre Free à 0 FCFA",
    trust2: "Aucune carte requise",
    trust3: "Paiement Mobile Money & carte via SasPay",
    toolsEyebrow: "Boîte à outils",
    toolsTitle: "Tout ce qu'il faut pour vos PDF. Rien de superflu.",
    toolsSubtitle:
      "Des outils réels, exécutés localement dans votre navigateur pour un résultat immédiat. L'historique est disponible quand vous êtes connecté.",
    allTools: "Voir tous les outils",
    aiEyebrow: "PDFly AI",
    aiTitle: "Comprenez un document sans le lire en entier.",
    aiSubtitle:
      "Résumez, extrayez les informations clés, traduisez, comparez deux versions ou discutez avec vos PDF. PDFly AI s'appuie uniquement sur le contenu de vos documents.",
    aiCta: "Essayer PDFly AI",
    pricingEyebrow: "Tarifs simples",
    pricingTitle: "Un prix clair, en FCFA. Sans engagement.",
    pricingSubtitle:
      "Passez à Starter ou Pro quand vous en avez besoin. Chaque abonnement dure 30 jours.",
    pricingAll: "Comparer les offres",
    faqTitle: "Questions fréquentes",
    footerCtaTitle: "Prêt à alléger votre journée ?",
    footerCtaSubtitle:
      "Créez votre compte gratuit et lancez votre premier traitement en moins d'une minute.",
    footerCta: "Créer mon compte gratuit",
    popular: "Le plus choisi",
  },
  en: {
    eyebrow: "New · PDFly AI built into every document",
    title: "Your PDFs, handled simply.",
    subtitle:
      "Merge, split, compress, sign and understand your documents in seconds. One workspace, nothing to install, built to get straight to the point.",
    ctaPrimary: "Start for free",
    ctaSecondary: "Explore the tools",
    trust1: "Free plan at 0 FCFA",
    trust2: "No card required",
    trust3: "Mobile Money & card payments via SasPay",
    toolsEyebrow: "Toolbox",
    toolsTitle: "Everything your PDFs need. Nothing they don't.",
    toolsSubtitle:
      "Real tools running directly in your browser for an instant result. History is available when you are signed in.",
    allTools: "See all tools",
    aiEyebrow: "PDFly AI",
    aiTitle: "Understand a document without reading every page.",
    aiSubtitle:
      "Summarize, extract key details, translate, compare two versions or chat with your PDFs. PDFly AI relies only on your documents' content.",
    aiCta: "Try PDFly AI",
    pricingEyebrow: "Simple pricing",
    pricingTitle: "Clear pricing in FCFA. No commitment.",
    pricingSubtitle:
      "Upgrade to Starter or Pro whenever you need. Every subscription lasts 30 days.",
    pricingAll: "Compare plans",
    faqTitle: "Frequently asked questions",
    footerCtaTitle: "Ready to lighten your day?",
    footerCtaSubtitle:
      "Create your free account and run your first task in under a minute.",
    footerCta: "Create my free account",
    popular: "Most popular",
  },
};

const FAQ: Record<Lang, Array<{ q: string; a: string }>> = {
  fr: [
    {
      q: "Le plan Free est-il vraiment gratuit ?",
      a: "Oui. Le plan Free est à 0 FCFA et inclut les outils essentiels, des fichiers jusqu'à 25 Mo, 20 traitements par mois et 5 crédits PDFly AI. Aucune carte bancaire n'est demandée.",
    },
    {
      q: "Comment fonctionne le paiement ?",
      a: "Les paiements sont opérés par SasPay : Mobile Money selon votre pays et votre opérateur, ou carte bancaire. Votre plan est activé uniquement après vérification du paiement auprès de SasPay.",
    },
    {
      q: "Que se passe-t-il à la fin des 30 jours ?",
      a: "Votre abonnement Starter ou Pro prend fin automatiquement au bout de 30 jours. Vous revenez sur le plan Free sans prélèvement automatique caché.",
    },
    {
      q: "Mes fichiers sont-ils privés ?",
      a: "Oui. Les outils PDF s'exécutent directement dans votre navigateur : vos fichiers ne sont pas envoyés sur nos serveurs. PDFly AI n'analyse que le texte que vous fournissez, et votre historique reste lié à votre compte.",
    },
  ],
  en: [
    {
      q: "Is the Free plan really free?",
      a: "Yes. The Free plan costs 0 FCFA and includes essential tools, files up to 25 MB, 20 operations per month and 5 PDFly AI credits. No bank card is required.",
    },
    {
      q: "How does payment work?",
      a: "Payments are operated by SasPay: Mobile Money depending on your country and carrier, or bank card. Your plan is activated only after payment verification with SasPay.",
    },
    {
      q: "What happens after 30 days?",
      a: "Your Starter or Pro subscription ends automatically after 30 days. You return to the Free plan with no hidden automatic charge.",
    },
    {
      q: "Are my files private?",
      a: "Yes. PDF tools run directly in your browser: your files are not sent to our servers. PDFly AI only analyzes the text you provide, and your history stays tied to your account.",
    },
  ],
};

function useReveal() {
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const items = Array.from(el.querySelectorAll<HTMLElement>("[data-reveal]"));
    const obs = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            (entry.target as HTMLElement).classList.add("is-visible");
            obs.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12 },
    );
    items.forEach((item) => obs.observe(item));
    return () => obs.disconnect();
  }, []);
  return ref;
}

function PlanCard({ plan, lang }: { plan: PlanId; lang: Lang }) {
  const def = PLANS[plan];
  const copy = HOME_COPY[lang];
  return (
    <div
      data-reveal
      className={cn(
        "reveal relative flex flex-col rounded-[24px] border bg-white p-6 sm:p-7 transition-transform duration-300 hover:-translate-y-1",
        def.popular ? "border-[#57d2ee] ring-1 ring-[#57d2ee] shadow-lg" : "border-silverBorder",
      )}
    >
      {def.popular ? (
        <span className="absolute -top-3 left-6 rounded-md bg-primary px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-primaryForeground">
          {copy.popular}
        </span>
      ) : null}
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-lg font-bold">{def.name}</h3>
        {plan === "free" ? <Badge tone="outline">0 FCFA</Badge> : <Badge tone="primary">{def.interval}</Badge>}
      </div>
      <p className="mt-1 text-sm text-muted-foreground">{def.tagline}</p>
      <p className="mt-6 flex items-baseline gap-1.5">
        <span className="text-4xl font-extrabold tracking-[-0.04em]">
          {def.price === 0 ? "0" : def.price.toLocaleString("fr-FR").replace(/\u202f|\u00a0/g, " ")}
        </span>
        <span className="text-sm font-semibold text-muted-foreground">
          {def.currencyLabel}
          {def.price > 0 ? " / 30 j" : ""}
        </span>
      </p>
      <ul className="mt-6 flex-1 space-y-2.5">
        {def.features.map((feature) => (
          <li key={feature} className="flex items-start gap-2 text-sm text-muted-foreground">
            <Check className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
            <span>{feature}</span>
          </li>
        ))}
      </ul>
      <Button className="mt-6 w-full" variant={def.popular ? "primary" : "secondary"} asChild>
        <Link to={plan === "free" ? "/register" : `/pricing?plan=${plan}`}>
          {plan === "free" ? (lang === "fr" ? "Créer un compte gratuit" : "Create a free account") : `${lang === "fr" ? "Choisir" : "Choose"} ${def.name}`}
        </Link>
      </Button>
    </div>
  );
}

export default function HomePage() {
  const [lang, setLang] = useState<Lang>("fr");
  const t = HOME_COPY[lang];
  const faq = FAQ[lang];
  const rootRef = useReveal();
  const featuredTools = TOOLS.filter((tool) => ["merge", "split", "compress", "watermark", "sign", "organize", "numbering", "images-to-pdf"].includes(tool.id));

  return (
    <div ref={rootRef} className="bg-[#faf5e8] text-[#181d26] overflow-x-hidden">
      <style>{`
        .reveal { opacity: 0; transform: translateY(28px); transition: opacity .7s ease, transform .7s ease; }
        .reveal.is-visible { opacity: 1; transform: translateY(0); }
        .hero-float { animation: heroFloat 8s ease-in-out infinite; }
        @keyframes heroFloat { 0%,100%{ transform: translateY(0px)} 50%{ transform: translateY(-10px)} }
        .soft-glow { box-shadow: 0 20px 60px rgba(24,29,38,.08); }
      `}</style>

      {/* Hero */}
      <section className="relative min-h-[92vh] flex items-center border-b border-silverBorder overflow-hidden">
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute -top-20 -right-20 w-[420px] h-[420px] rounded-full bg-[#fcab79]/20 blur-3xl hero-float" />
          <div className="absolute bottom-0 left-[-80px] w-[320px] h-[320px] rounded-full bg-[#c7e5f2]/40 blur-3xl hero-float" style={{ animationDelay: "1.5s" }} />
        </div>
        <div className="mx-auto max-w-[1200px] px-6 py-16 lg:py-24 grid gap-12 lg:grid-cols-[1.05fr_.95fr] items-center relative">
          <div data-reveal className="reveal is-visible">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-2 rounded-full border border-silverBorder bg-white/80 px-3 py-1.5 text-xs font-semibold text-[#525965]">
                <Sparkles className="size-3.5 text-[#1b61c9]" /> {t.eyebrow}
              </span>
              <div className="inline-flex rounded-md border border-silverBorder bg-white p-0.5 text-[11px] font-semibold">
                {(["fr", "en"] as const).map((code) => (
                  <button
                    key={code}
                    type="button"
                    onClick={() => setLang(code)}
                    className={cn("rounded px-2 py-1 uppercase transition-colors", lang === code ? "bg-[#181d26] text-white" : "text-[#525965] hover:text-[#181d26]")}
                    aria-pressed={lang === code}
                  >
                    {code}
                  </button>
                ))}
              </div>
            </div>

            <p className="mt-8 text-sm font-semibold tracking-[0.18em] uppercase text-[#aa2d00]">PDFly SmartFlow Premium</p>
            <h1 className="mt-4 max-w-3xl text-5xl sm:text-6xl lg:text-7xl font-black leading-[0.98] tracking-[-0.03em] text-[#040e20]">
              {t.title}
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-[#333840]">{t.subtitle}</p>

            <div className="mt-8 flex flex-col sm:flex-row gap-3">
              <Button size="lg" asChild className="rounded-[12px] bg-[#181d26] text-white hover:bg-[#333840] px-6">
                <Link to="/register">{t.ctaPrimary} <ArrowRight className="ml-2 size-4" /></Link>
              </Button>
              <Button size="lg" variant="secondary" asChild className="rounded-[12px] border border-[#181d26] bg-white text-[#181d26] hover:bg-[#f8fafc] px-6">
                <Link to="/tools">{t.ctaSecondary}</Link>
              </Button>
            </div>

            <ul className="mt-8 flex flex-col gap-2 text-sm text-[#525965] sm:flex-row sm:flex-wrap sm:gap-x-5">
              <li className="flex items-center gap-2"><Check className="size-4 text-[#0a2e0e]" /> {t.trust1}</li>
              <li className="flex items-center gap-2"><Check className="size-4 text-[#0a2e0e]" /> {t.trust2}</li>
              <li className="flex items-center gap-2"><ShieldCheck className="size-4 text-[#0a2e0e]" /> {t.trust3}</li>
            </ul>
          </div>

          <div data-reveal className="reveal" style={{ transitionDelay: "120ms" }}>
            <div className="rounded-[24px] bg-[#181d26] p-4 sm:p-6 soft-glow hero-float">
              <div className="rounded-[16px] bg-[#0f1520] border border-white/10 p-5">
                <div className="flex items-center justify-between mb-5">
                  <div className="flex gap-2">
                    <span className="size-2.5 rounded-full bg-[#fcab79]" />
                    <span className="size-2.5 rounded-full bg-[#fcb42a]" />
                    <span className="size-2.5 rounded-full bg-[#c7e5f2]" />
                  </div>
                  <span className="text-xs text-white/60">Espace PDFly</span>
                </div>
                <div className="grid gap-3">
                  {[
                    { name: "Fusionner PDF", color: "bg-[#aa2d00]" },
                    { name: "Compresser PDF", color: "bg-[#254fad]" },
                    { name: "Signer PDF", color: "bg-[#214224]" },
                    { name: "PDFly AI résumé", color: "bg-[#fcab79]" },
                  ].map((item) => (
                    <div key={item.name} className="flex items-center gap-3 rounded-xl bg-white/5 border border-white/10 px-4 py-3">
                      <span className={cn("size-2.5 rounded-full", item.color)} />
                      <span className="text-sm text-white/90">{item.name}</span>
                      <span className="ml-auto text-xs text-white/50">Prêt</span>
                    </div>
                  ))}
                </div>
                <div className="mt-5 rounded-xl bg-white text-[#181d26] p-4">
                  <div className="flex items-center gap-2 text-sm font-semibold"><Sparkles className="size-4 text-[#1b61c9]" /> Résumé intelligent</div>
                  <p className="mt-2 text-sm text-[#525965] leading-relaxed">Extrayez les points clés, les dates et les actions importantes en quelques secondes.</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Tools */}
      <section className="py-20 sm:py-24">
        <div className="mx-auto max-w-[1200px] px-6">
          <div data-reveal className="reveal max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#aa2d00]">{t.toolsEyebrow}</p>
            <h2 className="mt-3 text-4xl sm:text-5xl font-black tracking-[-0.03em] text-[#040e20]">{t.toolsTitle}</h2>
            <p className="mt-4 text-base leading-relaxed text-[#333840]">{t.toolsSubtitle}</p>
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {featuredTools.map((tool, i) => (
              <Link
                key={tool.id}
                to={`/tools/${tool.id}`}
                data-reveal
                className="reveal group rounded-[24px] border border-silverBorder bg-white p-6 transition-all duration-300 hover:-translate-y-1 hover:shadow-lg"
                style={{ transitionDelay: `${i * 50}ms` }}
              >
                <div className="flex items-start justify-between gap-3">
                  <span className="flex size-12 items-center justify-center rounded-2xl bg-[#faf5e8] border border-silverBorder text-[#181d26]">
                    <ToolIcon toolId={tool.id} className="size-5" />
                  </span>
                  <Badge tone={tool.plan === "free" ? "outline" : tool.plan === "starter" ? "primary" : "warning"}>
                    {tool.plan === "free" ? "Free" : tool.plan === "starter" ? "Starter" : "Pro"}
                  </Badge>
                </div>
                <h3 className="mt-5 text-lg font-bold text-[#181d26]">{tool.name}</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#525965]">{tool.description}</p>
                <span className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-[#1b61c9]">
                  Ouvrir <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
                </span>
              </Link>
            ))}
          </div>

          <div data-reveal className="reveal mt-10">
            <Button variant="secondary" asChild className="rounded-[12px] border border-[#181d26] bg-white">
              <Link to="/tools">{t.allTools} <ArrowRight className="ml-2 size-4" /></Link>
            </Button>
          </div>
        </div>
      </section>

      {/* AI */}
      <section className="py-20 bg-white border-y border-silverBorder">
        <div className="mx-auto max-w-[1200px] px-6 grid gap-10 lg:grid-cols-2 items-center">
          <div data-reveal className="reveal">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#1b61c9]">{t.aiEyebrow}</p>
            <h2 className="mt-3 text-4xl sm:text-5xl font-black tracking-[-0.03em] text-[#040e20]">{t.aiTitle}</h2>
            <p className="mt-4 text-base leading-relaxed text-[#333840] max-w-xl">{t.aiSubtitle}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild className="rounded-[12px] bg-[#181d26] text-white hover:bg-[#333840]">
                <Link to="/ai">{t.aiCta} <Sparkles className="ml-2 size-4" /></Link>
              </Button>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {AI_FEATURE_LIST.slice(0, 4).map((feature, i) => (
              <div key={feature.id} data-reveal className="reveal rounded-[20px] border border-silverBorder bg-[#faf5e8] p-5" style={{ transitionDelay: `${i * 70}ms` }}>
                <div className="flex items-center justify-between gap-3">
                  <span className="flex size-10 items-center justify-center rounded-xl bg-white border border-silverBorder">
                    <AiIcon feature={feature.id} className="size-4" />
                  </span>
                  <Badge tone={feature.minPlan === "free" ? "outline" : "primary"}>{feature.minPlan}</Badge>
                </div>
                <h3 className="mt-4 font-bold text-[#181d26]">{feature.label}</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#525965]">{feature.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Pricing */}
      <section className="py-20 sm:py-24">
        <div className="mx-auto max-w-[1200px] px-6">
          <div data-reveal className="reveal text-center max-w-2xl mx-auto">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#aa2d00]">{t.pricingEyebrow}</p>
            <h2 className="mt-3 text-4xl sm:text-5xl font-black tracking-[-0.03em] text-[#040e20]">{t.pricingTitle}</h2>
            <p className="mt-4 text-base leading-relaxed text-[#333840]">{t.pricingSubtitle}</p>
          </div>
          <div className="mt-12 grid gap-6 lg:grid-cols-3">
            {(["free", "starter", "pro"] as PlanId[])
              .sort((a, b) => PLAN_ORDER[a] - PLAN_ORDER[b])
              .map((plan) => <PlanCard key={plan} plan={plan} lang={lang} />)}
          </div>
          <div data-reveal className="reveal mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-[#525965]">
            <span className="inline-flex items-center gap-1.5"><Globe2 className="size-3.5" /> Mobile Money (SasPay)</span>
            <span className="inline-flex items-center gap-1.5"><CreditCard className="size-3.5" /> Carte bancaire (SasPay)</span>
            <span className="inline-flex items-center gap-1.5"><FileCheck2 className="size-3.5" /> Activation après vérification</span>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="py-20 bg-white border-t border-silverBorder">
        <div className="mx-auto max-w-[1200px] px-6 grid gap-10 lg:grid-cols-[.9fr_1.1fr]">
          <div data-reveal className="reveal">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#1b61c9]">FAQ</p>
            <h2 className="mt-3 text-4xl font-black tracking-[-0.03em] text-[#040e20]">{t.faqTitle}</h2>
            <p className="mt-4 text-sm leading-relaxed text-[#525965]">Des réponses claires, sans surprise.</p>
          </div>
          <div data-reveal className="reveal rounded-[24px] border border-silverBorder bg-[#faf5e8] overflow-hidden">
            {faq.map((item) => (
              <details key={item.q} className="group border-b border-silverBorder last:border-b-0 px-6 py-5">
                <summary className="cursor-pointer list-none flex items-center justify-between gap-4 font-semibold text-[#181d26]">
                  {item.q}
                  <span className="text-[#aa2d00] group-open:rotate-45 transition-transform">+</span>
                </summary>
                <p className="mt-3 text-sm leading-relaxed text-[#525965]">{item.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="py-20 bg-[#181d26] text-white">
        <div className="mx-auto max-w-[1200px] px-6 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-8">
          <div>
            <p className="text-sm text-[#fcab79] font-semibold mb-3">PDFly SmartFlow Premium</p>
            <h2 className="text-3xl sm:text-4xl font-black tracking-[-0.02em]">{t.footerCtaTitle}</h2>
            <p className="mt-3 text-white/70 max-w-xl">{t.footerCtaSubtitle}</p>
          </div>
          <Button size="lg" asChild className="rounded-[12px] bg-white text-[#181d26] hover:bg-[#f8fafc]">
            <Link to="/register">{t.footerCta} <ArrowRight className="ml-2 size-4" /></Link>
          </Button>
        </div>
      </section>
    </div>
  );
}
