# Matrice des fonctionnalités — PDFly Flow

> Légende :
> - ✅ **Implémenté + testé** : code livré et couvert par un test unitaire exécuté avec succès (Vitest).
> - 🟡 **Implémenté, non exécuté en runtime** : code compilé/typé, build inclus, mais nécessite un service externe (PostgreSQL vivant, Redis, S3/MinIO, SasPay, fournisseur IA, SMTP, navigateur) non disponible dans l'environnement de développement initial.
> - ⛔ **Non implémenté** : volontairement absent, signalé à l'utilisateur (« Bientôt »), aucune simulation.
> - ⚠️ **Écart / réserve** : à arbitrer ou corriger avant mise en production.
>
> Dernière vérification : `npm run build` (exit 0), `npm run typecheck` (exit 0), `npx vitest run` = **8 fichiers, 108 tests réussis**.

---

## 1. Offres, prix et entitlements

| Fonctionnalité | Référence Base44 | Implémenté | Fichiers principaux | Tests | Statut |
| --- | --- | --- | --- | --- | --- |
| Grille tarifaire exacte (Free 0 ; Starter 1 304 FCFA/30 j ; Pro 1 967 FCFA/30 j) | Oui | Oui | `packages/shared/src/plans.ts`, `apps/web/src/pages/Pricing.tsx`, `apps/web/src/pages/Home.tsx` | `tests/unit/plans-entitlements.test.ts` | ✅ |
| Limites exactes par plan (25/100/500 Mo, 20/200/10 000 ops, 50/300/5 000 pages, 5/100/9 999 crédits IA, batch, workflows) | Oui | Oui | `packages/shared/src/plans.ts` | `tests/unit/plans-entitlements.test.ts` | ✅ |
| Moteur d'entitlements centralisé (plan effectif, permissions, limites, quotas, expiration) | Non (client) | Oui | `packages/shared/src/entitlements.ts`, `apps/api/src/entitlements/entitlements.module.ts` | `tests/unit/plans-entitlements.test.ts` | ✅ logique / 🟡 runtime API |
| Application des droits côté serveur (upload, job, IA, téléchargement) | Non (contournable) | Oui | `apps/api/src/documents/documents.service.ts`, `apps/api/src/ai/ai.service.ts` | `tests/unit/runner.test.ts`, `tests/unit/schemas.test.ts` (schémas) | 🟡 |
| Abonnement 30 jours activé uniquement après vérification SasPay `SUCCESS` | Partiel / non fiable | Oui | `apps/api/src/payments/payments.service.ts` | `tests/unit/webhook-security.test.ts`, `tests/unit/plans-entitlements.test.ts` (`addDays`, 30 j) | 🟡 (appels réels non exécutés) |
| Endpoint `GET /entitlements` | Non | Oui | `apps/api/src/entitlements/entitlements.module.ts` | — | 🟡 |

## 2. Authentification et comptes

| Fonctionnalité | Référence | Implémenté | Fichiers principaux | Tests | Statut |
| --- | --- | --- | --- | --- | --- |
| Inscription email + mot de passe (Zod, bcrypt) | Oui (Base44) | Oui | `apps/api/src/auth/auth.service.ts`, `apps/api/src/auth/auth.controller.ts`, `apps/web/src/pages/Auth.tsx` | `tests/unit/schemas.test.ts` | ✅ schémas / 🟡 runtime |
| Vérification d'email par code OTP 6 chiffres (10 min, renvoi, tentatives limitées) | Oui (Base44) | Oui | `apps/api/src/auth/auth.service.ts`, `apps/api/src/auth/mail.service.ts` | `tests/unit/schemas.test.ts` | 🟡 |
| Codes OTP exposés uniquement en développement (`AUTH_EXPOSE_DEV_CODES=true` + `NODE_ENV!=production`) | — | Oui | `apps/api/src/config/env.ts`, `apps/api/src/auth/auth.service.ts` | `tests/unit/env.test.ts` | ✅ |
| Connexion, access token JWT court, refresh token rotatif en cookie `HttpOnly` | Oui (Base44) | Oui | `apps/api/src/auth/*`, `apps/api/src/common/guards.ts`, `apps/web/src/lib/auth.tsx` | `tests/unit/env.test.ts` | 🟡 |
| Déconnexion (révocation refresh token) | Oui | Oui | `apps/api/src/auth/auth.service.ts` | — | 🟡 |
| Mot de passe oublié / réinitialisation | Oui | Oui | `apps/api/src/auth/*`, `apps/web/src/pages/Auth.tsx` | `tests/unit/schemas.test.ts` | 🟡 |
| Google OAuth (bouton affiché uniquement si `GOOGLE_CLIENT_ID` configuré) | Oui (Base44) | Oui | `apps/api/src/auth/auth.service.ts`, `apps/web/src/pages/Auth.tsx` | `tests/unit/env.test.ts` | 🟡 |
| Emails transactionnels : SMTP ou driver `console` (dev) | Base44 | Oui | `apps/api/src/auth/mail.service.ts` | — | 🟡 (SMTP réel non testé) |
| Routes protégées frontend (`/dashboard`, `/tools/:id`, `/documents`, `/templates`, `/ai`, `/admin`) | Oui | Oui | `apps/web/src/App.tsx` | `tests/e2e/public.spec.ts` (scénario écrit, non exécuté) | 🟡 / scénario E2E non exécuté |

## 3. Outils PDF (moteur réel `@pdfly/pdf-engine`)

| Outil | Plan | Référence | Implémenté | Fichier moteur | Tests | Statut |
| --- | --- | --- | --- | --- | --- | --- |
| Fusionner PDF (`merge`) | Free | Oui | Oui | `packages/pdf-engine/src/engine.ts` | `tests/unit/engine.test.ts`, `tests/unit/runner.test.ts` | ✅ |
| Diviser PDF (`split`, plages `1-3,5`) | Free | Oui | Oui | idem + `ranges.ts` | `tests/unit/ranges.test.ts`, `engine.test.ts` | ✅ |
| Compresser PDF (`compress`, flux d'objets, conserve l'original si pas de gain) | Free | Oui | Oui | `engine.ts` | `tests/unit/engine.test.ts` | ✅ |
| Rotation PDF (`rotate` 90/180/270) | Free | Oui | Oui | `engine.ts` | `tests/unit/engine.test.ts` | ✅ |
| Supprimer pages (`delete-pages`, refuse tout supprimer) | Free | Oui | Oui | `engine.ts` + `ranges.ts` | `tests/unit/engine.test.ts` | ✅ |
| Image → PDF (`images-to-pdf`, JPG/PNG 1–20) | Free | Oui | Oui | `engine.ts` | `tests/unit/engine.test.ts` | ✅ |
| PDF → Image (`pdf-to-images`) | Starter | Annoncé | **Non** | — | — | ⛔ affiché « Bientôt », aucune simulation |
| Filigrane (`watermark`, texte + opacité 0,05–1) | Starter | Oui | Oui | `engine.ts` | `tests/unit/engine.test.ts` | ✅ |
| Numérotation (`numbering`, départ configurable) | Starter | Oui | Oui | `engine.ts` | `tests/unit/engine.test.ts` | ✅ |
| Organiser PDF (`organize`, ordre personnalisé, doublons) | Starter | Oui | Oui | `engine.ts` | `tests/unit/engine.test.ts` | ✅ |
| Protéger PDF (`protect`, mot de passe) | Pro | Annoncé | **Non** | — | — | ⛔ affiché « Bientôt », aucune simulation |
| Signer PDF (`sign`, PNG visuel, page + position) | Pro | Oui | Oui (visuel, non certifié) | `engine.ts` | `tests/unit/engine.test.ts` | ✅ |
| Mise en page (`none/classique/editorial/minimal/corporate` → page de couverture) | Oui | Oui | Oui | `layout.ts` | `tests/unit/engine.test.ts` | ✅ |
| Format de page (`original/A4/A5/A3`) | Oui | Oui | Oui | `layout.ts` | `tests/unit/engine.test.ts` | ✅ |
| Langue de la couverture (`fr/en/es`) + titre optionnel | Oui | Oui | Oui | `layout.ts`, `schemas.ts` | `tests/unit/engine.test.ts`, `schemas.test.ts` | ✅ |
| Extraction de texte PDF (pour PDFly AI) | — | Oui | Oui | `packages/pdf-engine/src/text.ts` | `tests/unit/engine.test.ts` | ✅ |
| Validation schémas Zod des options d'outils | — | Oui | Oui | `packages/shared/src/schemas.ts` | `tests/unit/schemas.test.ts` | ✅ |
| Interface outil (dépôt fichiers, options dynamiques, quota affiché, résultat, téléchargement) | Oui | Oui | Oui | `apps/web/src/pages/ToolWorkspace.tsx`, `Tools.tsx` | E2E écrit non exécuté | 🟡 |
| Traitement asynchrone BullMQ + statuts et reprise | Non | Oui | Oui | `apps/worker/src/main.ts`, `apps/api/src/documents/queue.service.ts`, `packages/runner/src/index.ts` | `tests/unit/runner.test.ts` (runner), `env.test.ts` | ✅ runner / 🟡 worker+Redis |
| Mode inline sans Redis (`QUEUE_DRIVER=inline` ou `REDIS_URL` vide) | — | Oui | Oui | `apps/api/src/documents/*` | `tests/unit/runner.test.ts` | ✅ runner / 🟡 runtime |

## 4. Stockage et fichiers

| Fonctionnalité | Référence | Implémenté | Fichiers | Tests | Statut |
| --- | --- | --- | --- | --- | --- |
| Stockage privé S3/MinIO avec URLs présignées PUT/GET | Base44 | Oui | `packages/storage/src/s3.ts`, `apps/api/src/storage/storage.service.ts` | `tests/unit/storage.test.ts` (signature hors réseau) | ✅ signature / 🟡 MinIO réel |
| Endpoint interne (`S3_ENDPOINT`) + endpoint public navigateur (`S3_PUBLIC_ENDPOINT`) | — | Oui | `s3.ts`, `storage/src/index.ts`, `env.ts`, `docker-compose.yml` | `tests/unit/storage.test.ts` | ✅ |
| Driver local signé HMAC pour développement sans MinIO | — | Oui | `packages/storage/src/local.ts`, `tokens.ts`, `apps/api/src/storage/files.controller.ts` | `tests/unit/storage.test.ts` | ✅ |
| Contrôle de propriété des clés objet (`users/<id>/…`) | — | Oui | `packages/storage/src/tokens.ts` | `tests/unit/storage.test.ts` | ✅ |
| Taille réelle vérifiée côté serveur (`headObject`) + nombre de pages réel | Non | Oui | `apps/api/src/documents/documents.service.ts` | — | 🟡 |
| Téléchargement via URL signée à durée limitée (`SIGNED_URL_TTL_SECONDS`) | — | Oui | `apps/api/src/documents/*`, `storage/*` | `tests/unit/storage.test.ts` | ✅ / 🟡 runtime |
| Suppression d'un document (`DELETE /documents/:id`) | Oui | Oui | `apps/api/src/documents/*` | — | 🟡 |
| Bucket privé (aucun accès anonyme) | — | Oui | `docker-compose.yml` (`minio-init`: `mc anonymous set none`) | — | 🟡 (non exécuté) |

## 5. PDFly AI

| Fonctionnalité | Plan | Référence | Implémenté | Fichiers | Tests | Statut |
| --- | --- | --- | --- | --- | --- | --- |
| Endpoint `GET /ai/features` (liste + `configured`) | — | Oui | Oui | `apps/api/src/ai/ai.module.ts`, `ai.service.ts` | — | 🟡 |
| Résumé de document (`summarize`) | Free | Oui | Oui | `ai.service.ts`, `apps/web/src/pages/Ai.tsx` | `tests/unit/schemas.test.ts` | ✅ schémas / 🟡 appel IA réel |
| Extraction d'informations (`extract`) | Starter | Oui | Oui | idem | `schemas.test.ts` | ✅ / 🟡 |
| Traduction (`translate`, langue cible requise) | Starter | Oui | Oui | idem | `schemas.test.ts` | ✅ / 🟡 |
| Renommage intelligent (`rename`) | Starter | Oui | Oui | idem | `schemas.test.ts` | ✅ / 🟡 |
| Comparaison de 2 documents (`compare`, exactement 2) | Starter | Oui | Oui | idem | `schemas.test.ts` | ✅ / 🟡 |
| Chat multi-documents (`chat`, 1–5 docs, question requise) | Pro | Oui | Oui | idem | `schemas.test.ts` | ✅ / 🟡 |
| Décompte des crédits IA côté serveur (1 crédit/exécution, mois UTC, limite du plan) | — | Oui | Oui | `ai.service.ts`, `entitlements.module.ts` | `tests/unit/plans-entitlements.test.ts` | ✅ logique / 🟡 runtime |
| Sans clé `AI_API_KEY` → `503 AI_NOT_CONFIGURED` (aucun résultat simulé) | — | Oui | Oui | `ai.service.ts`, `apps/web/src/pages/Ai.tsx` | — | 🟡 |

## 6. Paiements SasPay et abonnements

| Fonctionnalité | Référence | Implémenté | Fichiers | Tests | Statut |
| --- | --- | --- | --- | --- | --- |
| Catalogue paiements (`GET /payments/catalog` : plans, pays, réseaux, réseau carte) | Partiel | Oui | `apps/api/src/payments/*`, `packages/shared/src/saspay.ts` | `tests/unit/plans-entitlements.test.ts`, `schemas.test.ts` | ✅ |
| Création de paiement local `pending` + appel `POST /payments/softpay/` avec `Idempotency-Key` et montant décimal (`"1304.00"`) | Oui | Oui | `apps/api/src/payments/payments.service.ts`, `saspay.client.ts` | `tests/unit/plans-entitlements.test.ts` (`amountToDecimalString`) | ✅ logique / 🟡 appel réel |
| Redirection vers `checkout_url` (non vide ; requis pour carte + `return_url`) | Oui | Oui | `payments.service.ts`, `apps/web/src/pages/Pricing.tsx` | — | 🟡 |
| Vérification obligatoire `GET /payments/{id}/verify/` avant activation, uniquement si `SUCCESS` | Incomplet | Oui | `payments.service.ts`, `saspay.client.ts` | — | 🟡 |
| Contrôle du montant vérifié vs montant attendu (hors réseau carte) | Non | Oui | `payments.service.ts` | — | 🟡 |
| Webhook `POST /payments/webhook/saspay` : signature HMAC-SHA256 sur `${timestamp}.${corps brut}`, tolérance ≤ 300 s | Non fiable | Oui | `packages/shared/src/security.ts`, `payments.service.ts`, `payments.controller.ts` | `tests/unit/webhook-security.test.ts` | ✅ signature / 🟡 endpoint |
| Anti-rejeu webhook par empreinte SHA-256 du corps (`WebhookEvent.bodyHash`) | Non | Oui | `payments.service.ts` | — | 🟡 |
| Webhook ne fait qu'un déclenchement de vérification ; erreur transitoire → `503 WEBHOOK_RETRY` | — | Oui | `payments.service.ts` | — | 🟡 |
| Activation atomique et idempotente (transition conditionnelle `pending → success`, un seul abonnement) | Non | Oui | `payments.service.ts`, `prisma/schema.prisma` | — | 🟡 |
| Gestion 401/403/404/409/422/429 et indisponibilité SasPay (codes d'erreur explicites) | Non | Oui | `payments.service.ts`, `saspay.client.ts` | — | 🟡 |
| Historique utilisateur (`GET /payments/mine`) et statut (`GET /payments/:id/status`) | Oui | Oui | `payments.service.ts`, `apps/web/src/pages/Dashboard.tsx` | — | 🟡 |
| Pages retour paiement `/payment/success`, `/payment/cancel` (interrogent le statut réel, n'activent rien) | Oui | Oui | `apps/web/src/pages/PaymentResult.tsx`, `apps/web/src/App.tsx` | — | 🟡 |
| Mobile Money par pays + carte bancaire | Oui | Oui (données SasPay dans `saspay.ts`) | `packages/shared/src/saspay.ts` | `tests/unit/plans-entitlements.test.ts` | ✅ / 🟡 recette |
| Aucune donnée financière factice | Non | Oui | `apps/api/src/admin/admin.module.ts`, `apps/web/src/pages/Admin.tsx` | — | ✅ par conception |

## 7. Espace utilisateur

| Fonctionnalité | Référence | Implémenté | Fichiers | Tests | Statut |
| --- | --- | --- | --- | --- | --- |
| Tableau de bord (plan, quotas, documents récents, paiements, notifications) | Oui | Oui | `apps/web/src/pages/Dashboard.tsx` | — | 🟡 |
| Bibliothèque de documents (filtres, recherche, téléchargement, suppression) | Oui | Oui | `apps/web/src/pages/Documents.tsx` | — | 🟡 |
| Modèles de documents personnels (CRUD `GET/POST/PATCH/DELETE /templates`) | Oui | Oui | `apps/api/src/templates/templates.module.ts`, `apps/web/src/pages/Templates.tsx` | — | 🟡 |
| Notifications (liste, marquer comme lue, tout lire) avec producteur serveur | Non (mort) | Oui | `apps/api/src/notifications/notifications.module.ts`, `apps/web/src/components/layout.tsx` | — | 🟡 |
| Journal d'activité utilisateur dans le tableau de bord | Oui | Partiel : documents/paiements/notifications (pas d'endpoint `/activity` dédié côté utilisateur) | `apps/web/src/pages/Dashboard.tsx` | — | ⚠️ |
| Historique de travail d'un outil (panneau latéral) | Oui | Oui | `apps/web/src/pages/ToolWorkspace.tsx` | — | 🟡 |

## 8. Console d'administration

| Fonctionnalité | Référence | Implémenté | Fichiers | Tests | Statut |
| --- | --- | --- | --- | --- | --- |
| Accès réservé aux administrateurs (vérifié côté serveur) | Non (client) | Oui | `apps/api/src/common/guards.ts`, `apps/api/src/admin/admin.module.ts`, `apps/web/src/App.tsx` | `tests/unit/env.test.ts` (config) | 🟡 |
| Statistiques réelles (`GET /admin/stats`) + graphiques Recharts | Factices | Oui | `admin.module.ts`, `apps/web/src/pages/Admin.tsx` | — | 🟡 |
| Gestion des utilisateurs (recherche, pagination, plan, rôle) | Oui | Oui | `admin.module.ts`, `Admin.tsx` | — | 🟡 |
| Changement de plan manuel (`PATCH /admin/users/:id/plan`) et de rôle (`PATCH /admin/users/:id/role`) journalisés | Oui | Oui | `admin.module.ts`, `activity.module.ts` | — | 🟡 |
| Journal d'activité global avec recherche, pagination | Oui | Oui | `admin.module.ts`, `Admin.tsx` | — | 🟡 |
| Liste des paiements avec filtres de statut | Oui | Oui | `admin.module.ts`, `Admin.tsx` | — | 🟡 |
| Exports CSV réellement générés (`users`, `payments`, `documents`, `subscriptions`, `activity`, `history`) | Non / factice | Oui | `admin.module.ts`, `Admin.tsx` | — | 🟡 |
| Compte admin initial via `ADMIN_BOOTSTRAP_EMAIL` / `ADMIN_BOOTSTRAP_PASSWORD` au démarrage | — | Oui | `apps/api/src/auth/auth.service.ts` | — | 🟡 |
| Pages admin `/admin`, `/admin/activity`, `/admin/users`, `/admin/payments` | Oui | Oui | `apps/web/src/pages/Admin.tsx`, `App.tsx` | — | 🟡 |

## 9. Pages publiques, design et légal

| Fonctionnalité | Référence | Implémenté | Fichiers | Tests | Statut |
| --- | --- | --- | --- | --- | --- |
| Accueil (hero, outils, PDFly AI, tarifs, FAQ, footer CTA) avec choix de langue | Oui | Oui | `apps/web/src/pages/Home.tsx` | E2E écrit non exécuté | 🟡 |
| Catalogue d'outils avec recherche et filtres (catégorie, plan) | Oui | Oui | `apps/web/src/pages/Tools.tsx` | idem | 🟡 |
| Page Tarifs : comparaison, FAQ, ouverture du paiement (`?plan=starter|pro` après connexion) | Oui | Oui | `apps/web/src/pages/Pricing.tsx` | idem | 🟡 |
| Page 404 | — | Oui | `apps/web/src/pages/NotFound.tsx` | idem | 🟡 |
| Pages légales `/legal/mentions-legales`, `/legal/cgv`, `/legal/confidentialite` sans `{{placeholders}}` et avec prix réels | Placeholders non remplacés | Oui (emplacements « À compléter » explicites pour l'exploitant) | `apps/web/src/pages/Legal.tsx` | idem | 🟡 / ⚠️ à finaliser par l'exploitant |
| Style Goodnotes (canvas #ffffff, CTA #57d2ee, liens #0299e0, rayon 10 px, bordures sans ombre, 1200 px, tracking négatif, titres Roobert → Plus Jakarta Sans/DM Sans) | Oui | Oui | `apps/web/src/styles.css`, `tailwind.config.cjs` | — | ✅ (revue de code) |
| Accessibilité de base (labels, `aria-label`, focus visibles, contrastes) | Partiel | Oui | `apps/web/src/components/ui.tsx`, pages | — | ✅ partiel |
| Aucun bouton mort / aucune simulation | Non | Oui : outils non implémentés signalés et désactivés | `Tools.tsx`, `ToolWorkspace.tsx`, `packages/shared/src/tools.ts` | — | ✅ |

## 10. Exploitation, tests et documentation

| Fonctionnalité | Implémenté | Fichiers | Tests / vérification | Statut |
| --- | --- | --- | --- | --- |
| Build complet monorepo | Oui | `package.json`, tsconfigs | `npm run build` — exit 0 | ✅ |
| TypeScript strict (7 projets) | Oui | `tsconfig.base.json` + tsconfigs | `npm run typecheck` — exit 0 | ✅ |
| Tests unitaires Vitest | Oui (8 fichiers) | `tests/unit/*` | `npx vitest run` — 108/108 réussis | ✅ |
| Tests E2E Playwright | Oui (11 scénarios) | `tests/e2e/*` | `playwright test --list` OK ; exécution nécessite stack démarrée | ⚠️ non exécutés localement |
| Migration PostgreSQL initiale | Oui | `prisma/schema.prisma`, `prisma/migrations/0001_init/migration.sql` | `prisma validate`, `prisma migrate diff` ; **pas appliquée localement** (pas de PostgreSQL) | 🟡 |
| Docker Compose production (Postgres, Redis, MinIO + init bucket, API, worker, web Nginx) | Oui | `docker-compose.yml`, `apps/*/Dockerfile`, `infrastructure/nginx/nginx.conf`, `.dockerignore` | Non construit localement (Docker absent) | ⚠️ non exécuté |
| CI GitHub Actions (build, types, tests) | Oui | `.github/workflows/ci.yml` | Non exécutée localement | ⚠️ à valider au push |
| Workflow E2E manuel | Oui | `.github/workflows/e2e.yml` | Non exécuté | ⚠️ à valider |
| Swagger `/api/docs` | Oui | `apps/api/src/main.ts` | Compilé ; non testé en runtime | 🟡 |
| Healthcheck `/api/v1/health` (base + file) | Oui | `apps/api/src/health/health.module.ts`, `docker-compose.yml` | — | 🟡 |
| Scripts sauvegarde/restauration + secrets | Oui | `scripts/backup.sh`, `scripts/restore.sh`, `scripts/generate-secrets.mjs` | Non exécutés localement | 🟡 |
| Documentation | Oui | `README.md`, `AUDIT.md`, `FEATURES_MATRIX.md`, `docs/*` | — | ✅ |
| Configuration d'exemple sans secret réel | Oui | `.env.example`, `.gitignore`, `.dockerignore` | Vérifié : aucune clé `sk_live_…` dans le dépôt | ✅ |

---

## 11. Synthèse

| Catégorie | ✅ | 🟡 | ⛔ | ⚠️ |
| --- | --- | --- | --- | --- |
| Offres & entitlements | 4 | 3 | 0 | 0 |
| Auth | 1 | 8 | 0 | 0 |
| Outils & moteur PDF | 16 | 4 | 2 | 0 |
| Stockage | 5 | 4 | 0 | 0 |
| PDFly AI | 5 | 6 | 0 | 0 |
| Paiements SasPay | 3 | 12 | 0 | 0 |
| Espace utilisateur | 0 | 6 | 0 | 1 |
| Administration | 0 | 10 | 0 | 0 |
| Pages publiques & légal | 2 | 6 | 0 | 1 |
| Exploitation, tests, docs | 6 | 4 | 0 | 4 |

**Non implémenté (assumé et signalé)** : `pdf-to-images`, `protect`, OCR, éditeur PDF, intégrations cloud,
workflows visuels, batch avancé, formulaires PDF, auto-suppression de compte, limitation de débit applicative,
purge automatique des fichiers. Aucun de ces éléments n'est simulé.
