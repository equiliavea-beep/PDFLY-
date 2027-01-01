import { StrictMode, Component, type ErrorInfo, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "sonner";
import App from "./App";
import { AuthProvider } from "./lib/auth";
import { initConsent } from "./lib/consent";
import "./styles.css";

// Applique un consentement déjà enregistré avant le rendu (aucun script sans accord préalable).
initConsent();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
      staleTime: 15_000,
    },
    mutations: {
      retry: 0,
    },
  },
});

class AppErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error): { error: Error } {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    // Journalisation locale uniquement : aucune donnée sensible n'est envoyée.
    console.error("PDFly Flow — erreur d'affichage", error, info.componentStack);
  }

  render(): ReactNode {
    if (this.state.error) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-white px-6">
          <div className="w-full max-w-md rounded-lg border border-border bg-white p-7 text-center">
            <h1 className="text-xl font-extrabold tracking-[-0.02em]">Une erreur inattendue est survenue</h1>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              L'interface a rencontré un problème. Rechargez la page pour continuer ; vos documents et votre compte ne sont pas affectés.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 inline-flex h-11 items-center justify-center rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-[#3fc7e6]"
            >
              Recharger la page
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <AppErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <AuthProvider>
            <App />
            <Toaster
              position="top-right"
              closeButton
              toastOptions={{
                style: {
                  borderRadius: "10px",
                  border: "1px solid hsl(220 16% 90%)",
                  boxShadow: "none",
                  background: "#ffffff",
                  color: "hsl(222 47% 11%)",
                },
              }}
            />
          </AuthProvider>
        </BrowserRouter>
      </QueryClientProvider>
    </AppErrorBoundary>
  </StrictMode>,
);
