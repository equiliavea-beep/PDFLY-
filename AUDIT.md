# Audit de la référence « PDFly SmartFlow Premium » et remédiations

> Date : décembre 2026 · Périmètre : application Base44 d'origine (analyse statique des fichiers fournis :
> `index html.txt` et bundles de l'application déployée) — aucune modification n'a été apportée aux artefacts de référence.
> Ce document décrit ce que faisait la référence, ce qui était factice ou dangereux, et ce que la reconstruction
> indépendante `PDFly Flow` a corrigé, remplacé ou volontairement laissé en retrait.

---

## 1. Méthode

1. **Audit de la référence** : lecture du code client (pages, composants, routes), des appels de fonctions serveur,
   des textes légaux, de la grille tarifaire et des outils déclarés ; consultation de la documentation publique
   SasPay (OpenAPI + webhooks) pour valider les contrats d'API réellement utilisables.
2. **Reconstruction indépendante** dans ce dépôt (React + NestJS + Prisma + PostgreSQL + Redis/BullMQ + S3 + SasPay),
   sans aucune dépendance Base44 (aucun SDK, aucune fonction `base44`, aucun secret embarqué).
3. **Vérification** : compilation TypeScript stricte, build frontend, tests unitaires Vitest (108 tests), validation Prisma.
4. **Documentation honnête** de ce qui reste non implémenté ou non testé en conditions réelles.

---

## 2. Constat sur l'application de référence

### 2.1 Architecture

- Application **Base44** : le frontend (React/Vite) appelait des fonctions serveur hébergées par la plateforme
  et un SDK propriétaire pour l'authentification et la base de données.
- Seules **trois fonctions serveur métier** existaient dans la référence :
  `saspayCheckout`, `saspayVerify` et `setUserPlan`.
- Le reste de la logique (droits par plan, accès admin, quotas) était appliqué **côté client**, donc contournable.

### 2.2 Constats critiques (fake data, sécurité, honnêteté)

| # | Constat dans la référence | Risque | Remédiation dans PDFly Flow |
| --- | --- | --- | --- |
| C1 | **Dépendance totale à Base44** (SDK, entités, fonctions hébergées) | Verrouillage fournisseur, données hors de votre infrastructure | Stack 100 % autonome : React/Vite, API NestJS, PostgreSQL/Prisma, stockage S3 privé, aucun appel Base44 |
| C2 | **Contrôles admin côté client** (`user.role === 'admin'` dans l'UI) | Escalade de privilèges triviale via l'API | `AdminGuard` global côté serveur + `@AdminOnly()` sur toutes les routes `/admin/*` ; refus 403 sinon |
| C3 | **Droits/quotas par plan appliqués côté client** | Contournement des limites (taille, pages, traitements, crédits AI) | `EntitlementsService` centralisé, vérifié côté serveur à chaque requête (upload, création de job, IA, téléchargement) |
| C4 | **Fonctions SasPay incomplètes / non fiables** : pas de vérification systématique du statut réel avant activation, pas de contrôle de montant, pas de gestion d'idempotence/webhook | Abonnements activés sans paiement réel, double activation, rejeu | Checkout avec `Idempotency-Key`, vérification obligatoire `GET /payments/{id}/verify/` = `SUCCESS`, contrôle du montant, activation atomique conditionnelle, webhooks signés + anti-rejeu |
| C5 | **Données financières / statistiques factices** dans l'admin (graphiques et revenus simulés) | Décisions erronées, tromperie | Console admin alimentée **uniquement** par la base réelle (paiements, abonnements, documents, journal d'activité) ; aucune valeur inventée ; graphiques Recharts sur données serveur |
| C6 | **Journal d'activité sans producteur** : l'écran existait mais aucune action serveur n'alimentait la table | Audit trail incomplet | Service `ActivityService` appelé par les actions sensibles (auth, traitements, paiements, IA, actions admin) et stocké en base |
| C7 | **Notifications jamais produites** (pas de producteur serveur) | Fonctionnalité morte | `NotificationsService` : notification à la fin d'un traitement, à l'activation d'un paiement, etc. |
| C8 | **Textes légaux avec variables `{{...}}` non remplacées** (mentions légales, CGV, confidentialité) | Non-conformité, pages inachevées | Textes rédigés et rendus proprement, avec les prix réels (1 304 / 1 967 FCFA) ; les seules informations dépendant de l'exploitant (identité, hébergeur, RCCM…) sont explicitement marquées « À compléter » (voir `docs/COMPLIANCE.md`) |
| C9 | **Gestion des fichiers probablement publique ou liée au stockage Base44** | Fuite de documents | Stockage privé (S3/MinIO ou local), URLs signées à durée limitée, contrôle de propriété par préfixe utilisateur |
| C10 | **Absence de vérification d'email robuste / mots de passe** (selon le fournisseur Base44) | Comptes frauduleux | Auth maison : bcrypt, OTP email 6 chiffres (10 min), JWT court + refresh token rotatif en cookie `HttpOnly`, Google OAuth optionnel |
| C11 | **Aucun test automatisé** identifié | Régressions silencieuses | 108 tests unitaires Vitest (dont moteur PDF réel) + 11 scénarios E2E Playwright + CI GitHub Actions |
| C12 | **Aucune documentation exploitable** (ni installation, ni admin, ni conformité) | Dépendance à l'éditeur | `README.md`, `docs/*`, `AUDIT.md`, `FEATURES_MATRIX.md` |

### 2.3 Ce qui a été **conservé** de la référence (exigence métier)

- **Grille tarifaire exacte** : Free 0 FCFA, Starter 1 304 FCFA / 30 jours, Pro 1 967 FCFA / 30 jours (`packages/shared/src/plans.ts`, vérifié par test).
- **Limites exactes par plan** : voir tableau dans `README.md` et `tests/unit/plans-entitlements.test.ts`.
- **Catalogue des 12 outils** et leur plan requis.
- **Parcours produit** : accueil, outils, tarifs, authentification, tableau de bord, documents, modèles, PDFly AI, pages légales, console admin.
- **Prestataire de paiement** : SasPay (Mobile Money + carte bancaire).
- **Style visuel** de référence (inspiration Goodnotes) : fond blanc, CTA `#57d2ee`, liens inline `#0299e0`, rayons 10 px, bordures fines sans ombres, largeur max 1200 px, typographie négative sur les titres.

### 2.4 Ce qui a été **volontairement écarté ou signalé**

- **`index html.txt`** (référence admin) : conservé intact dans le dépôt, jamais exécuté ni copié.
- **Fonctionnalités commerciales annoncées dans la référence mais non spécifiées techniquement** :
  PDF → Image, protection par mot de passe, OCR, éditeur PDF, intégrations cloud (Drive/Dropbox/OneDrive),
  workflows visuels, traitement par lot avancé, formulaires. Elles ne sont **pas simulées** : les deux outils
  concernés (`pdf-to-images`, `protect`) sont marqués `implemented: false` dans le catalogue et affichés
  « Bientôt » avec un message clair, sans bouton mort.
- **Copie marketing des offres** : les listes `features` de `plans.ts` reprennent la copie de la référence
  (elles mentionnent OCR, PDF Editor, intégrations cloud…). **Point d'attention** : ces mentions doivent soit
  être implémentées, soit être retirées avant mise en production (voir §4).

---

## 3. Remédiations structurantes apportées

| Domaine | Implémentation |
| --- | --- |
| Authentification | Inscription + OTP email, connexion, refresh token rotatif, déconnexion, mot de passe oublié/réinitialisation, Google OAuth optionnel, providers exposés dynamiquement |
| Autorisations | `JwtAuthGuard` global + `@Public()`, `AdminGuard` + `@AdminOnly()`, vérification de propriété des documents/paiements |
| Entitlements | `EntitlementsService` : plan effectif (abonnement actif non expiré), limites, quotas mensuels (traitements et crédits IA comptés en base sur le mois UTC), expiration |
| Moteur PDF | Bibliothèque réelle `@pdfly/pdf-engine` (pdf-lib) sans appel externe ; 10 outils sur 12 réellement implémentés ; tests avec génération de vrais PDF |
| File de traitement | `@pdfly/runner` partagé entre mode inline (sans Redis) et worker BullMQ ; reprise d'échec, statut `pending/processing/completed/failed` |
| Stockage | S3/MinIO présigné (`S3_ENDPOINT` interne + `S3_PUBLIC_ENDPOINT` navigateur) ou stockage local signé HMAC pour le développement ; bucket privé |
| Paiements | Client SasPay conforme à l'OpenAPI (§ `docs/SASPAY.md`) ; états `pending/success/failed/cancelled` ; webhook vérifié sur corps brut, tolérance 300 s, anti-rejeu, revérification obligatoire avant activation |
| Console admin | Statistiques réelles, utilisateurs, changement de plan/role, journal d'activité, paiements, exports CSV réellement générés depuis la base |
| Conformité | Pages légales rédigées (sans `{{placeholders}}`), registre des traitements, sous-traitants, durées de conservation, droits des personnes et procédure de suppression sur demande (pas d'auto-suppression en libre-service) documentés dans `docs/COMPLIANCE.md` |
| Exploitation | Docker Compose de production, Dockerfiles multi-étages, Nginx, healthcheck, CI, scripts de sauvegarde/restauration |

---

## 4. Écarts résiduels et risques à arbitrer avant mise en production

| Écart | État | Recommandation |
| --- | --- | --- |
| Outils `pdf-to-images` et `protect` | Non implémentés, signalés « Bientôt » | Implémenter dans une phase dédiée (rendu via pdfjs + canvas/Playwright ou bibliothèque de chiffrement PDF) ou retirer du catalogue |
| OCR, éditeur PDF, intégrations cloud, workflows, batch avancé, formulaires | Non implémentés | Idem : arbitrer entre développement et retrait des mentions dans `plans.ts` et la FAQ |
| Copie marketing des plans (`PLANS[].features`) | Reprise à l'identique de la référence | Aligner les listes sur ce qui est réellement livré avant lancement commercial |
| Tests d'intégration runtime (PostgreSQL, Redis, API démarrée) | Non exécutés faute de services dans l'environnement de développement | Lancer `docs/TESTS.md` §4 sur un poste ou une CI disposant de PostgreSQL |
| Docker Compose | Fichiers fournis, non construits localement (pas de Docker) | `docker compose up --build` et valider `/api/v1/health` |
| SasPay live | Intégration codée et testée unitairement (signature, montants), pas d'appel réel effectué (clé non persistée dans le dépôt) | Recette sandbox puis live avec vos clés dans `.env` (voir `docs/SASPAY.md` §8) |
| PDFly AI | Appel compatible OpenAI codé, non exécuté sans clé | Renseigner `AI_API_KEY` et tester chaque fonctionnalité |
| Emails transactionnels | Driver `console` testé, SMTP non testé contre un vrai serveur | Configurer SMTP ou un fournisseur (Postmark, SES, Brevo…) et vérifier SPF/DKIM |
| Textes légaux | Emplacements « À compléter » pour l'identité de l'exploitant et l'hébergeur | Compléter avant lancement et faire valider par un juriste |
| Limitation de débit (rate limiting) | Non incluse dans l'application (pas de dépendance `@nestjs/throttler`) | Appliquer une limitation au niveau du reverse proxy/WAF (Nginx `limit_req`, Cloudflare) ou ajouter un throttler |
| Rétention/purge automatique des fichiers | Non automatisée | Planifier un job de purge selon la politique de `docs/COMPLIANCE.md` |
| Vérification d'email pour Google OAuth | Le compte Google est considéré vérifié par Google | Contrôle du champ `email_verified` à effectuer côté API au branchement si nécessaire |

---

## 5. Verdict

- La reconstruction **ne dépend plus de Base44**, conserve l'offre commerciale et les parcours,
  et remplace les contrôles client et les données factices par des contrôles serveur et des données réelles.
- Les builds et 108 tests unitaires passent. Les briques nécessitant des services externes
  (PostgreSQL vivant, Redis, S3/MinIO, SasPay, IA, SMTP, navigateur) sont **fournies et documentées
  mais non exécutées localement** : elles constituent la recette de mise en production.
