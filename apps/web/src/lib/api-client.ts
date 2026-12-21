/**
 * Typed API client.
 * In production this uses Hono's RPC client: hc<AppType>(...) imported from
 * apps/api (which exports `type AppType = typeof app`). The end-to-end type
 * safety is preserved there; this local fallback keeps apps/web buildable
 * without a cross-app source import in the demo/preview environment.
 * Requests go through the Vite dev proxy (/api -> http://127.0.0.1:8787),
 * never directly to another service from the browser.
 */
const API_BASE_URL = import.meta.env.VITE_API_URL?.replace(/\/+$/, "") || "";

let activeOrgId: string | null = null;
export function setActiveOrgId(orgId: string | null): void { activeOrgId = orgId; }
export function getActiveOrgId(): string | null { return activeOrgId; }

export async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set("Content-Type", "application/json");
  if (activeOrgId) headers.set("X-Kessef-Org-Id", activeOrgId);
  return fetch(`${API_BASE_URL}${path}`, { ...init, headers, credentials: "include" });
}

export type LedgerApiError = {
  code: string;
  message: string;
  totalDebitCentimes?: number;
  totalCreditCentimes?: number;
};

export async function readApiError(res: Response): Promise<LedgerApiError> {
  try {
    const body = (await res.json()) as Partial<LedgerApiError>;
    return {
      code: body.code ?? `HTTP_${res.status}`,
      message: body.message ?? res.statusText,
      totalDebitCentimes: body.totalDebitCentimes,
      totalCreditCentimes: body.totalCreditCentimes,
    };
  } catch {
    return { code: `HTTP_${res.status}`, message: res.statusText };
  }
}

/** Example of the production hc() call shape (see apps/api/src/index.ts AppType):
 *  const res = await api.api.ledger.entries.$post({ json: { fiscalYearId, journalId, entryDate, postImmediately: true, lines } })
 */
export const ledgerApi = {
  createEntry: (payload: unknown) =>
    apiFetch("/api/ledger/entries", { method: "POST", body: JSON.stringify(payload) }),
  listEntries: (qs = "") => apiFetch(`/api/ledger/entries${qs}`),
  balance: (qs = "") => apiFetch(`/api/ledger/reports/balance${qs}`),
  bilan: (qs = "") => apiFetch(`/api/ledger/reports/bilan${qs}`),
  liasse: (qs = "") => apiFetch(`/api/ledger/reports/liasse${qs}`),
  liasse20: (qs = "") => apiFetch(`/api/ledger/reports/liasse20${qs}`),
  calculateAmortissements: (payload: unknown) =>
    apiFetch("/api/ledger/reports/amortissements/calculate", { method: "POST", body: JSON.stringify(payload) }),
  accounts: () => apiFetch("/api/ledger/accounts"),
  journals: () => apiFetch("/api/ledger/journals"),
  bankAccounts: () => apiFetch("/api/ledger/bank/accounts"),
  bankSuggestions: (bankAccountId: string) =>
    apiFetch(`/api/ledger/bank/reconciliation/suggestions?bankAccountId=${encodeURIComponent(bankAccountId)}`),
  bankAutoMatch: (bankAccountId: string) =>
    apiFetch("/api/ledger/bank/reconciliation/auto-match", { method: "POST", body: JSON.stringify({ bankAccountId }) }),
  createImportJob: (payload: { fiscalYear: number; defaultJournalCode?: string; filename?: string; csvText: string }) =>
    apiFetch("/api/ledger/imports", { method: "POST", body: JSON.stringify(payload) }),
  importJobs: () => apiFetch("/api/ledger/imports"),
};

// ---------------------------------------------------------------------------
// Real-mode helpers (production build with VITE_API_URL set, e.g.
// https://api.nexoria.my). In demo/preview builds hasRealApi is false and
// the app keeps its in-memory demo state; these helpers are never called.
// ---------------------------------------------------------------------------

export const hasRealApi = API_BASE_URL.length > 0;

export type ApiUser = { id: string; email: string; fullName: string; locale?: string };
export type AuthResponse = { user: ApiUser; token?: string };
export type MeResponse = {
  user: ApiUser;
  activeOrgId: string | null;
  memberships: Array<{ role: string; organization: { id: string; legalName: string } }>;
};

export async function apiJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await apiFetch(path, init);
  if (!res.ok) {
    const err = await readApiError(res);
    throw new Error(err.message || `HTTP ${res.status}`);
  }
  return (await res.json()) as T;
}

export function apiLogin(email: string, password: string): Promise<AuthResponse> {
  return apiJson<AuthResponse>("/api/auth/login", { method: "POST", body: JSON.stringify({ email, password }) });
}

export function apiRegister(email: string, password: string, fullName: string): Promise<AuthResponse> {
  return apiJson<AuthResponse>("/api/auth/register", { method: "POST", body: JSON.stringify({ email, password, fullName }) });
}

export function apiMe(): Promise<MeResponse> {
  return apiJson<MeResponse>("/api/auth/me");
}

export function apiLogout(): Promise<Response> {
  return apiFetch("/api/auth/logout", { method: "POST" });
}

export function apiSwitchOrg(orgId: string): Promise<unknown> {
  return apiJson("/api/auth/switch-org", { method: "POST", body: JSON.stringify({ orgId }) });
}
