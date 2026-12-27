import { expect, test } from "@playwright/test";

test.describe("Pages publiques PDFly Flow", () => {
  test("la page d'accueil affiche le hero, les outils, les tarifs et le pied de page légal", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("h1").first()).toBeVisible();
    await expect(page.getByRole("link", { name: /Outils/i }).first()).toBeVisible();
    await expect(page.getByRole("link", { name: /Tarifs/i }).first()).toBeVisible();
    await expect(page.getByRole("contentinfo")).toContainText(/Mentions légales/i);
    await expect(page.getByRole("contentinfo")).toContainText(/Confidentialité/i);
  });

  test("le catalogue d'outils liste les 12 outils et signale les outils à venir", async ({ page }) => {
    await page.goto("/tools");
    await expect(page.getByRole("heading", { name: /Fusionner PDF/i }).first()).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole("heading", { name: /Protéger PDF/i }).first()).toBeVisible();
    await expect(page.getByText(/Bientôt/i).first()).toBeVisible();

    // Recherche via le paramètre ?q=
    await page.goto("/tools?q=filigrane");
    await expect(page.getByRole("heading", { name: /Filigrane/i }).first()).toBeVisible();
    await expect(page.getByRole("heading", { name: /Fusionner PDF/i })).toHaveCount(0);
  });

  test("la page Tarifs affiche les trois offres et leurs prix exacts", async ({ page }) => {
    await page.goto("/pricing");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    for (const name of ["Free", "Starter", "Pro"]) {
      await expect(page.getByText(name, { exact: true }).first()).toBeVisible();
    }
    await expect(page.getByText(/1\s?304 FCFA/).first()).toBeVisible();
    await expect(page.getByText(/1\s?967 FCFA/).first()).toBeVisible();
    await expect(page.getByText(/0 FCFA/).first()).toBeVisible();
  });

  test("un visiteur non connecté qui choisit Starter est redirigé vers la connexion", async ({ page }) => {
    await page.goto("/pricing");
    await page.getByRole("button", { name: /Choisir Starter/i }).first().click();
    await expect(page).toHaveURL(/\/login\?next=/);
    await expect(page.getByRole("heading", { name: /Bon retour parmi nous/i })).toBeVisible();
  });

  test("les pages légales sont rendues sans placeholder de gabarit", async ({ page }) => {
    for (const doc of ["mentions-legales", "cgv", "confidentialite"]) {
      await page.goto(`/legal/${doc}`);
      const body = await page.locator("body").innerText();
      expect(body).not.toMatch(/\{\{[^}]+\}\}/);
      await expect(page.getByText(/À finaliser par l'exploitant/i).first()).toBeVisible();
    }
    await page.goto("/legal/cgv");
    await expect(page.getByText(/1 304 FCFA/).first()).toBeVisible();
    await expect(page.getByText(/1 967 FCFA/).first()).toBeVisible();
  });

  test("une URL inconnue affiche la page 404", async ({ page }) => {
    await page.goto("/cette-page-n-existe-pas");
    await expect(page.getByText(/Erreur 404/i)).toBeVisible();
    await expect(page.getByRole("link", { name: /Retour à l'accueil/i })).toBeVisible();
  });

  test("les routes protégées redirigent vers /login", async ({ page }) => {
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login\?next=%2Fdashboard/);
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/login\?next=%2Fadmin/);
  });
});
