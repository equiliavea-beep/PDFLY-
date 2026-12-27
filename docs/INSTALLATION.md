# Guide d'installation et de déploiement

Ce guide couvre : le prérequis logiciel, l'installation locale (développement), le déploiement Docker Compose
(recommandé en production), le rôle de chaque variable d'environnement, et le dépannage.

---

## 1. Prérequis

| Usage | Outils |
| --- | --- |
| Développement | Node.js **≥ 20.19** (testé avec Node 26.14), npm ≥ 10 ; PostgreSQL 16 (base de l'API) ; Redis 7 optionnel (mode `inline` sans Redis) ; MinIO optionnel (driver `local` sans MinIO) |
| Production Docker | Docker Engine 24+ et Docker Compose v2 ; un nom de domaine + reverse proxy TLS (ou terminaison TLS en amont) |
| Production hors Docker | Node.js ≥ 20.19, PostgreSQL 16 managé ou dédié, Redis 7, stockage S3-compatible privé (AWS S3, Scaleway, OVH, MinIO…), SMTP transactionnel |

> **Pas de npm workspaces ni de liens symboliques.** Toutes les dépendances sont à la racine (`package.json` unique).
> Chaque package interne compile dans `node_modules/@pdfly/<nom>` (ordre : `shared → pdf-engine → storage → runner → api/worker/web`).
> `npm run build` et `npm test` respectent cet ordre automatiquement.

---

## 2. Installation locale (développement)

### 2.1 Récupérer le code et installer

```bash
cd "PDFLY Flow"
npm install
```

> Si votre environnement bloque les scripts post-installation (`esbuild`, `prisma`), l'installation aboutit quand même :
> `npx prisma generate` fonctionne et Vite utilise l'esbuild déjà installé. En cas de souci, voir §7.

### 2.2 Configurer l'environnement

```bash
cp .env.example .env
node scripts/generate-secrets.mjs    # copier les valeurs générées dans .env
```

Renseignez au minimum dans `.env` :

- `DATABASE_URL` (base PostgreSQL accessible) ;
- `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` (≥ 32 caractères, générés à l'étape précédente) ;
- `STORAGE_SIGNING_SECRET` (≥ 16 caractères, requis avec `STORAGE_DRIVER=local`) ;
- `SASPAY_API_KEY` et `SASPAY_WEBHOOK_SECRET` **uniquement si vous testez les paiements** (clés sandbox ou live, jamais commitées) ;
- éventuellement `AI_API_KEY` pour PDFly AI et `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` pour Google OAuth.

Réglages de développement pratiques (déjà dans `.env.example`) :

| Variable | Valeur dev | Effet |
| --- | --- | --- |
| `MAIL_DRIVER` | `console` | Les emails (OTP, réinitialisation) sont écrits dans les logs de l'API |
| `AUTH_EXPOSE_DEV_CODES` | `true` (facultatif) | Le code OTP est aussi renvoyé à l'interface **uniquement si `NODE_ENV != production`** |
| `QUEUE_DRIVER` | `inline` (ou vider `REDIS_URL`) | Traitement synchrone dans l'API, aucun worker/Redis nécessaire |
| `STORAGE_DRIVER` | `local` | URLs signées HMAC servies par `/api/v1/files/*`, aucun MinIO nécessaire |

### 2.3 Base de données

Avec une base PostgreSQL existante :

```bash
npx prisma generate
npx prisma migrate deploy        # applique prisma/migrations/0001_init/migration.sql
```

Pour développer le schéma : `npx prisma migrate dev` (crée une nouvelle migration si `schema.prisma` change).

Les tables sont créées dans le schéma `public` de la base cible (`?schema=public`).

### 2.4 Compiler et démarrer

```bash
npm run build:packages
npm run build:api
npm run dev:api                  # API NestJS → http://localhost:4000 (Swagger : /api/docs)
# facultatif, si QUEUE_DRIVER=bullmq :
npm run build:worker && npm run dev:worker
npm run dev:web                  # Frontend Vite → http://localhost:5173 (proxy /api → :4000)
```

- Santé de l'API : `GET http://localhost:4000/api/v1/health` (doit renvoyer `{"status":"ok",...}`).
- Documentation interactive : `http://localhost:4000/api/docs`.
- Créez votre compte sur `/register`, récupérez l'OTP dans les logs de l'API (ou dans l'encart « Mode développement »),
  vérifiez l'email, puis promouvez votre compte administrateur (voir `docs/ADMIN.md`).

### 2.5 Vérifier l'installation

```bash
npm run typecheck
npm test                         # 8 fichiers, 108 tests unitaires
npm run build                    # packages + api + worker + web
```

---

## 3. Déploiement Docker Compose (production)

La stack `docker-compose.yml` démarre :

| Service | Image / build | Rôle | Exposition |
| --- | --- | --- | --- |
| `postgres` | `postgres:16-alpine` | Base de données (volume `postgres_data`) | interne |
| `redis` | `redis:7-alpine` | File BullMQ + persistance AOF (`redis_data`) | interne |
| `minio` | `minio/minio` (version épinglée) | Stockage objet privé (volume `minio_data`) | `9000` (API S3 navigateur), `9001` (console, à fermer en prod) |
| `minio-init` | `minio/mc` | Crée le bucket privé et retire tout accès anonyme (one-shot) | — |
| `api` | `apps/api/Dockerfile` | API NestJS ; exécute `prisma migrate deploy` puis démarre | interne (`4000`) |
| `worker` | `apps/worker/Dockerfile` | Worker BullMQ | interne |
| `web` | `apps/web/Dockerfile` | Frontend statique + Nginx (reverse proxy `/api`) | `${WEB_PORT:-8080}` |

### 3.1 Préparer le `.env` de production

```bash
cp .env.example .env
node scripts/generate-secrets.mjs
```

Variables à définir **impérativement** dans `.env` (en plus de celles générées) :

| Variable | Exemple / contrainte |
| --- | --- |
| `NODE_ENV` | forcé à `production` dans les conteneurs |
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` | `POSTGRES_PASSWORD` fort et généré |
| `MINIO_ROOT_USER`, `MINIO_ROOT_PASSWORD` | servent aussi d'identifiants S3 pour l'API/le worker (`S3_ACCESS_KEY_ID`/`S3_SECRET_ACCESS_KEY` dérivés) |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | ≥ 32 caractères, sans le préfixe `change-me` (refusé en production) |
| `MAIL_DRIVER` | `smtp` obligatoire en production (le driver `console` est refusé) ; renseigner `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` |
| `API_PUBLIC_URL` | URL publique HTTPS de l'API (ex. `https://app.exemple.com` si Nginx sert aussi `/api`) |
| `FRONTEND_URL`, `CORS_ORIGINS` | URL publique du frontend (ex. `https://app.exemple.com`) |
| `S3_PUBLIC_ENDPOINT` | URL publique du stockage S3/MinIO joignable par le navigateur (ex. `https://storage.exemple.com` ou, pour un test local, `http://localhost:9000`) |
| `SASPAY_API_KEY` | clé **secrète** SasPay (`sk_live_…` ou sandbox) — serveur uniquement |
| `SASPAY_BASE_URL` | `https://api.saspay.me/api/v1` (prod) ou `https://sandbox-api.saspay.me/api/v1` (sandbox) |
| `SASPAY_WEBHOOK_SECRET` | secret de signature du webhook configuré dans le dashboard SasPay |
| `ADMIN_BOOTSTRAP_EMAIL`, `ADMIN_BOOTSTRAP_PASSWORD` | crée (ou promeut) le compte admin initial au démarrage de l'API |
| `VITE_GOOGLE_CLIENT_ID` | identifiant client OAuth public (facultatif) |
| `AI_API_KEY`, `AI_BASE_URL`, `AI_MODEL` | facultatifs (sans clé : PDFly AI renvoie 503 `AI_NOT_CONFIGURED`) |

> Le fichier `.env` est ignoré par git et par `.dockerignore`. Ne le committez jamais.
> Pour un déploiement géré par un orchestrateur, injectez ces variables depuis votre coffre de secrets.

### 3.2 Démarrer

```bash
docker compose up -d --build
docker compose ps
docker compose logs -f api worker
```

Vérifications :

```bash
curl -fsS http://localhost:8080/api/v1/health
# → {"status":"ok","components":{"database":true,"queue":true,...}}
```

- Frontend : `http://localhost:8080`
- API via Nginx : `http://localhost:8080/api/v1/...`
- Swagger : `http://localhost:8080/api/docs` (protégez ou désactivez `/api/docs` en production si nécessaire)

### 3.3 Mise en production derrière TLS

1. Placez un reverse proxy TLS (Traefik, Caddy, Nginx avec certbot, ou le load balancer de votre hébergeur) devant `web:8080`
   et pointez votre domaine vers lui. Le conteneur `web` écoute en HTTP sur le port 80 interne.
2. Configurez le webhook SasPay vers `https://<votre-domaine>/api/v1/payments/webhook/saspay` (voir `docs/SASPAY.md`).
3. Fermez l'accès public aux ports `9000`/`9001` de MinIO (ou utilisez un stockage S3 managé) :
   seul `S3_PUBLIC_ENDPOINT` doit rester joignable pour les URLs présignées. Pour un stockage S3 managé
   (AWS, Scaleway…), retirez le service `minio`/`minio-init` et renseignez `S3_ENDPOINT`, `S3_PUBLIC_ENDPOINT`,
   `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` (et `S3_FORCE_PATH_STYLE=false` chez AWS).
4. Mettez en place les sauvegardes (`scripts/backup.sh`, voir `docs/BACKUPS.md`), la supervision de `/api/v1/health`
   et une limitation de débit au niveau du reverse proxy/WAF (l'application n'embarque pas de rate limiter).

### 3.4 Mise à jour

```bash
git pull
docker compose up -d --build
docker compose logs -f api        # vérifie l'application des migrations Prisma
```

Les migrations sont appliquées automatiquement par la commande de démarrage de l'API (`prisma migrate deploy`).

### 3.5 Reverse proxy Nginx hors conteneur (optionnel)

Le fichier `infrastructure/nginx/nginx.conf` est celui embarqué dans l'image `web` : il sert la SPA React
(`try_files … /index.html`), met en cache les assets hashés, ajoute les en-têtes de sécurité et proxifie `/api/`
vers `api:4000` (nom du service Docker). Adaptez `upstream pdfly_api` si l'API tourne ailleurs.

---

## 4. Variables d'environnement — référence complète

| Variable | Défaut | Description |
| --- | --- | --- |
| `NODE_ENV` | `development` | `development`, `test` ou `production`. En production : secrets par défaut, `MAIL_DRIVER=console` et `AUTH_EXPOSE_DEV_CODES=true` sont refusés au démarrage |
| `API_PORT` | `4000` | Port d'écoute de l'API |
| `API_PUBLIC_URL` | `http://localhost:4000` | URL publique de l'API ; sert de base aux URLs signées du driver local |
| `FRONTEND_URL` | `http://localhost:5173` | Base des liens dans les emails et redirections de paiement (`/payment/success`, `/payment/cancel`) |
| `CORS_ORIGINS` | `http://localhost:5173` | Origines autorisées (séparées par des virgules) ; `FRONTEND_URL` est toujours ajoutée |
| `DATABASE_URL` | — | Chaîne de connexion PostgreSQL (obligatoire) |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | — | Secrets de signature JWT (≥ 32 caractères, obligatoires) |
| `JWT_ACCESS_TTL` | `900s` | Durée de vie de l'access token |
| `REFRESH_TOKEN_TTL_DAYS` | `30` | Durée de vie du refresh token (cookie `pdfly_refresh`) |
| `OTP_TTL_MINUTES` | `10` | Validité du code OTP (5 tentatives maximum, hash SHA-256 salé en base) |
| `MAIL_DRIVER` | `console` | `console` (logs, dev) ou `smtp` (production) |
| `AUTH_EXPOSE_DEV_CODES` | `false` | Expose l'OTP dans la réponse API/interface pour les tests — interdit en production |
| `MAIL_FROM` | `PDFly Flow <no-reply@pdfly.local>` | Expéditeur des emails |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS` | — | Configuration SMTP (`smtp` uniquement) |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | — | Google OAuth (facultatif, bouton masqué si vide) |
| `STORAGE_DRIVER` | `local` | `s3` (production recommandé) ou `local` (dev) |
| `STORAGE_LOCAL_DIR` | `.storage` | Répertoire de stockage local |
| `STORAGE_SIGNING_SECRET` | — | Secret HMAC des URLs signées locales (≥ 16 caractères, requis si `local`) |
| `S3_ENDPOINT` | — | Endpoint S3/MinIO côté serveur (ex. `http://minio:9000`) |
| `S3_PUBLIC_ENDPOINT` | = `S3_ENDPOINT` | Endpoint utilisé pour signer les URLs destinées au navigateur |
| `S3_REGION` | `us-east-1` | Région S3 |
| `S3_BUCKET` | — | Bucket privé (obligatoire si `s3`) |
| `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | — | Identifiants S3 (obligatoires si `s3`) |
| `S3_FORCE_PATH_STYLE` | `true` | `true` pour MinIO, `false` pour AWS S3 |
| `SIGNED_URL_TTL_SECONDS` | `900` | Durée de vie des URLs signées (60 à 604 800 s) |
| `REDIS_URL` | — | URL Redis ; si vide, la file passe en mode `inline` |
| `QUEUE_NAME` | `pdfly-jobs` | Nom de la file BullMQ |
| `QUEUE_DRIVER` | `bullmq` si `REDIS_URL` défini, sinon `inline` | Forcer `inline` en développement sans Redis |
| `WORKER_CONCURRENCY` | `2` | Concurrence du worker (1–32) |
| `SASPAY_API_KEY` | — | Clé secrète SasPay (serveur uniquement) |
| `SASPAY_BASE_URL` | `https://api.saspay.me/api/v1` | Base API SasPay (sandbox : `https://sandbox-api.saspay.me/api/v1`) |
| `SASPAY_WEBHOOK_SECRET` | — | Secret de signature des webhooks SasPay (sans lui, les webhooks sont refusés) |
| `SASPAY_WEBHOOK_TOLERANCE_SECONDS` | `300` | Tolérance d'horodatage des webhooks (30–300 s) |
| `AI_API_KEY` | — | Clé du fournisseur compatible OpenAI (vide → 503 `AI_NOT_CONFIGURED`) |
| `AI_BASE_URL` | `https://api.openai.com/v1` | Base API du fournisseur IA |
| `AI_MODEL` | `gpt-4o-mini` | Modèle utilisé |
| `AI_MAX_INPUT_CHARS` | `60000` | Troncature du texte extrait envoyé au modèle (1 000–400 000) |
| `AI_TIMEOUT_MS` | `60000` | Délai d'expiration des appels IA (5 000–300 000 ms) |
| `ADMIN_BOOTSTRAP_EMAIL`, `ADMIN_BOOTSTRAP_PASSWORD` | — | Compte administrateur créé/promu au démarrage de l'API |
| `VITE_API_URL` | `/api/v1` | (Build frontend) Base des appels API |
| `VITE_GOOGLE_CLIENT_ID` | — | (Build frontend) Active le bouton Google |
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `MINIO_ROOT_USER`, `MINIO_ROOT_PASSWORD`, `WEB_PORT`, `MINIO_PORT`, `MINIO_CONSOLE_PORT` | — | Utilisées par `docker-compose.yml` |
| `E2E_BASE_URL` | `http://localhost:5173` | Utilisée par les tests Playwright |

---

## 5. Comptes initiaux et première connexion

1. Renseignez `ADMIN_BOOTSTRAP_EMAIL` et `ADMIN_BOOTSTRAP_PASSWORD` **avant** le démarrage de l'API.
   Le compte est créé avec l'email déjà vérifié et le rôle `admin` (ou promu s'il existe déjà).
2. Connectez-vous sur `/login`, puis ouvrez `/admin`.
3. Vous pouvez ensuite retirer ces deux variables de l'environnement (le compte reste en base).

Sans bootstrap, créez un compte normal sur `/register`, vérifiez l'OTP, puis promouvez-le
(voir `docs/ADMIN.md` §2).

---

## 6. Vérifications post-déploiement

| Vérification | Commande / action attendue |
| --- | --- |
| Santé API | `curl -fsS https://<domaine>/api/v1/health` → `status: "ok"` |
| Frontend | `/` affiche l'accueil ; `/pricing` affiche 0 / 1 304 / 1 967 FCFA |
| Inscription + OTP | créer un compte, recevoir l'email, vérifier l'email, accéder à `/dashboard` |
| Traitement PDF | fusionner 2 PDF, télécharger le résultat, le retrouver dans `/documents` |
| Quotas | un compte Free ne peut pas ouvrir `/tools/watermark` (message « nécessite le plan Starter ») |
| Admin | `/admin` réservé au rôle admin ; un compte simple voit « Accès réservé aux administrateurs » |
| Stockage | téléversement direct vers l'URL signée (S3/MinIO ou `/api/v1/files/upload`) puis téléchargement signé |
| SasPay | parcours de recette `docs/SASPAY.md` §8 en sandbox |

---

## 7. Dépannage

| Symptôme | Cause probable / solution |
| --- | --- |
| `Configuration d'environnement invalide — …` au démarrage de l'API | Le message liste les variables fautives. En production : `MAIL_DRIVER=smtp`, secrets sans `change-me`, `AUTH_EXPOSE_DEV_CODES=false`, `STORAGE_SIGNING_SECRET` (≥ 16) si stockage local, champs S3 si `STORAGE_DRIVER=s3` |
| `/api/v1/health` → 503 `degraded` | `components.database=false` : `DATABASE_URL`/PostgreSQL ; `components.queue=false` : Redis injoignable (ou `QUEUE_DRIVER=bullmq` sans Redis) |
| Les jobs restent `pending` | `QUEUE_DRIVER=bullmq` mais le worker n'est pas démarré ou Redis est injoignable. Démarrez `npm run dev:worker` / le service `worker` |
| `503 SASPAY_NOT_CONFIGURED` | `SASPAY_API_KEY` vide : renseignez la clé dans `.env` |
| Webhook SasPay refusé (401/400) | `SASPAY_WEBHOOK_SECRET` incorrect/absent, ou corps modifié par un proxy (le corps brut est signé), ou horodatage > 300 s |
| `503 AI_NOT_CONFIGURED` | `AI_API_KEY` absente : PDFly AI est volontairement désactivé |
| Téléversement vers MinIO échoue depuis le navigateur | `S3_PUBLIC_ENDPOINT` doit être joignable par le navigateur (pas `http://minio:9000`), et le bucket doit exister (service `minio-init`) |
| Erreur CORS | Ajouter l'origine exacte du frontend dans `CORS_ORIGINS` (sans slash final) |
| `npm ci` échoue sur les scripts post-installation | Relancer `npm install --ignore-scripts` puis `npx prisma generate` ; vérifier que `node_modules/.bin/esbuild` est exécutable |
| `Cannot find module '@pdfly/shared'` (API/worker) | Recompiler les packages : `npm run build:packages` |
| Les tests E2E échouent sur l'OTP | Démarrer l'API avec `AUTH_EXPOSE_DEV_CODES=true` et `NODE_ENV=development` (l'encart de code n'apparaît qu'en dev) |
