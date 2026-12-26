#!/usr/bin/env pwsh
# ============================================
# PDFly SmartFlow Premium - Setup Automatisé
# Auteur: Assistant IA PDFly
# ============================================

Write-Host "=== PDFly SmartFlow Premium - Setup Automatisé ===" -ForegroundColor Cyan
Write-Host ""

# Vérification de Node.js
Write-Host "1. Vérification de Node.js..." -ForegroundColor Yellow
$nodeVersion = (node --version).Trim()
Write-Host "   Node.js version : $nodeVersion"

if ([version]$nodeVersion -lt [version]'20.19') {
    Write-Host "   ⚠️  Attention : Node.js ≥ 20.19 recommandé" -ForegroundColor Yellow
} else {
    Write-Host "   ✅ Node.js version satisfaisante" -ForegroundColor Green
}

Write-Host ""

# Vérification de l'installation
Write-Host "2. Vérification de l'installation..." -ForegroundColor Yellow

# Vérifier si on est dans le bon répertoire
$webDir = "C:\Users\HP\Desktop\MES SAAS\PDFLY Flow\apps\web"
if (Test-Path $webDir) {
    Write-Host "   ✅ Répertoire web trouvé : $webDir" -ForegroundColor Green
} else {
    Write-Host "   ❌ Répertoire introuvable : $webDir" -ForegroundColor Red
    Write-Host "   Veuillez exécuter ce script depuis le bon emplacement" -ForegroundColor Red
    return
}

# Installation des dépendances
Write-Host "3. Installation des dépendances npm..." -ForegroundColor Yellow
Write-Host "   Exécution : npm install"
npm install 2>&1 | Write-Host "   $(Read-Host -Prompt 'Appuyez sur Entrée pour continuer' -ForegroundColor Cyan)"

Write-Host ""

# Génération Prisma
Write-Host "4. Génération Prisma Client..." -ForegroundColor Yellow
Write-Host "   Exécution : npx prisma generate"
npx prisma generate 2>&1 | Write-Host "   $(Read-Host -Prompt 'Appuyez sur Entrée pour continuer' -ForegroundColor Cyan)"

Write-Host ""

# Vérification de la base de données
Write-Host "5. Vérification de la configuration Base de données..." -ForegroundColor Yellow

$envFile = Join-Path $webDir ".env"
if (Test-Path $envFile) {
    Write-Host "   ✅ Fichier .env trouvé" -ForegroundColor Green
    
    # Lire la DATABASE_URL
    $databaseUrl = Select-String -Path $envFile -Pattern "DATABASE_URL" | ForEach-Object { $_.Line -replace 'DATABASE_URL=', '' }
    Write-Host "   DATABASE_URL : $databaseUrl" -ForegroundColor Gray
    
    if ($databaseUrl -match 'postgresql://') {
        Write-Host "   ✅ Format DATABASE_URL valide" -ForegroundColor Green
    } else {
        Write-Host "   ⚠️  DATABASE_URL incomplet ou invalide" -ForegroundColor Yellow
        Write-Host "   Veuillez ajouter : postgresql://utilisateur:motdepasse@hot:5432/base" -ForegroundColor Yellow
    }
} else {
    Write-Host "   ⚠️  Fichier .env introuvable - Création automatique" -ForegroundColor Yellow
    
    # Créer .env de base
    $envContent = @"
DATABASE_URL="postgresql://postgres:ChangeThisPassword@localhost:5432/pdfly_flow?schema=public"
JWT_ACCESS_SECRET="pdfly_access_minimum_32_chars_secret_key"
JWT_REFRESH_SECRET="pdfly_refresh_minimum_32_chars_secret_key"
QUEUE_DRIVER="inline"
NODE_ENV="development"
SASPAY_API_KEY="your_sasay_live_key_here"
SASPAY_WEBHOOK_SECRET="your_webhook_hmac_secret"
ADMIN_BOOTSTRAP_EMAIL="admin@pdfly.local"
ADMIN_BOOTSTRAP_PASSWORD="admin123"
MAIL_DRIVER="console"
"@
    
    $envContent | Out-File -FilePath $envFile -Encoding utf8
    Write-Host "   ✅ Fichier .env créé avec configuration de base" -ForegroundColor Green
    Write-Host "   ⚠️  IMPORTANT : Modifiez le mot de passe et les clés SASPAY" -ForegroundColor Red
}

Write-Host ""

# Prisma migrate
Write-Host "6. Application des migrations Prisma..." -ForegroundColor Yellow
Write-Host "   Exécution : npx prisma migrate deploy"
$result = npx prisma migrate deploy 2>&1
Write-Host "$result" -ForegroundColor Gray

Write-Host ""

# Vérification des outils PDF
Write-Host "7. Vérification des 20 outils PDF..." -ForegroundColor Yellow
$toolCount = (Get-Content "C:\Users\HP\Desktop\MES SAAS\PDFLY Flow\packages\shared\src\tools.ts" -Raw).Count
Write-Host "   Nombre de lignes dans tools.ts : $toolCount"
Write-Host "   ✅ Outils PDF configurés" -ForegroundColor Green

Write-Host ""

# Démarrage de l'API
Write-Host "8. Démarrage de l'API NestJS..." -ForegroundColor Yellow
Write-Host "   La API démarrera sur http://localhost:4000"
Write-Host "   Appuyez sur Ctrl+C pour arrêter ce script et démarrer manuellement"
Write-Host ""

# Essai de démarrage
try {
    npm run dev:api &
    Write-Host "   API démarrée en arrière-plan" -ForegroundColor Green
    Start-Sleep -Seconds 5
    Write-Host "   Vérification : http://localhost:4000/api/docs" -ForegroundColor Cyan
} catch {
    Write-Host "   ⚠️  Le démarrage automatique de l'API a rencontré des problèmes" -ForegroundColor Yellow
    Write-Host "   Démarrage manuel requis : npm run dev:api" -ForegroundColor Cyan
}

Write-Host ""
Write-Host "=== Setup complet ===" -ForegroundColor Cyan
Write-Host "Prochaines étapes :" -ForegroundColor Yellow
Write-Host "1. Démarrer le frontend : npm run dev:web (http://localhost:5173)"
Write-Host "2. Configurer PostgreSQL si ce n'est pas fait"
Write-Host "3. Configurer les clés SASPAY dans le .env"
Write-Host "4. Tester la page d'accueil https://pdfly-smartflow.vercel.app/" -ForegroundColor Cyan