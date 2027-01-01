import type { ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, FileText, Scale, ShieldCheck } from "lucide-react";
import { Alert, Button, PageHeader } from "@/components/ui";
import { cn } from "@/lib/utils";

type LegalDocId = "mentions-legales" | "cgv" | "confidentialite";

const DOCS: Array<{ id: LegalDocId; label: string; icon: typeof FileText }> = [
  { id: "mentions-legales", label: "Mentions légales", icon: FileText },
  { id: "cgv", label: "Conditions générales de vente", icon: Scale },
  { id: "confidentialite", label: "Politique de confidentialité", icon: ShieldCheck },
];

function H2({ children }: { children: ReactNode }) {
  return <h2 className="mt-8 text-xl font-extrabold tracking-[-0.02em] first:mt-0">{children}</h2>;
}

function P({ children }: { children: ReactNode }) {
  return <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{children}</p>;
}

function UL({ items }: { items: ReactNode[] }) {
  return (
    <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed text-muted-foreground">
      {items.map((item, index) => (
        <li key={index}>{item}</li>
      ))}
    </ul>
  );
}

function LegalNotice() {
  return (
    <Alert variant="info" title="Informations légales du service">
      Ce texte décrit le fonctionnement réel de PDFly SmartFlow et de ses sous-traitants (hébergement, stockage, SasPay, Google AdSense, fournisseur IA le cas échéant). Les informations d'identification de l'éditeur (raison sociale, forme juridique, siège, immatriculation, numéro fiscal, contact) sont celles communiquées par l'exploitant et doivent rester exactes et à jour.
    </Alert>
  );
}

function MentionsLegales() {
  return (
    <>
      <LegalNotice />
      <div className="mt-8">
        <H2>1. Éditeur du service</H2>
        <P>
          Le service PDFly Flow (ci-après « le Service ») est un outil en ligne de traitement de documents PDF et d'analyse assistée par intelligence artificielle. Il est édité et exploité par l'éditeur du Service, dont les coordonnées légales complètes (dénomination, forme juridique, capital, siège social, immatriculation, numéro d'identification fiscale, adresse électronique de contact) doivent être publiées sur cette page par l'exploitant avant l'ouverture commerciale du Service.
        </P>
        <P>
          Directeur de la publication : le représentant légal de l'éditeur. Hébergeur : l'exploitant du Service ou le prestataire d'hébergement désigné par lui ; les coordonnées de l'hébergeur doivent être ajoutées ici par l'exploitant.
        </P>

        <H2>2. Objet du Service</H2>
        <P>
          PDFly Flow met à disposition des outils de traitement de fichiers PDF exécutés localement dans votre navigateur (fusion, division, compression, rotation, suppression et réorganisation de pages, conversion d'images en PDF, conversion PDF en images, filigrane, numérotation, signature visuelle par image PNG) ainsi que des fonctionnalités d'analyse de documents (« PDFly AI » : résumé, extraction, traduction, comparaison, suggestion de nom, questions-réponses). La protection par mot de passe, annoncée dans le catalogue, n'est pas encore disponible et est signalée « Bientôt disponible » ; aucun résultat factice n'est généré.
        </P>

        <H2>3. Accès au Service</H2>
        <P>
          L'accès aux outils nécessite la création d'un compte avec une adresse électronique valide. Le plan Free est accessible sans frais. Les plans Starter et Pro sont accessibles par paiement en ligne pour une durée de 30 jours. L'accès à la console d'administration est strictement réservé aux comptes disposant du rôle administrateur.
        </P>

        <H2>4. Propriété intellectuelle</H2>
        <P>
          La structure, les textes, les interfaces, le code logiciel et les éléments graphiques du Service sont protégés par le droit de la propriété intellectuelle. Les documents téléversés par les utilisateurs restent leur propriété exclusive ; l'éditeur ne revendique aucun droit de propriété sur ces contenus et ne les utilise que pour fournir le Service demandé.
        </P>

        <H2>5. Responsabilité</H2>
        <P>
          L'éditeur met en œuvre des moyens raisonnables pour assurer la disponibilité et la sécurité du Service, sans garantie d'absence totale d'erreur ou d'interruption. Les résultats produits par les outils et par PDFly AI (notamment les résumés, extractions, traductions et suggestions) peuvent comporter des inexactitudes et doivent être vérifiés par l'utilisateur avant tout usage important. La signature proposée est une signature visuelle par image et ne constitue pas une signature électronique certifiée au sens des réglementations applicables.
        </P>

        <H2>6. Signalement et contact</H2>
        <P>
          Pour toute question, réclamation ou demande relative au Service, l'utilisateur peut utiliser les coordonnées de contact publiées par l'exploitant sur cette page ou les canaux de support indiqués dans son espace client.
        </P>

        <H2>7. Droit applicable</H2>
        <P>
          Le droit applicable et la juridiction compétente sont ceux désignés par l'exploitant conformément à son établissement, dans le respect des règles impératives protégeant les consommateurs.
        </P>
      </div>
    </>
  );
}

function Cgv() {
  return (
    <>
      <LegalNotice />
      <div className="mt-8">
        <H2>1. Champ d'application</H2>
        <P>
          Les présentes conditions générales de vente régissent la souscription aux offres payantes Starter et Pro du Service PDFly Flow. Toute souscription implique leur acceptation sans réserve. L'utilisation gratuite du plan Free est régie par les mêmes principes dans la mesure applicable.
        </P>

        <H2>2. Offres et tarifs</H2>
        <P>Les offres proposées sont les suivantes, en Francs CFA (XOF) :</P>
        <UL
          items={[
            <><strong className="text-foreground">Free</strong> : 0 FCFA, sans limite de durée, sans carte bancaire requise.</>,
            <><strong className="text-foreground">Starter</strong> : 1 304 FCFA pour 30 jours.</>,
            <><strong className="text-foreground">Pro</strong> : 1 967 FCFA pour 30 jours.</>,
          ]}
        />
        <P>
          Les limites applicables à chaque offre (taille maximale des fichiers, nombre de traitements, nombre de pages par fichier, crédits PDFly AI, fonctionnalités incluses) sont celles affichées sur la page Tarifs au moment de la souscription. Les quotas de traitements et de crédits PDFly AI s'appliquent pendant la période d'abonnement (30 jours pour Starter et Pro ; mois en cours pour le plan Free) et ne sont pas reportés. La fonction « Protéger PDF », mentionnée dans le catalogue, n'est pas encore livrée et est signalée « Bientôt disponible ».
        </P>

        <H2>3. Paiement</H2>
        <P>
          Les paiements sont opérés par notre prestataire de paiement SasPay. Selon votre pays et votre opérateur, vous pouvez régler par Mobile Money ou par carte bancaire. Les informations de paiement (code Mobile Money, numéro de carte) sont saisies exclusivement sur les interfaces sécurisées de SasPay et ne sont jamais stockées par PDFly Flow. Le montant débité par carte peut être converti par SasPay selon les règles de votre émetteur ; le montant applicable est affiché avant validation.
        </P>
        <P>
          Aucun abonnement payant ne fait l'objet d'un prélèvement récurrent automatique. À l'expiration de la période de 30 jours, le compte revient automatiquement au plan Free, sans nouveau débit, sauf nouvelle souscription volontaire de votre part.
        </P>

        <H2>4. Activation et vérification du paiement</H2>
        <P>
          L'offre payante est activée uniquement après confirmation du paiement par SasPay (statut de vérification « SUCCESS ») auprès de l'API SasPay. Un paiement en attente, échoué ou annulé n'ouvre droit à aucune activation payante. En cas d'échec ou d'annulation, aucun montant n'est prélevé par PDFly Flow ; si un débit devait apparaître malgré tout, il convient de contacter le support avec la référence du paiement.
        </P>

        <H2>5. Durée, expiration et renouvellement</H2>
        <P>
          Chaque souscription Starter ou Pro est conclue pour une durée ferme de 30 jours à compter de son activation. À son terme, les droits associés expirent automatiquement et le compte retrouve les limites du plan Free. Les quotas de traitements et de crédits IA s'appliquent pendant la période d'abonnement (30 jours pour Starter et Pro ; mois en cours pour le plan Free) et ne sont pas reportés.
        </P>

        <H2>6. Droit de rétractation et remboursement</H2>
        <P>
          Le Service numérique étant fourni immédiatement après l'activation, l'utilisateur est invité à vérifier sa commande avant paiement. Les conditions de rétractation et de remboursement applicables aux consommateurs sont celles prévues par la réglementation impérative dont relève l'exploitant ; l'exploitant doit compléter cette clause avec sa politique de remboursement effective avant mise en production.
        </P>

        <H2>7. Obligations de l'utilisateur</H2>
        <UL
          items={[
            "Fournir des informations exactes lors de la création du compte et maintenir la confidentialité de ses identifiants.",
            "Ne téléverser que des documents qu'il est en droit de traiter et ne pas porter atteinte aux droits de tiers.",
            "Ne pas contourner les limites techniques, quotas ou dispositifs de sécurité du Service.",
            "Ne pas utiliser le Service à des fins illicites, frauduleuses ou malveillantes (notamment la diffusion de logiciels malveillants ou de contenus illégaux).",
          ]}
        />

        <H2>8. Suspension et résiliation</H2>
        <P>
          L'éditeur peut suspendre ou résilier un compte en cas de violation des présentes conditions, d'utilisation abusive, de fraude ou de non-respect de la réglementation. L'utilisateur peut supprimer ses documents à tout moment depuis son espace.
        </P>

        <H2>9. Service client et médiation</H2>
        <P>
          Les coordonnées du service client et, le cas échéant, les modalités de recours ou de médiation à la consommation doivent être publiées ici par l'exploitant.
        </P>

        <H2>10. Droit applicable et litiges</H2>
        <P>
          Les présentes conditions sont soumises au droit désigné par l'exploitant, sans priver le consommateur de la protection des dispositions impératives de son lieu de résidence habituelle. En cas de différend, une solution amiable sera recherchée en priorité avant toute action judiciaire.
        </P>
      </div>
    </>
  );
}

function Confidentialite() {
  return (
    <>
      <LegalNotice />
      <div className="mt-8">
        <H2>1. Responsable du traitement</H2>
        <P>
          Le responsable du traitement des données personnelles collectées via PDFly Flow est l'éditeur du Service. Ses coordonnées complètes et, le cas échéant, les coordonnées de son délégué à la protection des données doivent être précisées ici par l'exploitant.
        </P>

        <H2>2. Données collectées</H2>
        <UL
          items={[
            <><strong className="text-foreground">Compte</strong> : nom complet, adresse électronique, mot de passe stocké sous forme de condensat bcrypt, rôle, statut de vérification de l'adresse électronique, dates de création et de dernière connexion, jetons de session et de réinitialisation stockés sous forme de condensat.</>,
            <><strong className="text-foreground">Documents et contenus</strong> : fichiers téléversés, options de traitement, documents résultants, noms de fichiers, tailles, nombre de pages, statut de traitement, messages d'erreur techniques et — pour PDFly AI — texte extrait des documents traités et résultats générés.</>,
            <><strong className="text-foreground">Paiements</strong> : identifiant de paiement SasPay, offre souscrite, montant, devise, pays, réseau de paiement, numéro de téléphone fourni, statut, référence, motif d'échec éventuel et empreinte de l'identifiant de transaction. PDFly Flow ne stocke jamais votre code Mobile Money ni votre numéro de carte bancaire.</>,
            <><strong className="text-foreground">Journal d'activité et données techniques</strong> : actions effectuées (connexion, traitement, paiement, modification de plan…), adresse IP, horodatage, identifiants techniques et journaux serveur (requêtes HTTP, identifiant de requête, code de statut, durée).</>,
            <><strong className="text-foreground">Notifications</strong> : messages internes relatifs à vos traitements, paiements et modifications de compte.</>,
          ]}
        />

        <H2>3. Finalités et bases légales</H2>
        <UL
          items={[
            "Fournir le Service (création de compte, traitement des documents, PDFly AI, téléchargement des résultats) : exécution du contrat.",
            "Gérer les abonnements, vérifier les paiements auprès de SasPay et activer les offres : exécution du contrat.",
            "Sécuriser le Service, prévenir la fraude et les abus, journaliser les activités administratives : intérêt légitime.",
            "Conserver les preuves de paiement et respecter les obligations comptables et légales : obligation légale.",
            "Envoyer des emails transactionnels (vérification d'adresse, réinitialisation de mot de passe, notifications de compte) : exécution du contrat.",
            "Mesurer l'audience et diffuser des annonces via Google AdSense et Google Tag Manager : consentement et/ou intérêt légitime selon votre juridiction, avec possibilité de refus des cookies publicitaires.",
          ]}
        />
        <P>
          PDFly SmartFlow n'a pas pour activité de vendre ou louer vos données personnelles. Le Service peut toutefois afficher des annonces via la régie publicitaire Google AdSense afin de le financer. Dans ce cadre, Google et ses partenaires peuvent utiliser des cookies, notamment le cookie DART, pour diffuser des annonces personnalisées en fonction de vos visites sur ce site et d'autres sites. Vous pouvez désactiver la publicité personnalisée dans les paramètres d'annonces Google (<a href="https://www.google.com/settings/ads" target="_blank" rel="noreferrer">www.google.com/settings/ads</a>) et consulter les règles de confidentialité de Google (<a href="https://policies.google.com/privacy" target="_blank" rel="noreferrer">policies.google.com/privacy</a>).
        </P>

        <H2>4. Hébergement et sécurité</H2>
        <P>
          Les fichiers sont stockés dans un espace privé (stockage compatible S3 ou stockage local en développement) et ne sont accessibles que via des URLs signées à durée limitée ou des jetons signés HMAC. Les échanges avec le Service sont destinés à être servis en HTTPS en production. Les mots de passe sont hachés, les jetons de session et de réinitialisation ne sont conservés que sous forme de condensat, et les webhooks SasPay sont vérifiés par signature HMAC et rejetés au-delà de 300 secondes.
        </P>

        <H2>5. Sous-traitants et destinataires</H2>
        <UL
          items={[
            <><strong className="text-foreground">SasPay</strong> : traitement des paiements Mobile Money et carte bancaire, et envoi des notifications de paiement (webhooks) à PDFly Flow.</>,
            <><strong className="text-foreground">Hébergeur et fournisseur de stockage</strong> : hébergement de l'application, de la base de données PostgreSQL, de Redis et du stockage objet.</>,
            <><strong className="text-foreground">Fournisseur de modèle d'intelligence artificielle</strong> : lorsque PDFly AI est activé, le texte extrait de vos documents (et, pour le chat, votre question) est transmis via une API compatible OpenAI au fournisseur configuré par l'exploitant, uniquement pour répondre à votre demande. Le fournisseur et sa localisation doivent être précisés ici par l'exploitant.</>,
            <><strong className="text-foreground">Google AdSense / Google LLC</strong> : régie publicitaire susceptible de diffuser des annonces sur le Service. Google peut collecter des identifiants publicitaires, des cookies (dont le cookie DART), l'adresse IP et des données de navigation pour mesurer la diffusion des annonces, lutter contre la fraude et proposer des annonces personnalisées ou non personnalisées, conformément à sa propre politique de confidentialité.</>,
            <><strong className="text-foreground">Google Tag Manager</strong> : conteneur de gestion de balises utilisé pour charger et organiser des scripts de mesure et de publicité (dont Google AdSense). Aucune donnée publicitaire n'est transmise à Google par le conteneur lui-même sans les balises configurées.</>,
            <><strong className="text-foreground">Google Connexion</strong> : uniquement si la connexion Google est activée et utilisée, pour vérifier votre identité au moyen d'un jeton OpenID Connect.</>,
            <><strong className="text-foreground">Messagerie électronique</strong> : pour l'envoi des emails transactionnels.</>,
          ]}
        />

        <H2>6. Transferts hors du pays de résidence</H2>
        <P>
          Certains sous-traitants (hébergement, paiement, IA) peuvent traiter des données en dehors du pays de l'utilisateur. L'exploitant doit s'assurer que des garanties appropriées encadrent ces transferts et compléter cette section en conséquence.
        </P>

        <H2>7. Durées de conservation</H2>
        <UL
          items={[
            "Documents et fichiers associés : conservés jusqu'à leur suppression par l'utilisateur (suppression définitive des fichiers sources et du résultat) ou la suppression du compte.",
            "Compte : conservé pendant la durée d'utilisation du Service, puis supprimé ou anonymisé sur demande, sous réserve des obligations légales.",
            "Paiements et abonnements : conservés pendant la durée nécessaire à la preuve comptable et au traitement des réclamations.",
            "Journal d'activité : conservé pour la sécurité et l'audit, pendant une durée définie par l'exploitant.",
            "Jetons de vérification et de réinitialisation : à durée de vie courte (10 minutes à 1 heure) et invalidés après usage.",
          ]}
        />

        <H2>8. Vos droits</H2>
        <P>
          Conformément à la réglementation applicable, vous disposez notamment d'un droit d'accès, de rectification, d'effacement, de limitation, d'opposition et de portabilité de vos données. Vous pouvez exercer ces droits en contactant l'exploitant aux coordonnées publiées ci-dessus, ou supprimer vous-même vos documents depuis votre espace. Vous pouvez également introduire une réclamation auprès de l'autorité de protection des données compétente.
        </P>

        <H2>9. Cookies et stockage local</H2>
        <P>
          PDFly SmartFlow utilise un cookie de session strictement nécessaire (jeton de rafraîchissement <code>pdfly_refresh</code>, <code>HttpOnly</code>, <code>SameSite=Lax</code>, limité au chemin d'authentification) et conserve le jeton d'accès en mémoire dans votre navigateur. Vos fichiers PDF sont traités localement dans votre navigateur et ne sont pas stockés sur nos serveurs dans le cadre des outils gratuits.
        </P>
        <P>
          Le Service peut charger Google AdSense et Google Tag Manager, uniquement après votre accord explicite donné via le bandeau de consentement (Accepter, Refuser ou Personnaliser). Aucun script publicitaire ou de mesure n'est chargé avant votre choix. Ces services peuvent déposer des cookies publicitaires et de mesure (y compris le cookie <code>IDE</code>/<code>DART</code> chez Google) et collecter des identifiants, l'adresse IP et des données de navigation pour diffuser et mesurer des annonces, établir des statistiques d'audience et prévenir la fraude. Ces cookies sont soumis à la politique de confidentialité de Google. Vous pouvez modifier votre choix à tout moment via le lien « Gérer mes cookies » en pied de page, refuser ou retirer les cookies via les paramètres de votre navigateur, et désactiver la personnalisation des annonces sur <a href="https://www.google.com/settings/ads" target="_blank" rel="noreferrer">google.com/settings/ads</a>. Le refus des cookies publicitaires n'empêche pas l'utilisation des outils PDF.
        </P>
        <P>
          Si la connexion Google est activée, le script Google Identity peut être chargé à votre initiative sur les pages de connexion.
        </P>

        <H2>10. Mineurs</H2>
        <P>
          Le Service n'est pas destiné aux personnes mineures non émancipées. L'exploitant doit préciser l'âge minimum applicable selon sa juridiction.
        </P>
      </div>
    </>
  );
}

function renderDoc(doc: LegalDocId) {
  switch (doc) {
    case "mentions-legales":
      return <MentionsLegales />;
    case "cgv":
      return <Cgv />;
    case "confidentialite":
      return <Confidentialite />;
  }
}

export default function LegalPage() {
  const { doc } = useParams<{ doc: string }>();
  const current = DOCS.find((d) => d.id === doc);

  if (!current) {
    return (
      <div className="page-container py-16 text-center">
        <h1 className="text-2xl font-extrabold">Document introuvable</h1>
        <p className="mt-2 text-sm text-muted-foreground">Ce document légal n'existe pas.</p>
        <div className="mt-6 flex justify-center gap-2">
          {DOCS.map((d) => (
            <Button key={d.id} variant="secondary" size="sm" asChild>
              <Link to={`/legal/${d.id}`}>{d.label}</Link>
            </Button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="page-container py-8 sm:py-10">
      <Link to="/" className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Retour à l'accueil
      </Link>
      <div className="mt-5">
        <PageHeader eyebrow="Informations légales" title={current.label} description="Dernière mise à jour : décembre 2026 · Version applicable au Service PDFly Flow." />
      </div>

      <div className="mt-6 flex flex-wrap gap-2 border-b border-border pb-5">
        {DOCS.map((d) => {
          const Icon = d.icon;
          return (
            <Link
              key={d.id}
              to={`/legal/${d.id}`}
              className={cn(
                "inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-sm font-medium transition-colors",
                d.id === current.id ? "border-[#57d2ee] bg-accent text-foreground" : "border-border text-muted-foreground hover:bg-secondary hover:text-foreground",
              )}
            >
              <Icon className="size-4" /> {d.label}
            </Link>
          );
        })}
      </div>

      <article className="mt-7 max-w-3xl rounded-lg border border-border bg-white p-6 sm:p-9">{renderDoc(current.id)}</article>
    </div>
  );
}
