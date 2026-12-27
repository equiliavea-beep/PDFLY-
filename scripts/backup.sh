#!/usr/bin/env bash
# =============================================================================
# PDFly Flow — sauvegarde PostgreSQL + stockage objet
# Usage :
#   ./scripts/backup.sh                 (lit .env à la racine)
#   BACKUP_DIR=/mnt/backups ./scripts/backup.sh
# Prérequis : pg_dump (client PostgreSQL 16), mc (MinIO Client) si stockage S3.
# Voir docs/BACKUPS.md pour la restauration et la politique de rétention.
# =============================================================================
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

if [ -f .env ]; then
  set -a
  # shellcheck disable=SC1091
  . ./.env
  set +a
fi

BACKUP_DIR="${BACKUP_DIR:-$ROOT_DIR/backups}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
TARGET="$BACKUP_DIR/$STAMP"
mkdir -p "$TARGET"

if [ -z "${DATABASE_URL:-}" ]; then
  echo "ERREUR : DATABASE_URL est vide (définissez-le dans .env)." >&2
  exit 1
fi

echo "[1/2] Dump PostgreSQL -> $TARGET/database.dump"
# Format custom (-Fc) : restauration sélective possible avec pg_restore.
pg_dump --format=custom --no-owner --no-privileges --file="$TARGET/database.dump" "$DATABASE_URL"

if [ "${STORAGE_DRIVER:-local}" = "s3" ]; then
  echo "[2/2] Miroir du bucket S3/MinIO -> $TARGET/storage"
  : "${S3_BUCKET:?S3_BUCKET requis}"
  : "${S3_ACCESS_KEY_ID:?S3_ACCESS_KEY_ID requis}"
  : "${S3_SECRET_ACCESS_KEY:?S3_SECRET_ACCESS_KEY requis}"
  S3_ALIAS="${S3_ALIAS:-pdfly-backup}"
  mc alias set "$S3_ALIAS" "${S3_ENDPOINT:-http://localhost:9000}" "$S3_ACCESS_KEY_ID" "$S3_SECRET_ACCESS_KEY" >/dev/null
  mc mirror --quiet --overwrite "$S3_ALIAS/$S3_BUCKET" "$TARGET/storage"
else
  LOCAL_DIR="${STORAGE_LOCAL_DIR:-.storage}"
  echo "[2/2] Copie du stockage local ($LOCAL_DIR) -> $TARGET/storage"
  if [ -d "$LOCAL_DIR" ]; then
    cp -a "$LOCAL_DIR" "$TARGET/storage"
  else
    echo "  (répertoire $LOCAL_DIR absent — ignoré)"
  fi
fi

# Empreintes SHA-256 pour vérifier l'intégrité lors de la restauration.
( cd "$TARGET" && find . -type f ! -name SHA256SUMS -exec sha256sum {} \; > SHA256SUMS )

echo "Sauvegarde terminée : $TARGET"
echo "Pensez à copier ce dossier vers un emplacement hors site (chiffré) et à"
echo "sauvegarder séparément les secrets (.env) dans votre coffre-fort."
