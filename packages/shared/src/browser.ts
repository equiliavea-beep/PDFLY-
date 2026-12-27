/**
 * Point d'entrée navigateur du catalogue partagé.
 * Identique à l'index serveur, SANS `security.ts` (qui dépend du module Node `crypto`).
 * Utilisé par l'alias Vite `@pdfly/shared` → packages/shared/src/browser.ts.
 */
export * from "./core";
export * from "./plans";
export * from "./tools";
export * from "./saspay";
export * from "./ai";
export * from "./entitlements";
export * from "./schemas";
