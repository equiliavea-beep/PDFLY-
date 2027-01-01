// Prérendu SEO servi par le Worker Cloudflare.
// Le HTML livré aux navigateurs, moteurs de recherche et aperçus sociaux contient
// le contenu réel de chaque page (texte, titres, liens, données structurées).
// L'application React remplace ensuite ce contenu au montage (createRoot).

const SITE_URL = "https://pdflysmartflow.pro";
const SITE_NAME = "PDFly SmartFlow";
const SITE_LOGO = "/og-image.png";

const TOOLS = [
  {
    id: "merge",
    name: "Fusionner PDF",
    seoTitle: "Fusionner des PDF en ligne",
    description: "Combinez plusieurs PDF en un seul document, dans l'ordre choisi.",
    category: "Organiser",
    plan: "free",
    implemented: true,
  },
  {
    id: "split",
    name: "Diviser PDF",
    seoTitle: "Diviser un PDF en ligne",
    description: "Extrayez les pages de votre choix dans un nouveau PDF.",
    category: "Organiser",
    plan: "free",
    implemented: true,
  },
  {
    id: "compress",
    name: "Compresser PDF",
    seoTitle: "Compresser un PDF en ligne",
    description: "Réduisez le poids d'un PDF : optimisation de la structure et recompression des images JPEG intégrées.",
    category: "Optimiser",
    plan: "free",
    implemented: true,
    note: "L'optimisation de structure est sans perte. Aux niveaux Équilibré et Fort, les images JPEG intégrées (RVB) sont recompressées avec une légère perte de qualité ; le texte reste sélectionnable. Si aucune réduction n'est possible, le fichier d'origine est conservé et le résultat est affiché honnêtement.",
  },
  {
    id: "rotate",
    name: "Rotation PDF",
    seoTitle: "Faire pivoter un PDF en ligne",
    description: "Faites pivoter toutes les pages de 90°, 180° ou 270°.",
    category: "Organiser",
    plan: "free",
    implemented: true,
  },
  {
    id: "delete-pages",
    name: "Supprimer pages",
    seoTitle: "Supprimer des pages d'un PDF en ligne",
    description: "Retirez définitivement les pages choisies de votre PDF.",
    category: "Organiser",
    plan: "free",
    implemented: true,
  },
  {
    id: "images-to-pdf",
    name: "Image → PDF",
    seoTitle: "Convertir des images JPG et PNG en PDF",
    description: "Convertissez vos images JPG et PNG en un PDF, une page par image.",
    category: "Convertir",
    plan: "free",
    implemented: true,
  },
  {
    id: "pdf-to-images",
    name: "PDF → Image",
    seoTitle: "Convertir un PDF en images PNG",
    description: "Transformez chaque page d'un PDF en image PNG.",
    category: "Convertir",
    plan: "starter",
    implemented: true,
    note: "Chaque page est exportée en PNG puis regroupée dans un ZIP.",
  },
  {
    id: "watermark",
    name: "Filigrane",
    seoTitle: "Ajouter un filigrane à un PDF",
    description: "Ajoutez un texte en filigrane sur toutes les pages de votre PDF.",
    category: "Éditer",
    plan: "starter",
    implemented: true,
  },
  {
    id: "numbering",
    name: "Numérotation",
    seoTitle: "Numéroter les pages d'un PDF",
    description: "Insérez un numéro de page en bas de chaque page.",
    category: "Éditer",
    plan: "starter",
    implemented: true,
  },
  {
    id: "organize",
    name: "Organiser PDF",
    seoTitle: "Réorganiser les pages d'un PDF",
    description: "Réordonnez les pages de votre PDF dans l'ordre que vous souhaitez.",
    category: "Organiser",
    plan: "starter",
    implemented: true,
  },
  {
    id: "protect",
    name: "Protéger PDF",
    seoTitle: "Protéger un PDF par mot de passe",
    description: "Ajoutez une protection par mot de passe à votre PDF.",
    category: "Sécuriser",
    plan: "pro",
    implemented: false,
    note: "Protection par mot de passe : non disponible pour le moment (bientôt). Aucun chiffrement n'est simulé.",
  },
  {
    id: "sign",
    name: "Signer PDF",
    seoTitle: "Signer un PDF en ligne",
    description: "Apposez votre signature manuscrite (image PNG) sur une page du PDF.",
    category: "Éditer",
    plan: "pro",
    implemented: true,
    note: "Signature visuelle (image PNG apposée sur le document). Ce n'est pas une signature électronique certifiée avec certificat.",
  },
];

const TOOL_MAP = Object.fromEntries(TOOLS.map((t) => [t.id, t]));
const TOOL_CATEGORIES = ["Organiser", "Convertir", "Optimiser", "Éditer", "Sécuriser"];

const PLANS = [
  {
    id: "free",
    name: "Free",
    tagline: "Pour découvrir PDFly",
    price: 0,
    interval: "mois",
    features: [
      "Outils PDF essentiels",
      "Fusion, division, compression",
      "Conversions de base",
      "PDFly AI en essai (résumé, analyse)",
      "Fichiers jusqu'à 25 Mo",
      "Historique de base",
    ],
    limits: "Fichiers jusqu'à 25 Mo · 20 traitements / mois · 50 pages par fichier · 5 crédits PDFly AI",
  },
  {
    id: "starter",
    name: "Starter",
    tagline: "Pour les utilisateurs réguliers",
    price: 1304,
    interval: "30 jours",
    features: [
      "Davantage de traitements",
      "Conversions avancées + OCR",
      "PDF Editor + PDF AI",
      "Résumés, extraction, traduction",
      "Smart Compare & Smart Rename",
      "Batch processing supérieur",
      "Workflows de base",
      "Expérience sans publicité",
    ],
    limits: "Fichiers jusqu'à 100 Mo · 200 traitements / mois · 300 pages par fichier · 100 crédits PDFly AI",
  },
  {
    id: "pro",
    name: "Pro",
    tagline: "Meilleur rapport qualité / prix",
    price: 1967,
    interval: "30 jours",
    features: [
      "Tous les outils avancés",
      "Traitement prioritaire",
      "Chat avec PDF multi-documents",
      "Extraction & traduction avancées",
      "Workflows illimités (quotas raisonnables)",
      "Batch avancé + signature + formulaires",
      "Cloud integrations (Drive, Dropbox, OneDrive)",
      "Stockage supérieur, aucune publicité",
    ],
    limits: "Fichiers jusqu'à 500 Mo · 10 000 traitements / mois · 5 000 pages par fichier · 9 999 crédits PDFly AI",
  },
];

const AI_FEATURES = [
  { label: "Résumé & analyse", description: "Résume le document et met en avant les points clés.", minPlan: "free" },
  { label: "Extraction", description: "Extrait les informations clés (dates, montants, parties, obligations).", minPlan: "starter" },
  { label: "Traduction", description: "Traduit le contenu du document vers la langue cible.", minPlan: "starter" },
  { label: "Smart Compare", description: "Compare deux documents et liste les différences majeures.", minPlan: "starter" },
  { label: "Smart Rename", description: "Propose un nom de fichier clair et pertinent pour le document.", minPlan: "starter" },
  { label: "Chat avec PDF", description: "Posez une question sur un ou plusieurs documents.", minPlan: "pro" },
];

const FAQ_FR = [
  {
    q: "Le plan Free est-il vraiment gratuit ?",
    a: "Oui. Le plan Free est à 0 FCFA et inclut les outils PDF essentiels, des fichiers jusqu'à 25 Mo, 20 traitements par mois et 5 crédits PDFly AI. Aucune carte bancaire n'est demandée.",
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
];

const LEGAL_DOCS = {
  "mentions-legales": "Mentions légales",
  cgv: "Conditions générales de vente",
  confidentialite: "Politique de confidentialité",
};

const PLAN_LABEL = { free: "Gratuit", starter: "Starter", pro: "Pro" };

function esc(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatPrice(price) {
  if (price === 0) return "0 FCFA";
  return `${String(price).replace(/\B(?=(\d{3})+(?!\d))/g, " ")} FCFA`;
}

function jsonLdScript(obj) {
  // Remplace "<" pour éviter toute fermeture prématurée de la balise <script>.
  const safe = JSON.stringify(obj).replace(/</g, "\\u003c");
  return `<script type="application/ld+json">${safe}</script>`;
}

const CSS = `
body{margin:0;background:#faf5e8;color:#181d26;font-family:system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;line-height:1.55}
.pr-shell{max-width:1120px;margin:0 auto;padding:0 24px}
.pr-header{border-bottom:1px solid #e7dfcc;background:#faf5e8}
.pr-header .pr-shell{display:flex;align-items:center;justify-content:space-between;gap:16px;padding-top:14px;padding-bottom:14px;flex-wrap:wrap}
.pr-brand{font-weight:800;font-size:20px;letter-spacing:-.04em;color:#181d26;text-decoration:none}
.pr-brand span{display:inline-block;margin-left:6px;padding:1px 6px;border:1px solid #e7dfcc;border-radius:4px;background:#f1ead7;font-size:10px;letter-spacing:.1em;text-transform:uppercase;vertical-align:middle;color:#525965}
.pr-nav{display:flex;gap:16px;align-items:center;flex-wrap:wrap;font-size:14px}
.pr-nav a{color:#525965;text-decoration:none;font-weight:500}
.pr-nav a:hover{color:#181d26}
.pr-cta{display:inline-block;background:#181d26;color:#fff !important;padding:10px 16px;border-radius:8px;font-weight:600;text-decoration:none;font-size:14px}
.pr-main{padding:40px 0 56px}
.pr-hero h1,.pr-page h1{font-size:clamp(30px,5vw,46px);line-height:1.1;letter-spacing:-.03em;margin:0 0 16px}
.pr-lead{font-size:18px;color:#525965;max-width:760px;margin:0 0 20px}
.pr-actions{display:flex;gap:12px;flex-wrap:wrap;margin:24px 0}
.pr-btn{display:inline-block;padding:11px 18px;border-radius:8px;border:1px solid #d9cfb6;color:#181d26;text-decoration:none;font-weight:600;font-size:14px;background:#fff}
.pr-btn-primary{background:#181d26;border-color:#181d26;color:#fff}
.pr-list{padding-left:20px;color:#525965;margin:16px 0}
.pr-list li{margin:6px 0}
.pr-section{padding:36px 0 8px;border-top:1px solid #e7dfcc;margin-top:36px}
.pr-section h2{font-size:clamp(22px,3vw,30px);letter-spacing:-.02em;margin:0 0 8px}
.pr-section > p{color:#525965;max-width:760px;margin:0 0 18px}
.pr-grid{display:grid;gap:14px;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));margin:18px 0}
.pr-card{display:block;background:#fff;border:1px solid #e7dfcc;border-radius:10px;padding:16px;text-decoration:none;color:inherit}
.pr-card:hover{border-color:#181d26}
.pr-card h3{margin:0 0 6px;font-size:16px;letter-spacing:-.01em}
.pr-card p{margin:0 0 10px;font-size:13.5px;color:#525965}
.pr-card-off{opacity:.82;background:#f7f2e5}
.pr-badge{display:inline-block;font-size:11px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;padding:2px 8px;border-radius:999px;background:#f1ead7;color:#525965}
.pr-soon{background:#fdf0f0;color:#b42318}
.pr-plans{display:grid;gap:16px;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));margin:18px 0}
.pr-plan{background:#fff;border:1px solid #e7dfcc;border-radius:12px;padding:20px}
.pr-plan h3{margin:0;font-size:20px}
.pr-price{font-size:28px;font-weight:800;letter-spacing:-.03em;margin:8px 0 2px}
.pr-muted{color:#525965;font-size:13.5px}
.pr-plan ul{padding-left:18px;margin:12px 0;font-size:13.5px;color:#3b4250}
.pr-plan li{margin:4px 0}
.pr-faq{margin:16px 0}
.pr-faq h3{font-size:16px;margin:18px 0 4px}
.pr-faq p{margin:0;color:#525965;font-size:14.5px;max-width:820px}
.pr-crumb{font-size:13px;color:#525965;margin-bottom:18px}
.pr-crumb a{color:#525965}
.pr-steps{padding-left:20px;max-width:760px}
.pr-steps li{margin:8px 0}
.pr-note{background:#fdf0f0;border:1px solid #f3c6c2;border-radius:8px;padding:12px 14px;font-size:13.5px;color:#7a271a;margin:16px 0;max-width:820px}
.pr-footer{border-top:1px solid #e7dfcc;padding:28px 0;font-size:13px;color:#525965;background:#f6f0e0}
.pr-footer a{color:#525965}
.pr-footer p{margin:6px 0}
`;

function headerHtml() {
  return `<header class="pr-header"><div class="pr-shell">
<a class="pr-brand" href="/">PDFly<span>Flow</span></a>
<nav class="pr-nav" aria-label="Navigation principale">
<a href="/tools">Outils</a>
<a href="/pricing">Tarifs</a>
<a href="/ai">PDFly AI</a>
<a href="/login">Connexion</a>
<a class="pr-cta" href="/register">Créer un compte</a>
</nav>
</div></header>`;
}

function footerHtml() {
  return `<footer class="pr-footer"><div class="pr-shell">
<p><strong>PDFly SmartFlow</strong> — Outils PDF en ligne : fusionner, diviser, compresser, convertir, signer et analyser vos documents. Traitement local dans votre navigateur, PDFly AI intégré.</p>
<p><a href="/tools">Tous les outils</a> · <a href="/pricing">Tarifs</a> · <a href="/ai">PDFly AI</a> · <a href="/legal/mentions-legales">Mentions légales</a> · <a href="/legal/cgv">CGV</a> · <a href="/legal/confidentialite">Confidentialité</a></p>
<p>© ${new Date().getFullYear()} PDFly SmartFlow. Paiements opérés par SasPay (Mobile Money &amp; carte bancaire).</p>
</div></footer>`;
}

function wrapHtml(mainHtml) {
  return `${headerHtml()}<main class="pr-shell pr-main">${mainHtml}</main>${footerHtml()}`;
}

function toolCard(tool) {
  if (!tool.implemented) {
    return `<div class="pr-card pr-card-off"><h3>${esc(tool.name)}</h3><p>${esc(tool.description)}</p><span class="pr-badge pr-soon">Bientôt disponible</span></div>`;
  }
  return `<a class="pr-card" href="/tools/${esc(tool.id)}"><h3>${esc(tool.name)}</h3><p>${esc(tool.description)}</p><span class="pr-badge">${esc(PLAN_LABEL[tool.plan])}</span></a>`;
}

function plansHtml() {
  return `<div class="pr-plans">${PLANS.map(
    (plan) => `<div class="pr-plan">
<h3>${esc(plan.name)}</h3>
<p class="pr-muted">${esc(plan.tagline)}</p>
<p class="pr-price">${esc(formatPrice(plan.price))}</p>
<p class="pr-muted">${esc(plan.interval === "mois" ? "par mois" : `valable ${plan.interval}`)}</p>
<ul>${plan.features.map((f) => `<li>${esc(f)}</li>`).join("")}</ul>
<p class="pr-muted">${esc(plan.limits)}</p>
</div>`,
  ).join("")}</div>`;
}

function globalGraph() {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": `${SITE_URL}/#website`,
        url: `${SITE_URL}/`,
        name: SITE_NAME,
        alternateName: ["PDFly SmartFlow Premium", "PDFly Flow"],
        inLanguage: "fr",
description:
          "PDFly SmartFlow : SaaS d'outils PDF en ligne (fusion, division, compression, conversion, signature, analyse) avec PDFly AI et paiement SasPay.",
        publisher: { "@id": `${SITE_URL}/#organization` },
        image: `${SITE_URL}/og-image.png`,
      },
      {
        "@type": "Organization",
        "@id": `${SITE_URL}/#organization`,
        name: SITE_NAME,
        url: `${SITE_URL}/`,
        logo: `${SITE_URL}/favicon.svg`,
      },
    ],
  };
}

function homePage() {
  const main = `
<div class="pr-hero">
<h1>Vos PDF, traités simplement.</h1>
<p class="pr-lead">Fusionnez, divisez, compressez, signez et comprenez vos documents en quelques secondes. Un espace unique, sans installation, pensé pour aller droit au but.</p>
<div class="pr-actions"><a class="pr-cta" href="/register">Commencer gratuitement</a><a class="pr-btn" href="/tools">Découvrir les outils</a></div>
<ul class="pr-list"><li>Offre Free à 0 FCFA</li><li>Aucune carte requise</li><li>Paiement Mobile Money &amp; carte via SasPay</li><li>Outils PDF exécutés localement dans votre navigateur</li></ul>
</div>
<section class="pr-section">
<h2>Tous les outils PDF</h2>
<p>Des outils réels, exécutés localement dans votre navigateur pour un résultat immédiat. L'historique est disponible quand vous êtes connecté.</p>
<div class="pr-grid">${TOOLS.map(toolCard).join("")}</div>
<p><a href="/tools">Voir tous les outils</a></p>
</section>
<section class="pr-section">
<h2>PDFly AI</h2>
<p>Comprenez un document sans le lire en entier : résumez, extrayez les informations clés, traduisez, comparez deux versions ou discutez avec vos PDF. PDFly AI s'appuie uniquement sur le contenu de vos documents.</p>
<ul class="pr-list">${AI_FEATURES.map((f) => `<li><strong>${esc(f.label)}</strong> — ${esc(f.description)}</li>`).join("")}</ul>
<p><a href="/ai">Essayer PDFly AI</a></p>
</section>
<section class="pr-section">
<h2>Un prix clair, en FCFA. Sans engagement.</h2>
<p>Passez à Starter ou Pro quand vous en avez besoin. Chaque abonnement dure 30 jours.</p>
${plansHtml()}
<p><a href="/pricing">Comparer les offres</a></p>
</section>
<section class="pr-section">
<h2>Questions fréquentes</h2>
<div class="pr-faq">${FAQ_FR.map((item) => `<h3>${esc(item.q)}</h3><p>${esc(item.a)}</p>`).join("")}</div>
</section>
<section class="pr-section">
<h2>Prêt à alléger votre journée ?</h2>
<p>Créez votre compte gratuit et lancez votre premier traitement en moins d'une minute.</p>
<p><a class="pr-cta" href="/register">Créer mon compte gratuit</a></p>
</section>`;

  return {
    status: 200,
    canonicalPath: "/",
    title: "PDFly SmartFlow — SaaS d'outils PDF en ligne : fusion, division, compression, signature, PDF AI",
    description:
      "PDFly SmartFlow : SaaS d'outils PDF en ligne (fusion, division, compression, conversion, signature, analyse) avec PDFly AI et paiement SasPay.",
    content: wrapHtml(main),
    jsonLd: [
      globalGraph(),
      {
        "@context": "https://schema.org",
        "@type": "WebApplication",
        name: SITE_NAME,
        url: `${SITE_URL}/`,
        applicationCategory: "UtilitiesApplication",
        operatingSystem: "Web",
        browserRequirements: "Navigateur web moderne avec JavaScript",
        inLanguage: "fr",
        offers: { "@type": "Offer", name: "Free", price: "0", priceCurrency: "XOF" },
        featureList: TOOLS.filter((t) => t.implemented).map((t) => t.seoTitle),
      },
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: FAQ_FR.map((item) => ({
          "@type": "Question",
          name: item.q,
          acceptedAnswer: { "@type": "Answer", text: item.a },
        })),
      },
    ],
  };
}

function toolsPage() {
  const groups = TOOL_CATEGORIES.map((category) => {
    const list = TOOLS.filter((t) => t.category === category);
    if (list.length === 0) return "";
    return `<section class="pr-section"><h2>${esc(category)}</h2><div class="pr-grid">${list.map(toolCard).join("")}</div></section>`;
  }).join("");

  const main = `
<div class="pr-page">
<h1>Tous les outils PDF en ligne</h1>
<p class="pr-lead">Choisissez un outil PDF gratuit, ajoutez votre fichier et récupérez le résultat en quelques secondes. Les outils s'exécutent directement dans votre navigateur.</p>
<div class="pr-actions"><a class="pr-cta" href="/register">Créer un compte gratuit</a><a class="pr-btn" href="/pricing">Voir les tarifs</a></div>
</div>
${groups}`;

  return {
    status: 200,
    canonicalPath: "/tools",
    title: "Tous les outils PDF en ligne — PDFly SmartFlow",
    description:
      "Liste complète des outils PDF PDFly SmartFlow : fusionner, diviser, compresser, faire pivoter, supprimer des pages, images en PDF, PDF en images, filigrane, numérotation, organiser et signer un PDF.",
    content: wrapHtml(main),
    jsonLd: [
      globalGraph(),
      {
        "@context": "https://schema.org",
        "@type": "CollectionPage",
        name: "Tous les outils PDF",
        url: `${SITE_URL}/tools`,
        inLanguage: "fr",
        mainEntity: {
          "@type": "ItemList",
          itemListElement: TOOLS.map((t, index) => ({
            "@type": "ListItem",
            position: index + 1,
            name: t.name,
            url: t.implemented ? `${SITE_URL}/tools/${t.id}` : `${SITE_URL}/tools`,
          })),
        },
      },
    ],
  };
}

function toolPage(tool) {
  const steps = tool.implemented
    ? [
        `Ouvrez l'outil « ${tool.name} » dans votre navigateur, sans installation.`,
        "Ajoutez votre fichier PDF (ou vos images) puis réglez les options disponibles.",
        "Lancez le traitement, vérifiez le résultat et téléchargez votre document.",
      ]
    : [
        "La protection par mot de passe est en cours de développement.",
        "L'outil est signalé « Bientôt disponible » et n'est pas simulé.",
        "Vous pouvez utiliser dès maintenant les autres outils PDF de PDFly SmartFlow.",
      ];

  const related = TOOLS.filter((t) => t.id !== tool.id && t.category === tool.category).slice(0, 4);

  const main = `
<nav class="pr-crumb" aria-label="Fil d'Ariane"><a href="/">Accueil</a> / <a href="/tools">Outils</a> / <span>${esc(tool.name)}</span></nav>
<div class="pr-page">
<h1>${esc(tool.seoTitle)}</h1>
<p class="pr-lead">${esc(tool.description)}</p>
<p><span class="pr-badge">${esc(tool.category)}</span> <span class="pr-badge">${esc(PLAN_LABEL[tool.plan])}</span>${tool.implemented ? "" : ' <span class="pr-badge pr-soon">Bientôt disponible</span>'}</p>
<div class="pr-actions">${
    tool.implemented
      ? `<a class="pr-cta" href="/tools/${esc(tool.id)}">Utiliser l'outil</a><a class="pr-btn" href="/tools">Tous les outils</a>`
      : `<a class="pr-btn" href="/tools">Retour aux outils</a><a class="pr-btn" href="/register">Créer un compte gratuit</a>`
  }</div>
${tool.note ? `<p class="pr-note">${esc(tool.note)}</p>` : ""}
<h2>Comment ça marche</h2>
<ol class="pr-steps">${steps.map((s) => `<li>${esc(s)}</li>`).join("")}</ol>
<p class="pr-muted">Outil ${esc(tool.implemented ? "disponible" : "en développement")} sur PDFly SmartFlow — traitement ${tool.implemented ? "local dans votre navigateur" : "à venir"}, aucune installation requise.</p>
</div>
${
    related.length
      ? `<section class="pr-section"><h2>Outils associés</h2><div class="pr-grid">${related.map(toolCard).join("")}</div></section>`
      : ""
  }`;

  return {
    status: 200,
    canonicalPath: `/tools/${tool.id}`,
    title: `${tool.seoTitle}${tool.implemented ? "" : " (bientôt disponible)"} | PDFly SmartFlow`,
    description: `${tool.description} ${tool.implemented ? "Outil PDF PDFly SmartFlow, exécuté dans votre navigateur" : "Bientôt disponible sur PDFly SmartFlow"}.`,
    content: wrapHtml(main),
    jsonLd: [
      globalGraph(),
      {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Accueil", item: `${SITE_URL}/` },
          { "@type": "ListItem", position: 2, name: "Outils", item: `${SITE_URL}/tools` },
          { "@type": "ListItem", position: 3, name: tool.name, item: `${SITE_URL}/tools/${tool.id}` },
        ],
      },
      {
        "@context": "https://schema.org",
        "@type": "HowTo",
        name: tool.seoTitle,
        description: tool.description,
        inLanguage: "fr",
        step: steps.map((text, index) => ({
          "@type": "HowToStep",
          position: index + 1,
          name: `Étape ${index + 1}`,
          text,
        })),
      },
    ],
  };
}

function pricingPage() {
  const main = `
<div class="pr-page">
<h1>Tarifs simples, en FCFA. Sans engagement.</h1>
<p class="pr-lead">Passez à Starter ou Pro quand vous en avez besoin. Chaque abonnement dure 30 jours et prend fin automatiquement, sans prélèvement caché. Paiements opérés par SasPay : Mobile Money ou carte bancaire.</p>
${plansHtml()}
</div>
<section class="pr-section">
<h2>Questions fréquentes sur les tarifs</h2>
<div class="pr-faq">${FAQ_FR.map((item) => `<h3>${esc(item.q)}</h3><p>${esc(item.a)}</p>`).join("")}</div>
<p><a class="pr-cta" href="/register">Créer un compte gratuit</a></p>
</section>`;

  return {
    status: 200,
    canonicalPath: "/pricing",
    title: "Tarifs PDFly SmartFlow — Free 0 FCFA, Starter 1 304 FCFA, Pro 1 967 FCFA",
    description:
      "Tarifs clairs en FCFA : Free à 0 FCFA, Starter à 1 304 FCFA / 30 jours et Pro à 1 967 FCFA / 30 jours. Paiement Mobile Money ou carte bancaire via SasPay.",
    content: wrapHtml(main),
    jsonLd: [
      globalGraph(),
      {
        "@context": "https://schema.org",
        "@type": "OfferCatalog",
        name: "Tarifs PDFly SmartFlow",
        url: `${SITE_URL}/pricing`,
        itemListElement: PLANS.map((plan) => ({
          "@type": "Offer",
          name: plan.name,
          description: plan.tagline,
          price: String(plan.price),
          priceCurrency: "XOF",
          url: `${SITE_URL}/pricing`,
          availability: "https://schema.org/InStock",
        })),
      },
    ],
  };
}

function aiPage() {
  const main = `
<div class="pr-page">
<h1>PDFly AI — comprenez vos documents sans les lire en entier.</h1>
<p class="pr-lead">Résumez, extrayez les informations clés, traduisez, comparez deux versions ou discutez avec vos PDF. PDFly AI s'appuie uniquement sur le contenu de vos documents.</p>
<div class="pr-actions"><a class="pr-cta" href="/ai">Essayer PDFly AI</a><a class="pr-btn" href="/register">Créer un compte</a></div>
<p class="pr-muted">PDFly AI nécessite un compte PDFly. Choisissez une fonctionnalité, collez le texte d'un document (ou utilisez un document avec texte extractible) puis lancez l'analyse.</p>
</div>
<section class="pr-section">
<h2>Fonctionnalités PDFly AI</h2>
<div class="pr-grid">
${AI_FEATURES.map(
    (f) =>
      `<div class="pr-card"><h3>${esc(f.label)}</h3><p>${esc(f.description)}</p><span class="pr-badge">${esc(PLAN_LABEL[f.minPlan])}</span></div>`,
  ).join("")}
</div>
</section>`;

  return {
    status: 200,
    canonicalPath: "/ai",
    title: "PDFly AI — résumé, extraction et traduction de documents PDF | PDFly SmartFlow",
    description:
      "PDFly AI : résumez un document, extrayez dates et montants, traduisez, comparez deux versions, suggérez un nom de fichier ou discutez avec vos PDF.",
    content: wrapHtml(main),
    jsonLd: [
      globalGraph(),
      {
        "@context": "https://schema.org",
        "@type": "SoftwareApplication",
        name: "PDFly AI",
        url: `${SITE_URL}/ai`,
        applicationCategory: "BusinessApplication",
        operatingSystem: "Web",
        inLanguage: "fr",
        description: "Assistant documentaire PDFly AI : résumé, extraction, traduction, comparaison et chat avec vos PDF.",
        featureList: AI_FEATURES.map((f) => f.label),
      },
    ],
  };
}

const LEGAL_META = {
  "mentions-legales": {
    title: "Mentions légales — PDFly SmartFlow",
    description:
      "Mentions légales de PDFly SmartFlow, service d'outils PDF en ligne : éditeur, hébergement, propriété intellectuelle, responsabilité et contact.",
  },
  cgv: {
    title: "Conditions générales de vente — PDFly SmartFlow",
    description:
      "CGV PDFly SmartFlow : offres Free, Starter 1 304 FCFA et Pro 1 967 FCFA, paiement SasPay Mobile Money et carte, durée 30 jours sans renouvellement automatique.",
  },
  confidentialite: {
    title: "Politique de confidentialité et cookies — PDFly SmartFlow",
    description:
      "Confidentialité PDFly SmartFlow : fichiers PDF traités dans votre navigateur, données de compte, paiements SasPay, cookies et publicité Google AdSense, vos droits.",
  },
};

const LEGAL_HTML = {
  "mentions-legales": `
<section class="pr-section">
<h2>1. Éditeur du service</h2>
<p>Le site <strong>pdflysmartflow.pro</strong> et le service PDFly SmartFlow (ci-après « le Service ») sont édités par l'exploitant du service PDFly SmartFlow. La dénomination sociale, la forme juridique, le siège social, le numéro d'immatriculation, le numéro d'identification fiscale et l'adresse de contact de l'éditeur sont ceux communiqués par l'exploitant ; ils peuvent être obtenus sur simple demande via les canaux de support du Service.</p>
<p>Directeur de la publication : le représentant légal de l'éditeur. L'hébergement de l'application et du site est assuré par Cloudflare (Cloudflare, Inc., 101 Townsend St, San Francisco, CA 94107, États-Unis) pour la diffusion web, et par Supabase pour les services de base de données et d'authentification.</p>
</section>
<section class="pr-section">
<h2>2. Objet du Service</h2>
<p>PDFly SmartFlow fournit des outils PDF en ligne (fusion, division, compression, rotation, suppression et organisation de pages, conversion d'images en PDF, conversion PDF en images, filigrane, numérotation, signature visuelle) ainsi que des fonctionnalités d'analyse documentaire assistée par intelligence artificielle (« PDFly AI »). Les outils PDF s'exécutent directement dans le navigateur de l'utilisateur ; les fichiers ne sont pas transmis au serveur pour les traitements locaux.</p>
</section>
<section class="pr-section">
<h2>3. Accès au Service</h2>
<p>L'accès aux outils peut être proposé sans compte pour les fonctions de base ; la création d'un compte avec une adresse électronique valide permet de retrouver son historique et d'accéder à PDFly AI. Le plan Free est gratuit. Les plans Starter et Pro sont payants, pour une durée de 30 jours. L'accès à la console d'administration est réservé aux comptes disposant du rôle administrateur.</p>
</section>
<section class="pr-section">
<h2>4. Propriété intellectuelle</h2>
<p>La structure, les textes, les interfaces, le code et les éléments graphiques du Service sont protégés par le droit de la propriété intellectuelle. Les documents importés par les utilisateurs restent leur propriété exclusive ; PDFly SmartFlow ne revendique aucun droit sur ces contenus et ne les utilise que pour fournir le traitement demandé.</p>
</section>
<section class="pr-section">
<h2>5. Responsabilité</h2>
<p>L'éditeur met en œuvre des moyens raisonnables pour assurer la disponibilité et la sécurité du Service, sans garantie d'absence totale d'erreur ou d'interruption. Les résultats produits par les outils et par PDFly AI peuvent comporter des inexactitudes et doivent être vérifiés avant tout usage important. La fonction de signature proposée est une signature visuelle par image et ne constitue pas une signature électronique certifiée.</p>
</section>
<section class="pr-section">
<h2>6. Publicité</h2>
<p>Le Service peut afficher des annonces publicitaires via Google AdSense. Les conditions applicables aux données collectées à cette occasion sont décrites dans la <a href="/legal/confidentialite">politique de confidentialité</a>.</p>
</section>
<section class="pr-section">
<h2>7. Contact et droit applicable</h2>
<p>Pour toute question ou réclamation, l'utilisateur peut utiliser les canaux de support indiqués dans l'application ou écrire à l'adresse de contact publiée par l'exploitant. Le droit applicable et la juridiction compétente sont ceux désignés par l'exploitant conformément à son établissement, dans le respect des règles impératives de protection des consommateurs.</p>
</section>`,

  cgv: `
<section class="pr-section">
<h2>1. Champ d'application</h2>
<p>Les présentes conditions générales de vente régissent la souscription aux offres payantes Starter et Pro de PDFly SmartFlow. Toute souscription implique leur acceptation. L'utilisation gratuite du plan Free est régie par les mêmes principes dans la mesure applicable.</p>
</section>
<section class="pr-section">
<h2>2. Offres et tarifs</h2>
<p>Les offres sont exprimées en Francs CFA (XOF) :</p>
<ul class="pr-list">
<li><strong>Free</strong> : 0 FCFA, sans durée limitée, aucune carte bancaire requise.</li>
<li><strong>Starter</strong> : 1 304 FCFA pour 30 jours.</li>
<li><strong>Pro</strong> : 1 967 FCFA pour 30 jours.</li>
</ul>
<p>Les limites de chaque offre (taille maximale des fichiers, nombre de traitements mensuels, pages par fichier, crédits PDFly AI, fonctionnalités incluses) sont celles affichées sur la page <a href="/pricing">Tarifs</a> au moment de la souscription.</p>
</section>
<section class="pr-section">
<h2>3. Paiement par SasPay</h2>
<p>Les paiements sont opérés par notre prestataire <strong>SasPay</strong> : Mobile Money selon le pays et l'opérateur, ou carte bancaire. Les informations de paiement sont saisies sur les interfaces sécurisées de SasPay et ne sont jamais stockées par PDFly SmartFlow. Le montant applicable est affiché avant validation.</p>
</section>
<section class="pr-section">
<h2>4. Activation et vérification</h2>
<p>L'offre payante est activée uniquement après confirmation du paiement par SasPay (statut « SUCCESS ») vérifiée côté serveur et via les webhooks signés. Un paiement en attente, échoué ou annulé n'ouvre aucun droit. Aucun abonnement payant ne fait l'objet d'un prélèvement récurrent automatique : à l'issue des 30 jours, le compte revient au plan Free, sauf nouvelle souscription volontaire.</p>
</section>
<section class="pr-section">
<h2>5. Durée et quotas</h2>
<p>Chaque souscription est conclue pour une durée ferme de 30 jours. Les quotas de traitements et de crédits PDFly AI s'appliquent pendant la période d'abonnement (30 jours pour Starter et Pro ; mois en cours pour le plan Free) et ne sont pas reportés. Les fonctions annoncées mais non encore livrées (par exemple la protection par mot de passe) sont signalées « Bientôt disponible » et ne donnent pas lieu à un engagement de disponibilité immédiate.</p>
</section>
<section class="pr-section">
<h2>6. Rétractation et remboursement</h2>
<p>Le Service numérique étant fourni immédiatement après activation, l'utilisateur est invité à vérifier sa commande avant paiement. Les droits de rétractation et de remboursement applicables sont ceux prévus par la réglementation impérative dont relève l'exploitant. En cas de débit contesté, l'utilisateur peut contacter le support avec la référence de paiement.</p>
</section>
<section class="pr-section">
<h2>7. Obligations et résiliation</h2>
<p>L'utilisateur s'engage à fournir des informations exactes, à ne traiter que des documents qu'il est en droit d'utiliser, à ne pas contourner les quotas ou mesures de sécurité, et à ne pas utiliser le Service à des fins illicites. L'éditeur peut suspendre un compte en cas de fraude, d'abus ou de violation des présentes conditions. L'utilisateur peut supprimer ses documents et son compte à tout moment.</p>
</section>`,

  confidentialite: `
<section class="pr-section">
<h2>1. Responsable du traitement</h2>
<p>Le responsable du traitement des données collectées via PDFly SmartFlow est l'éditeur du Service. Ses coordonnées et, le cas échéant, celles de son délégué à la protection des données sont publiées dans les <a href="/legal/mentions-legales">mentions légales</a> ou communiquées via les canaux de support de l'application.</p>
</section>
<section class="pr-section">
<h2>2. Les fichiers PDF sont traités dans votre navigateur</h2>
<p>La majorité des outils (fusion, division, compression, rotation, suppression et organisation de pages, images vers PDF, filigrane, numérotation, signature visuelle) s'exécutent <strong>localement dans votre navigateur</strong>. Vos fichiers PDF ne sont alors pas téléversés sur nos serveurs : ils restent sur votre appareil pendant le traitement, puis le fichier résultant est téléchargé chez vous. Cette architecture limite au maximum la circulation de vos documents.</p>
<p>Lorsque vous utilisez des fonctionnalités connectées (historique, PDFly AI), seules les données nécessaires à la fonction demandée sont transmises : le texte que vous soumettez à PDFly AI, et les métadonnées d'historique que vous choisissez de conserver.</p>
</section>
<section class="pr-section">
<h2>3. Données collectées</h2>
<ul class="pr-list">
<li><strong>Compte</strong> : nom, adresse électronique, mot de passe stocké sous forme hachée, rôle, statut de vérification, dates de création et de connexion, jetons de session.</li>
<li><strong>Historique et contenus connectés</strong> : noms de fichiers, tailles, nombre de pages, type de traitement, statut, et texte transmis à PDFly AI.</li>
<li><strong>Paiements</strong> : identifiant de transaction SasPay, offre, montant, devise, pays, réseau, statut et référence. PDFly SmartFlow ne stocke jamais votre code Mobile Money ni votre numéro de carte.</li>
<li><strong>Données techniques</strong> : adresse IP, journaux de requêtes, identifiants de navigateur, événements de performance et d'usage.</li>
<li><strong>Cookies et identifiants publicitaires</strong> : voir la section 5 ci-dessous.</li>
</ul>
</section>
<section class="pr-section">
<h2>4. Finalités et bases légales</h2>
<ul class="pr-list">
<li>Fournir les outils, les comptes, l'historique et PDFly AI : exécution du contrat.</li>
<li>Vérifier les paiements auprès de SasPay et activer les offres : exécution du contrat.</li>
<li>Sécuriser le Service, prévenir la fraude et journaliser les actions administratives : intérêt légitime.</li>
<li>Respecter les obligations comptables et légales : obligation légale.</li>
<li>Mesurer l'audience et diffuser des annonces via Google AdSense : consentement et/ou intérêt légitime selon votre juridiction, avec les choix décrits ci-dessous.</li>
</ul>
</section>
<section class="pr-section">
<h2>5. Publicité Google AdSense, cookies et traceurs tiers</h2>
<p>Pour financer le Service, PDFly SmartFlow affiche des annonces susceptibles d'être diffusées par <strong>Google AdSense</strong> (Google LLC, 1600 Amphitheatre Parkway, Mountain View, CA 94043, États-Unis). Google et ses partenaires utilisent des cookies, notamment le cookie <strong>DART</strong> (ou des identifiants publicitaires similaires), pour diffuser des annonces adaptées à vos visites sur ce site et sur d'autres sites, mesurer les performances des campagnes, lutter contre la fraude et établir des statistiques d'audience.</p>
<p>Les données ainsi traitées par Google peuvent inclure votre adresse IP, des identifiants de cookies, des informations sur votre navigateur et vos pages visitées. Google peut combiner ces informations avec celles qu'il collecte sur d'autres sites. Ces traitements sont régis par la <a href="https://policies.google.com/privacy" target="_blank" rel="noopener">politique de confidentialité de Google</a> et par les <a href="https://policies.google.com/technologies/ads" target="_blank" rel="noopener">règles de Google en matière de publicité</a>.</p>
<p>Vous pouvez à tout moment :</p>
<ul class="pr-list">
<li>Désactiver la personnalisation des annonces Google dans les <a href="https://www.google.com/settings/ads" target="_blank" rel="noopener">paramètres d'annonces Google</a>.</li>
<li>Vous opposer aux cookies publicitaires tiers via les paramètres de votre navigateur ou les outils de votre plateforme (voir aussi <a href="https://www.aboutads.info/choices" target="_blank" rel="noopener">aboutads.info/choices</a> et, en Europe, <a href="https://www.youronlinechoices.eu/" target="_blank" rel="noopener">youronlinechoices.eu</a>).</li>
<li>Accepter, refuser ou personnaliser les cookies non essentiels via le bandeau de consentement affiché à la première visite.</li>
<li>Modifier votre choix à tout moment via le lien « Gérer mes cookies » en pied de page.</li>
</ul>
<p>Les scripts Google AdSense et Google Tag Manager ne sont chargés qu'après votre accord explicite : aucun traceur publicitaire ou de mesure n'est activé avant votre choix, et les signaux de consentement (Google Consent Mode) sont transmis aux services concernés.</p>
<p>Le refus des cookies publicitaires n'empêche pas l'utilisation des outils PDF ; des annonces non personnalisées peuvent alors rester affichées.</p>
<p>Le site utilise également <strong>Google Tag Manager</strong> (conteneur GTM-KTFGJDSH) pour charger et organiser des balises de mesure et de publicité. Le conteneur GTM lui-même ne diffuse pas d'annonces ; il charge les services configurés, notamment Google AdSense.</p>
</section>
<section class="pr-section">
<h2>6. Sous-traitants et destinataires</h2>
<ul class="pr-list">
<li><strong>Google AdSense / Google LLC</strong> : diffusion et mesure des annonces, cookies publicitaires.</li>
<li><strong>Google Tag Manager</strong> : gestion des balises de suivi et de publicité.</li>
<li><strong>SasPay</strong> : traitement des paiements Mobile Money et carte, webhooks de paiement.</li>
<li><strong>Supabase</strong> : authentification, base de données et stockage des données applicatives.</li>
<li><strong>Cloudflare</strong> : hébergement du site, réseau de distribution et sécurité.</li>
<li><strong>Fournisseur d'IA</strong> (si PDFly AI est activé) : le texte soumis est transmis au fournisseur de modèle configuré, uniquement pour répondre à la demande.</li>
</ul>
<p>Aucune donnée personnelle n'est vendue à des courtiers de données. Les données publicitaires sont traitées par Google en tant que responsable de traitement distinct pour ses propres finalités.</p>
</section>
<section class="pr-section">
<h2>7. Transferts hors de votre pays</h2>
<p>Certains prestataires (Google, Cloudflare, Supabase, SasPay selon les pays) peuvent traiter des données hors de votre pays de résidence. L'éditeur s'assure que des garanties appropriées (clauses contractuelles types, certifications, mesures de sécurité) encadrent ces transferts lorsque la réglementation l'exige.</p>
</section>
<section class="pr-section">
<h2>8. Durées de conservation</h2>
<ul class="pr-list">
<li>Documents traités localement : aucun fichier conservé sur le serveur pour les outils locaux.</li>
<li>Documents et historique connectés : conservés jusqu'à suppression par l'utilisateur ou suppression du compte.</li>
<li>Données de paiement : conservées le temps requis par les obligations comptables et la gestion des réclamations.</li>
<li>Journaux techniques et cookies : durées courtes, conformément aux finalités de sécurité, de mesure et de publicité.</li>
</ul>
</section>
<section class="pr-section">
<h2>9. Vos droits</h2>
<p>Conformément à la réglementation applicable (notamment le RGPD lorsque vous résidez dans l'Union européenne), vous disposez d'un droit d'accès, de rectification, d'effacement, de limitation, d'opposition, de portabilité et de retrait du consentement pour les cookies publicitaires. Vous pouvez supprimer vos documents et votre compte depuis votre espace, et exercer vos autres droits via les canaux de support. Une réclamation peut être introduite auprès de l'autorité de protection des données compétente.</p>
</section>
<section class="pr-section">
<h2>10. Sécurité et mineurs</h2>
<p>Les échanges sont chiffrés en HTTPS, les mots de passe sont hachés et les webhooks de paiement sont vérifiés par signature. Le Service n'est pas destiné aux personnes n'ayant pas l'âge légal requis pour consentir aux traitements de données dans leur juridiction. La présente politique peut être mise à jour ; la date de dernière mise à jour figure en bas de page.</p>
</section>`,
};

function legalPage(doc) {
  const label = LEGAL_DOCS[doc];
  const meta = LEGAL_META[doc] || { title: `${label} — PDFly SmartFlow`, description: `${label} du service PDFly SmartFlow.` };
  const body = LEGAL_HTML[doc] || "";
  const main = `
<div class="pr-page">
<h1>${esc(label)}</h1>
<p class="pr-lead">${esc(meta.description)}</p>
${body}
<p class="pr-muted" style="margin-top:28px">Dernière mise à jour : 31 décembre 2026.</p>
</div>`;

  return {
    status: 200,
    canonicalPath: `/legal/${doc}`,
    title: meta.title,
    description: meta.description,
    content: wrapHtml(main),
    jsonLd: [globalGraph()],
  };
}

function authPage(path, title, description, intro) {
  const isRegister = path === "/register";
  const main = `
<div class="pr-page">
<h1>${esc(title)}</h1>
<p class="pr-lead">${esc(intro)}</p>
<div class="pr-actions">${
    isRegister
      ? `<a class="pr-cta" href="/register">Créer un compte gratuit</a><a class="pr-btn" href="/login">Se connecter</a>`
      : `<a class="pr-cta" href="/login">Se connecter</a>${path === "/login" ? '<a class="pr-btn" href="/register">Créer un compte</a>' : ""}`
  }</div>
</div>`;

  return {
    status: 200,
    canonicalPath: path,
    title: `${title} — PDFly SmartFlow`,
    description,
    content: wrapHtml(main),
    jsonLd: [globalGraph()],
  };
}

function privatePage(path) {
  const main = `
<div class="pr-page">
<h1>Espace connecté PDFly SmartFlow</h1>
<p class="pr-lead">Cette page nécessite un compte PDFly. Connectez-vous pour accéder à votre tableau de bord, vos documents et PDFly AI.</p>
<p><a class="pr-cta" href="/login">Se connecter</a></p>
</div>`;

  return {
    status: 200,
    canonicalPath: path,
    title: "Espace connecté — PDFly SmartFlow",
    description: "Accédez à votre espace PDFly SmartFlow.",
    robots: "noindex, nofollow",
    content: wrapHtml(main),
    jsonLd: [],
  };
}

function notFoundPage() {
  const main = `
<div class="pr-page">
<h1>Page introuvable</h1>
<p class="pr-lead">La page que vous recherchez n'existe pas ou a été déplacée.</p>
<div class="pr-actions"><a class="pr-cta" href="/">Retour à l'accueil</a><a class="pr-btn" href="/tools">Voir les outils PDF</a></div>
</div>`;

  return {
    status: 404,
    canonicalPath: null,
    title: "Page introuvable — PDFly SmartFlow",
    description: "La page demandée est introuvable sur PDFly SmartFlow.",
    robots: "noindex, follow",
    content: wrapHtml(main),
    jsonLd: [],
  };
}

/**
 * Retourne la description prérendue d'une route (ou une page 404).
 * @param {string} rawPath
 */
export function getPrerenderPage(rawPath) {
  let path = rawPath || "/";
  try {
    path = decodeURIComponent(path);
  } catch {
    /* chemin mal encodé : traité tel quel */
  }
  if (path.length > 1 && path.endsWith("/")) path = path.replace(/\/+$/, "");

  if (path === "/") return homePage();
  if (path === "/tools") return toolsPage();
  if (path.startsWith("/tools/")) {
    const tool = TOOL_MAP[path.slice("/tools/".length)];
    return tool ? toolPage(tool) : notFoundPage();
  }
  if (path === "/pricing") return pricingPage();
  if (path === "/ai") return aiPage();
  if (path === "/legal") return legalPage("mentions-legales");
  if (path.startsWith("/legal/")) {
    const doc = path.slice("/legal/".length);
    return doc in LEGAL_DOCS ? legalPage(doc) : notFoundPage();
  }
  if (path === "/login") {
    return authPage(
      "/login",
      "Connexion",
      "Connectez-vous à votre compte PDFly SmartFlow pour retrouver vos documents et utiliser PDFly AI.",
      "Accédez à votre espace PDFly SmartFlow avec votre adresse e-mail et votre mot de passe.",
    );
  }
  if (path === "/register") {
    return authPage(
      "/register",
      "Créer un compte gratuit",
      "Créez votre compte PDFly SmartFlow gratuit (0 FCFA) et utilisez les outils PDF en ligne.",
      "Le plan Free est à 0 FCFA, sans carte bancaire : outils PDF essentiels, 25 Mo par fichier et 5 crédits PDFly AI.",
    );
  }
  if (path === "/forgot-password") {
    return authPage(
      "/forgot-password",
      "Mot de passe oublié",
      "Réinitialisez le mot de passe de votre compte PDFly SmartFlow.",
      "Indiquez votre adresse e-mail pour recevoir un lien de réinitialisation de votre mot de passe PDFly SmartFlow.",
    );
  }
  if (
    path === "/dashboard" ||
    path === "/documents" ||
    path === "/templates" ||
    path === "/verify-otp" ||
    path === "/reset-password" ||
    path === "/ThankYou" ||
    path.startsWith("/admin") ||
    path.startsWith("/payment") ||
    path.startsWith("/auth/")
  ) {
    return privatePage(path);
  }
  return notFoundPage();
}

/**
 * Injecte le contenu prérendu, les balises SEO et les données structurées dans le template HTML de la SPA.
 * @param {string} templateHtml
 * @param {ReturnType<typeof getPrerenderPage>} page
 * @param {string} requestOrigin
 */
export function renderPrerenderedHtml(templateHtml, page) {
  const canonical = page.canonicalPath ? `${SITE_URL}${page.canonicalPath}` : `${SITE_URL}/`;
  const ogImage = `${SITE_URL}/og-image.png`;

  let html = templateHtml;
  html = html.replace(/<title>[\s\S]*?<\/title>/i, () => `<title>${esc(page.title)}</title>`);
  html = html.replace(
    /<meta\s+name="description"[\s\S]*?\/>/i,
    () => `<meta name="description" content="${esc(page.description)}" />`,
  );

  const headTags = [
    `<link rel="canonical" href="${esc(canonical)}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="${esc(SITE_NAME)}" />`,
    `<meta property="og:locale" content="fr_FR" />`,
    `<meta property="og:title" content="${esc(page.title)}" />`,
    `<meta property="og:description" content="${esc(page.description)}" />`,
    `<meta property="og:url" content="${esc(canonical)}" />`,
    `<meta property="og:image" content="${esc(ogImage)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${esc(page.title)}" />`,
    `<meta name="twitter:description" content="${esc(page.description)}" />`,
    `<meta name="twitter:image" content="${esc(ogImage)}" />`,
    page.robots ? `<meta name="robots" content="${esc(page.robots)}" />` : "",
    ...page.jsonLd.map(jsonLdScript),
    `<style id="pdfly-prerender-style">${CSS}</style>`,
  ]
    .filter(Boolean)
    .join("\n    ");

  html = html.replace(/<\/head>/i, () => `    ${headTags}\n  </head>`);

  const rootMarker = /<div id="root">\s*<\/div>/i;
  if (rootMarker.test(html)) {
    html = html.replace(rootMarker, () => `<div id="root">${page.content}</div>`);
  } else {
    html = html.replace(/<\/body>/i, () => `<div id="root">${page.content}</div></body>`);
  }

  return html;
}
