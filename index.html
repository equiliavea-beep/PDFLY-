# PDFly Flow — SaaS PDF complet (reconstruction indépendante)

> **PDFly SmartFlow Premium** reconstruit de zéro, sans aucune dépendance Base44.
> Frontend React 19 + TypeScript strict + Vite + Tailwind + shadcn/Radix, API NestJS + Prisma + PostgreSQL,
> worker Redis/BullMQ, stockage objet privé (S3/MinIO) avec URLs signées, moteur PDF réel,
> PDFly AI, paiements SasPay (Mobile Money + carte), console d'administration, tests et documentation.

---

## 1. Ce que contient le dépôt

| Dossier | Rôle |
| --- | --- |
| `apps/web` | Frontend React 19 / Vite 7 / Tailwind 3 / React Router 7 / TanStack Query / RHF + Zod |
| `apps/api` | API REST NestJS 11 (préfixe `/api/v1`, Swagger `/api/docs`) |
| `apps/worker` | Worker BullMQ de traitement PDF asynchrone (même code métier que le mode inline) |
| `packages/shared` | Catalogue d'offres, outils, schémas Zod, entitlements, helpers SasPay/webhooks, sécurité |
| `packages/pdf-engine` | Moteur PDF réel (pdf-lib) : fusion, division, compression, rotation, suppression, images→PDF, filigrane, numérotation, organisation, signature visuelle, extraction de texte |
| `packages/storage` | Driver de stockage privé : S3/MinIO présigné + driver local signé HMAC (dev) |
| `packages/runner` | Traitement d'un document de bout en bout (téléchargement, moteur, upload résultat, notifications, activité) |
| `prisma` | Schéma PostgreSQL + migration initiale `0001_init` |
| `tests/unit` | Tests Vitest (logique pure, moteur PDF, stockage, runner, webhooks, env, schémas) |
| `tests/e2e` | Tests Playwright (parcours navigateur — nécessitent la stack démarrée) |
| `infrastructure/nginx` | Configuration Nginx (SPA + reverse proxy API) |
| `docker-compose.yml` | Stack de production : PostgreSQL 16, Redis 7, MinIO, API, worker, web |
| `.github/workflows` | CI (build, types, tests unitaires) + workflow manuel E2E |
| `docs` | Guides d'installation, admin, architecture, sécurité, SasPay, sauvegardes, conformité, tests |
| `scripts` | `backup.sh`, `restore.sh`, `generate-secrets.mjs` |

> `index html.txt` est le fichier de référence fourni (admin d'origine) : il est conservé intact et n'est utilisé par aucun code.

## 2. Offres et prix (inchangés par rapport à la référence)

| Plan | Prix | Durée | Taille max/fichier | Traitements/mois | Pages max/fichier | Crédits AI/mois | Batch | Workflows |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Free | 0 FCFA | — | 25 Mo | 20 | 50 | 5 | Non | Non |
| Starter | 1 304 FCFA | 30 jours | 100 Mo | 200 | 300 | 100 | Oui | Oui |
| Pro | 1 967 FCFA | 30 jours | 500 Mo | 10 000 | 5 000 | 9 999 | Oui | Oui |

Tous les droits (plans, permissions, limites, quotas, expirations) sont centralisés dans
`EntitlementsService` (`apps/api/src/entitlements/entitlements.module.ts`) et vérifiés **côté serveur**
à chaque appel. Le frontend n'est jamais la source de vérité.

Paiements : **SasPay** uniquement (Mobile Money par pays + carte bancaire via page hébergée).
L'activation d'un abonnement n'a lieu qu'après `GET /payments/{payment_id}/verify/` renvoyant `SUCCESS`.
Voir [`docs/SASPAY.md`](docs/SASPAY.md).

## 3. Outils PDF

| Outil | Plan | Statut | Notes |
| --- | --- | --- | --- |
| Fusionner PDF | Free | ✅ implémenté | ≥ 2 PDF, ordre choisi |
| Diviser PDF | Free | ✅ implémenté | plages ex. `1-3,5` |
| Compresser PDF | Free | ✅ implémenté | flux d'objets ; conserve l'original si aucun gain |
| Rotation PDF | Free | ✅ implémenté | 90° / 180° / 270° |
| Supprimer pages | Free | ✅ implémenté | refuse de supprimer toutes les pages |
| Image → PDF | Free | ✅ implémenté | JPG/PNG, 1 à 20 fichiers |
| PDF → Image | Starter | ⛔ non implémenté | affiché « bientôt », aucune simulation |
| Filigrane | Starter | ✅ implémenté | texte + opacité 0,05–1 |
| Numérotation | Starter | ✅ implémenté | numéro de départ configurable |
| Organiser PDF | Starter | ✅ implémenté | ordre personnalisé, doublons autorisés |
| Protéger PDF | Pro | ⛔ non implémenté | affiché « bientôt », aucune simulation |
| Signer PDF | Pro | ✅ implémenté | signature visuelle PNG (pas de signature certifiée) |

Chaque outil applique en option une mise en page (`classique`, `editorial`, `minimal`, `corporate` —
ajoute une page de couverture) et un format de page (`original`, `A4`, `A5`, `A3`).
La matrice exhaustive (référence ↔ implémentation ↔ tests) est dans [`FEATURES_MATRIX.md`](FEATURES_MATRIX.md).

## 4. PDFly AI

Fournisseur compatible OpenAI (`/chat/completions`) configuré par `AI_API_KEY`, `AI_BASE_URL`, `AI_MODEL`.
Sans `AI_API_KEY`, les endpoints `/api/v1/ai/*` répondent **503 `AI_NOT_CONFIGURED`** — aucun résultat simulé.
Fonctionnalités : résumé (Free), extraction / traduction / renommage (Starter), comparaison de 2 documents (Starter),
chat multi-documents (Pro). 1 crédit par exécution, décompté côté serveur.

## 5. Démarrage rapide

### Option A — Docker Compose (recommandé)

Prérequis : Docker Engine 24+, Docker Compose v2.

```bash
cp .env.example .env
# 1) Générer les secrets et les coller dans .env :
node scripts/generate-secrets.mjs
# 2) Renseigner impérativement dans .env :
#    JWT_ACCESS_SECRET, JWT_REFRESH_SECRET, POSTGRES_PASSWORD, MINIO_ROOT_PASSWORD
#    STORAGE_SIGNING_SECRET, S3_ACCESS_KEY_ID / S3_SECRET_ACCESS_KEY (= MINIO_ROOT_USER/PASSWORD)
#    SMTP_* (ou MAIL_DRIVER=console pour un test local)
#    SASPAY_API_KEY, SASPAY_WEBHOOK_SECRET (clés live ou sandbox — jamais dans le dépôt)
#    ADMIN_BOOTSTRAP_EMAIL, ADMIN_BOOTSTRAP_PASSWORD (compte admin initial)
docker compose up -d --build
```

- Frontend : <http://localhost:8080>
- API + Swagger : <http://localhost:8080/api/docs> (proxy Nginx) ou <http://localhost:4000/api/docs> en direct
- Santé : `GET /api/v1/health`

Détails complets : [`docs/INSTALLATION.md`](docs/INSTALLATION.md).

### Option B — Développement local (sans Docker)

Prérequis : Node.js ≥ 20.19 (testé avec Node 26), PostgreSQL 16, Redis 7 (optionnel en mode `inline`), MinIO optionnel.

```bash
cp .env.example .env          # puis éditer DATABASE_URL, secrets, etc.
npm install                   # installe toutes les dépendances (pas de workspaces)
npx prisma generate
npx prisma migrate deploy     # ou : npx prisma migrate dev
npm run build:packages
npm run build:api
npm run dev:api               # API sur http://localhost:4000
npm run dev:worker            # (si QUEUE_DRIVER=bullmq) worker BullMQ
npm run dev:web               # frontend Vite sur http://localhost:5173 (proxy /api → :4000)
```

> **Note d'architecture** : il n'y a volontairement ni npm workspaces ni liens symboliques.
> Chaque package interne (`@pdfly/shared`, `@pdfly/pdf-engine`, `@pdfly/storage`, `@pdfly/runner`)
> compile directement dans `node_modules/@pdfly/<nom>` via son `tsconfig.json`.
> L'ordre de compilation est : `shared → pdf-engine → storage → runner → api / worker / web`.

## 6. Scripts npm

| Script | Description |
| --- | --- |
| `npm run build` | `prisma generate` + packages + API + worker + frontend |
| `npm run typecheck` | Vérification TypeScript stricte des 7 projets |
| `npm test` | Recompile packages + API puis lance Vitest |
| `npm run test:watch` | Vitest en mode watch |
| `npm run test:e2e` | Playwright (requiert API + frontend + PostgreSQL démarrés) |
| `npm run dev:api` / `dev:worker` / `dev:web` | Démarrage local |
| `npm run start:api` / `start:worker` | Démarrage depuis les builds |
| `npm run prisma:generate` / `prisma:validate` | Outils Prisma |
| `npm run secrets` | Génère des secrets aléatoires à coller dans `.env` |

## 7. Documentation

- [`docs/INSTALLATION.md`](docs/INSTALLATION.md) — installation locale, Docker, variables d'environnement, dépannage
- [`docs/ADMIN.md`](docs/ADMIN.md) — guide administrateur : bootstrap, console, plans, rôles, exports, journal d'activité
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — architecture, modules, flux de données, endpoints API, schéma de données
- [`docs/SASPAY.md`](docs/SASPAY.md) — intégration SasPay : checkout, vérification, webhooks, erreurs, recette
- [`docs/SECURITY.md`](docs/SECURITY.md) — modèle de sécurité, secrets, en-têtes, durcissement
- [`docs/COMPLIANCE.md`](docs/COMPLIANCE.md) — rapport de conformité (RGPD, données personnelles, sous-traitants, mentions légales)
- [`docs/BACKUPS.md`](docs/BACKUPS.md) — sauvegarde et restauration PostgreSQL + stockage
- [`docs/TESTS.md`](docs/TESTS.md) — stratégie de tests, couverture, ce qui a été exécuté ou non
- [`AUDIT.md`](AUDIT.md) — audit de la référence Base44, données factices, écarts et remédiations
- [`FEATURES_MATRIX.md`](FEATURES_MATRIX.md) — matrice fonctionnalité par fonctionnalité

## 8. État de vérification (honnête)

Exécuté et vérifié dans l'environnement de développement initial (Windows, Node 26, sans Docker/PostgreSQL/Redis) :

- ✅ `npm run build` (packages, API, worker, frontend Vite) — code de sortie 0
- ✅ `npm run typecheck` (TypeScript strict, 7 projets) — code de sortie 0
- ✅ `npx vitest run` — 8 fichiers, **108 tests unitaires réussis** (dont moteur PDF réel, runner end-to-end sur stockage local, signatures de webhooks, entitlements, schémas)
- ✅ `npx prisma validate` et génération de la migration SQL `0001_init`
- ✅ `npx playwright test --list` — 11 scénarios E2E détectés

**Non exécuté localement** (services indisponibles) — à valider lors de votre premier déploiement :

- ⚠️ Exécution réelle de la migration PostgreSQL et de l'API contre une base vivante
- ⚠️ `docker compose up --build` (images non construites localement)
- ⚠️ Paiements SasPay en sandbox/live (clé non persistée dans le dépôt, par conception)
- ⚠️ Appels réels au fournisseur PDFly AI (pas de clé)
- ⚠️ Tests Playwright contre la stack démarrée
- ⚠️ Envoi réel d'emails SMTP (mode `console` testé unitairement)

Voir [`docs/TESTS.md`](docs/TESTS.md) pour le détail et la procédure de validation.

## 9. Sécurité — l'essentiel

- Aucun secret dans le dépôt ; `.env` est ignoré par git. La clé SasPay live **n'est écrite nulle part** :
  placez-la uniquement dans votre `.env` local ou votre gestionnaire de secrets de production.
- Mots de passe hashés (bcrypt), access token JWT court (15 min par défaut) + refresh token rotatif en cookie
  `HttpOnly`/`SameSite`, OTP email à 6 chiffres avec expiration et tentatives limitées.
- Webhooks SasPay : signature HMAC-SHA256 sur `${timestamp}.${corps brut}`, tolérance 300 s, anti-rejeu par empreinte SHA-256.
- Fichiers privés uniquement : URLs signées à durée limitée, vérification de propriété de chaque clé objet.
- Entitlements, quotas et rôles vérifiés exclusivement côté serveur.

## 10. Licence et usage

Code livré pour le compte du client. Les textes légaux (`/legal/*`) contiennent des emplacements
signalés « À compléter » (identité de l'exploitant, hébergeur, etc.) : ils doivent être finalisés
avant mise en production. Voir [`docs/COMPLIANCE.md`](docs/COMPLIANCE.md).
