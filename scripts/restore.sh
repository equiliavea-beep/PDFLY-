#!/usr/bin/env bash
# =============================================================================
# PDFly Flow — restauration d'une sauvegarde produite par scripts/backup.sh
# Usage :
#   ./scripts/restore.sh backups/20260101T030000Z
#   CONFIRM_RESTORE=yes ./scripts/restore.sh backups/20260101T030000Z   (sans prompt)
# AVERTISSEMENT : écrase les données actuelles de la base cible.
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

SRC="${1:-}"
if [ -z "$SRC" ] || [ ! -f "$SRC/database.dump" ]; then
  echo "Usage : $0 <dossier_backup> (contenant database.dump)" >&2
  exit 1
fi

echo "Cible : ${DATABASE_URL%%\?*}"
if [ "${CONFIRM_RESTORE:-}" != "yes" ]; then
  read -r -p "Cette opération ÉCRASE la base cible. Taper 'restore' pour continuer : " answer
  [ "$answer" = "restore" ] || { echo "Annulé."; exit 1; }
fi

if [ -f "$SRC/SHA256SUMS" ] && command -v sha256sum >/dev/null 2>&1; then
  echo "[1/3] Vérification des empreintes SHA-256"
  ( cd "$SRC" && sha256sum --check --quiet SHA256SUMS )
fi

echo "[2/3] Écrasement et restauration PostgreSQL"
# --clean --if-exists : supprime les objets existants avant de recréer le schéma.
pg_restore --clean --if-exists --no-owner --no-privileges --single-transaction --dbname="$DATABASE_URL" "$SRC/database.dump"

echo "[3/3] Restauration du stockage"
if [ -d "$SRC/storage" ]; then
  if [ "${STORAGE_DRIVER:-local}" = "s3" ]; then
    : "${S3_BUCKET:?S3_BUCKET requis}"
    S3_ALIAS="${S3_ALIAS:-pdfly-backup}"
    mc alias set "$S3_ALIAS" "${S3_ENDPOINT:-http://localhost:9000}" "${S3_ACCESS_KEY_ID:?}" "${S3_SECRET_ACCESS_KEY:?}" >/dev/null
    mc mirror --quiet --overwrite "$SRC/storage" "$S3_ALIAS/$S3_BUCKET"
  else
    LOCAL_DIR="${STORAGE_LOCAL_DIR:-.storage}"
    mkdir -p "$LOCAL_DIR"
    cp -a "$SRC/storage/." "$LOCAL_DIR/"
  fi
else
  echo "  (aucun dossier storage dans la sauvegarde — ignoré)"
fi

echo "Restauration terminée. Redémarrez l'API et le worker."
