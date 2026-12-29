import type {
  AiFeature,
  AiFeatureDefinition,
  AiRunInput,
  CheckoutInput,
  EntitlementSummary,
  PlanId,
  PublicUser,
  ToolId,
  ToolOptions,
  UploadUrlInput,
} from "@pdfly/shared";

const API_BASE = ((import.meta.env.VITE_API_URL as string | undefined) ?? "/api/v1").replace(/\/+$/, "");

let accessToken: string | null = null;

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

export function getAccessToken(): string | null {
  return accessToken;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly errors?: Array<{ path?: string; message?: string }>;

  constructor(status: number, code: string, message: string, errors?: Array<{ path?: string; message?: string }>) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.errors = errors;
  }
}

interface RequestOptions {
  method?: string;
  body?: unknown;
  skipAuth?: boolean;
  isRetry?: boolean;
  signal?: AbortSignal;
}

async function readError(response: Response): Promise<ApiError> {
  let payload: { message?: unknown; code?: unknown; errors?: unknown } = {};
  try {
    payload = (await response.json()) as typeof payload;
  } catch {
    payload = {};
  }
  const rawMessage = payload.message;
  const message = Array.isArray(rawMessage)
    ? rawMessage.join(" ")
    : typeof rawMessage === "string" && rawMessage
      ? rawMessage
      : `Une erreur est survenue (HTTP ${response.status}).`;
  const errors = Array.isArray(payload.errors)
    ? (payload.errors as Array<{ path?: string; message?: string }>)
    : undefined;
  return new ApiError(response.status, typeof payload.code === "string" ? payload.code : `HTTP_${response.status}`, message, errors);
}

let refreshInFlight: Promise<boolean> | null = null;

export async function refreshAccessToken(): Promise<boolean> {
  if (refreshInFlight) return refreshInFlight;
  refreshInFlight = (async () => {
    try {
      const response = await fetch(`${API_BASE}/auth/refresh`, {
        method: "POST",
        credentials: "include",
        headers: { Accept: "application/json" },
      });
      if (!response.ok) return false;
      const data = (await response.json()) as { accessToken?: string };
      if (!data.accessToken) return false;
      accessToken = data.accessToken;
      return true;
    } catch {
      return false;
    } finally {
      // Permet une nouvelle tentative lors d'un prochain 401.
      setTimeout(() => {
        refreshInFlight = null;
      }, 0);
    }
  })();
  return refreshInFlight;
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (options.body !== undefined) headers["Content-Type"] = "application/json";
  if (!options.skipAuth && accessToken) headers.Authorization = `Bearer ${accessToken}`;

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method: options.method ?? "GET",
      headers,
      credentials: "include",
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: options.signal,
    });
  } catch {
    throw new ApiError(0, "NETWORK_ERROR", "Impossible de joindre le serveur. Vérifiez votre connexion puis réessayez.");
  }

  if (response.status === 401 && !options.skipAuth && !options.isRetry) {
    const refreshed = await refreshAccessToken();
    if (refreshed) {
      return apiRequest<T>(path, { ...options, isRetry: true });
    }
  }

  if (!response.ok) throw await readError(response);
  if (response.status === 204) return undefined as T;
  const text = await response.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

export const api = {
  get: <T>(path: string, options?: RequestOptions) => apiRequest<T>(path, { ...options, method: "GET" }),
  post: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    apiRequest<T>(path, { ...options, method: "POST", body }),
  put: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    apiRequest<T>(path, { ...options, method: "PUT", body }),
  patch: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    apiRequest<T>(path, { ...options, method: "PATCH", body }),
  delete: <T>(path: string, options?: RequestOptions) => apiRequest<T>(path, { ...options, method: "DELETE" }),
};

/* ------------------------------------------------------------------ */
/* Types API                                                           */
/* ------------------------------------------------------------------ */

export interface MeResponse {
  user: PublicUser;
  entitlements: EntitlementSummary;
}

export interface RegisterResponse {
  requiresVerification: boolean;
  email: string;
  devCode?: string;
  /** Vrai si Supabase a ouvert la session immédiatement (confirmation email désactivée). */
  autoConfirmed?: boolean;
}

export interface AuthSessionResponse {
  accessToken: string;
  user: PublicUser;
}

export interface SignedUploadResponse {
  uploadUrl: string;
  method: string;
  headers: Record<string, string>;
  key: string;
  expiresIn: number;
  contentType: string;
}

export interface SerializedDocument {
  id: string;
  originalName: string;
  toolId: string;
  operation: string;
  status: "pending" | "processing" | "completed" | "failed";
  fileSize: number;
  fileType: string;
  resultSize: number | null;
  resultPages: number | null;
  docLanguage: string | null;
  pageFormat: string | null;
  layoutTemplate: string | null;
  options: ToolOptions | Record<string, unknown>;
  note: string | null;
  errorMessage: string | null;
  createdAt: string;
  completedAt: string | null;
  downloadUrl?: string;
}

export interface DocumentsListResponse {
  items: SerializedDocument[];
  total: number;
  limit: number;
  offset: number;
}

export interface TemplateRecord {
  id: string;
  userId: string;
  name: string;
  toolId: string;
  settings: {
    ranges?: string;
    angle?: 90 | 180 | 270;
    layout?: string;
    format?: string;
    language?: string;
  };
  createdAt: string;
  updatedAt: string;
}

export interface SerializedPayment {
  id: string;
  plan: PlanId;
  amount: string;
  currency: string;
  status: "pending" | "success" | "failed" | "cancelled";
  network: string;
  country: string;
  provider: string;
  checkoutUrl: string | null;
  failureReason: string | null;
  createdAt: string;
  paidAt: string | null;
  customerEmail?: string | null;
  customerName?: string | null;
}

export interface CheckoutResponse {
  paymentId: string;
  status: string;
  amount: string;
  currency: string;
  network: string;
  checkoutUrl: string | null;
  requiresConfirmation: boolean;
}

export interface PaymentStatusResponse {
  payment: SerializedPayment;
  subscription: { plan: PlanId; expiresAt: string | null; active: boolean };
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  read: boolean;
  createdAt: string;
}

export interface AiRunResponse {
  feature: AiFeature;
  label: string;
  result: string;
  filename?: string;
  model: string;
  usage: { credits: number; promptTokens: number | null; completionTokens: number | null };
}

export interface AiFeaturesResponse {
  features: AiFeatureDefinition[];
  configured: boolean;
}

/* ------------------------------------------------------------------ */
/* Fonctions métier                                                    */
/* ------------------------------------------------------------------ */

export async function uploadFileToSignedUrl(
  signed: { uploadUrl: string; method: string; headers: Record<string, string> },
  file: File,
): Promise<void> {
  let response: Response;
  try {
    response = await fetch(signed.uploadUrl, {
      method: signed.method || "PUT",
      headers: signed.headers,
      body: file,
    });
  } catch {
    throw new ApiError(0, "UPLOAD_NETWORK_ERROR", `Téléversement de « ${file.name} » impossible. Vérifiez votre connexion.`);
  }
  if (!response.ok) {
    let message = `Le téléversement de « ${file.name} » a échoué (HTTP ${response.status}).`;
    try {
      const data = (await response.json()) as { message?: string };
      if (data.message) message = data.message;
    } catch {
      /* ignore */
    }
    throw new ApiError(response.status, "UPLOAD_FAILED", message);
  }
}

export async function createUploadAndUpload(
  file: File,
  toolId: ToolId,
): Promise<{ key: string; name: string; contentType: string; size: number }> {
  const contentType = file.type || (file.name.toLowerCase().endsWith(".pdf") ? "application/pdf" : "application/octet-stream");
  const input: UploadUrlInput = { toolId, filename: file.name, contentType, sizeBytes: file.size };
  const signed = await api.post<SignedUploadResponse>("/documents/upload-url", input);
  await uploadFileToSignedUrl(signed, file);
  return { key: signed.key, name: file.name, contentType: signed.contentType, size: file.size };
}

export async function deleteDocument(id: string): Promise<{ success: true }> {
  return api.delete(`/documents/${id}`);
}

export async function saveTemplate(input: {
  name: string;
  toolId: string;
  settings: TemplateRecord["settings"];
}): Promise<TemplateRecord> {
  return api.post("/templates", input);
}

export async function updateTemplate(id: string, input: { name: string; toolId: string; settings: TemplateRecord["settings"] }): Promise<TemplateRecord> {
  return api.patch(`/templates/${id}`, input);
}

export async function runAi(input: AiRunInput): Promise<AiRunResponse> {
  return api.post("/ai/run", input);
}

export async function startCheckout(input: CheckoutInput): Promise<CheckoutResponse> {
  return api.post("/payments/checkout", input);
}

export async function markAllNotificationsRead(): Promise<{ updated: number }> {
  return api.post("/notifications/read-all");
}

export async function downloadAdminExport(type: string): Promise<void> {
  const response = await fetch(`${API_BASE}/admin/export/${type}`, {
    headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
    credentials: "include",
  });
  if (response.status === 401) {
    const refreshed = await refreshAccessToken();
    if (refreshed) return downloadAdminExport(type);
  }
  if (!response.ok) throw await readError(response);
  const blob = await response.blob();
  const disposition = response.headers.get("content-disposition") ?? "";
  const match = /filename="([^"]+)"/.exec(disposition);
  const filename = match?.[1] ?? `pdfly-export-${type}.csv`;
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/* Types admin ------------------------------------------------------- */

export interface AdminStats {
  generatedAt: string;
  kpis: {
    users: number;
    documents: number;
    completedDocuments: number;
    payments: number;
    pendingPayments: number;
    revenueByCurrency: Array<{ currency: string; amount: string; count: number }>;
  };
  activeSubscriptions: Array<{ plan: PlanId; label: string; count: number }>;
  mrr: { currency: string; starter: number; pro: number; total: number };
  revenueByMonth: Array<{ month: string; label: string; xof: number; payments: number }>;
  subscriptionsByMonth: Array<{ month: string; label: string; starter: number; pro: number }>;
  docsByDay: Array<{ date: string; label: string; completed: number; failed: number; other: number }>;
  recentPayments: Array<SerializedPayment & { userEmail: string; userName: string }>;
  recentUsers: Array<{ id: string; email: string; fullName: string; role: string; createdAt: string }>;
  recentDocuments: Array<{
    id: string;
    originalName: string;
    operation: string;
    toolId: string;
    status: string;
    fileSize: number;
    createdAt: string;
    userEmail: string;
  }>;
  recentSubscriptions: Array<{
    id: string;
    plan: PlanId;
    status: string;
    expiresAt: string | null;
    createdAt: string;
    userEmail: string;
    userName: string;
  }>;
  latestActivity: Array<{
    id: string;
    action: string;
    toolId: string | null;
    details: unknown;
    createdAt: string;
    userEmail: string | null;
  }>;
}

export interface AdminUserRow {
  id: string;
  email: string;
  fullName: string;
  role: "user" | "admin";
  emailVerified: boolean;
  createdAt: string;
  plan: PlanId;
  planExpiresAt: string | null;
  documentsCount: number;
  paymentsCount: number;
  operationsThisMonth: number;
  aiCreditsUsed: number;
  limits: EntitlementSummary["limits"];
}

export interface AdminActivityRow {
  id: string;
  action: string;
  toolId: string | null;
  details: unknown;
  createdAt: string;
  ip: string | null;
  userEmail: string | null;
  userName: string | null;
}

export interface AdminPaymentRow extends SerializedPayment {
  providerPaymentId: string | null;
  userEmail: string;
  userName: string;
}
