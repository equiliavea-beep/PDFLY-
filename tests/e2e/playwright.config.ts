import { defineConfig, devices } from "@playwright/test";

/**
 * Tests E2E Playwright — nécessitent la stack complète démarrée :
 *   - PostgreSQL migré + seed admin optionnel
 *   - API NestJS (http://localhost:4000) avec QUEUE_DRIVER=inline, STORAGE_DRIVER=local
 *   - AUTH_EXPOSE_DEV_CODES=true, MAIL_DRIVER=console, NODE_ENV=development
 *     (uniquement pour récupérer l'OTP de vérification d'email dans l'interface)
 *   - Frontend Vite (http://localhost:5173) ou build servi par Nginx
 *
 * Lancement :
 *   E2E_BASE_URL=http://localhost:5173 npm run test:e2e
 *
 * Les tests ne sont PAS exécutés automatiquement en l'absence des services.
 */
const baseURL = process.env.E2E_BASE_URL || "http://localhost:5173";

export default defineConfig({
  testDir: __dirname,
  outputDir: "./test-results",
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: process.env.CI ? [["list"], ["html", { open: "never", outputFolder: "./playwright-report" }]] : "list",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
    actionTimeout: 15_000,
    locale: "fr-FR",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
});
