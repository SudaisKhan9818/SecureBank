import { clearSession, hasAuthenticatedSession } from "@/lib/auth";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? (process.env.NODE_ENV === "development" ? "http://localhost:5091/api" : "");
let csrfToken: string | null = null;

export class ApiError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message);
    this.name = "ApiError";
  }
}

async function getCsrfToken() {
  if (!API_URL) throw new ApiError("The banking API URL is not configured for this deployment.", 0);
  if (csrfToken) return csrfToken;
  const response = await fetch(`${API_URL}/Auth/csrf`, { credentials: "include", cache: "no-store" });
  if (!response.ok) throw new ApiError("Could not start a secure request. Refresh the page and try again.", response.status);
  const body = await response.json() as { token?: string };
  if (!body.token) throw new ApiError("Could not start a secure request. Refresh the page and try again.", response.status);
  csrfToken = body.token;
  return csrfToken;
}

export async function apiFetch(endpoint: string, options: RequestInit = {}) {
  if (!API_URL) throw new ApiError("The banking API URL is not configured for this deployment.", 0);
  const method = (options.method ?? "GET").toUpperCase();
  const isMutation = !["GET", "HEAD", "OPTIONS", "TRACE"].includes(method);
  const headers = new Headers(options.headers);
  if (options.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  if (isMutation) headers.set("X-CSRF-TOKEN", await getCsrfToken());

  const res = await fetch(`${API_URL}${endpoint}`, {
    ...options,
    method,
    headers,
    credentials: "include",
    cache: "no-store"
  });
  if (!res.ok) {
    const isAuthSubmission = endpoint === "/Auth/login" || endpoint === "/Auth/register";
    if (res.status === 401 && !isAuthSubmission && hasAuthenticatedSession() && typeof window !== "undefined") {
      csrfToken = null;
      clearSession();
      if (window.location.pathname !== "/login") window.location.replace("/login");
    }
    const err = await res.json().catch(() => ({}));
    const message =
      err?.message ||
      err?.title ||
      (Array.isArray(err?.errors)
        ? err.errors.join(" ")
        : err?.errors && typeof err.errors === "object"
          ? Object.values(err.errors).flat().join(" ")
          : null) ||
      `Request failed (${res.status})`;
    throw new ApiError(message, res.status);
  }
  // Antiforgery request tokens are tied to the current principal. Refresh after identity changes.
  if (endpoint === "/Auth/login" || endpoint === "/Auth/register" || endpoint === "/Auth/logout") csrfToken = null;
  if (res.status === 204) return null;
  const contentType = res.headers.get("content-type") ?? "";
  return contentType.includes("application/json") ? res.json() : res.text();
}

// Authentication is established by an HttpOnly API cookie; no credential is returned to JavaScript.
export const login = (email: string, password: string) =>
  apiFetch("/Auth/login", { method: "POST", body: JSON.stringify({ email, password }) });
export const register = (data: unknown) =>
  apiFetch("/Auth/register", { method: "POST", body: JSON.stringify(data) });
export const logout = () => apiFetch("/Auth/logout", { method: "POST" });
export const cancelMyAccount = () => apiFetch("/Account/me", { method: "DELETE" });

// Accounts
export const getMyAccounts = () => apiFetch("/BankAccount/my-account");
export const getBalance = () => apiFetch("/BankAccount/balance");
export const getStatement = () => apiFetch("/BankAccount/statement");
export const getStatementSummary = (year: number, month: number) => apiFetch(`/BankAccount/statement-summary?year=${year}&month=${month}`);
export const searchTransactions = (filters: Record<string, string>) => apiFetch(`/Transaction/search?${new URLSearchParams(filters)}`);
export const updateTransactionCategory = (id: string, category: string, merchantName?: string) => apiFetch(`/Transaction/${id}/category`, { method: "PATCH", body: JSON.stringify({ category, merchantName }) });
export const getCategoryTotals = (year: number, month: number) => apiFetch(`/Transaction/by-category?year=${year}&month=${month}`);
export const getAlerts = () => apiFetch("/Transaction/alerts");
export const getUnreadAlertCount = () => apiFetch("/Transaction/alerts/unread-count");
export const markAlertRead = (id: string) => apiFetch(`/Transaction/alerts/${id}/read`, { method: "POST" });
export const getBills = (status = "upcoming") => apiFetch(`/BillReminder?status=${status}`);
export const createBill = (data: unknown) => apiFetch("/BillReminder", { method: "POST", body: JSON.stringify(data) });
export const markBillPaid = (id: string) => apiFetch(`/BillReminder/${id}/paid`, { method: "PATCH" });
export const deleteBill = (id: string) => apiFetch(`/BillReminder/${id}`, { method: "DELETE" });

// Money requests stay pending until an administrator settles them.
export const requestFunding = (data: unknown) => apiFetch("/Transaction/funding-request", { method: "POST", body: JSON.stringify(data) });
export const requestCashWithdrawal = (data: unknown) => apiFetch("/Transaction/cash-withdrawal-request", { method: "POST", body: JSON.stringify(data) });
export const getPendingSettlementRequests = () => apiFetch("/Transaction/pending-requests");
export const approvePendingSettlement = (transactionId: string) => apiFetch(`/Transaction/approve-pending/${transactionId}`, { method: "POST" });
export const rejectPendingSettlement = (transactionId: string, reason: string) => apiFetch(`/Transaction/reject-pending/${transactionId}`, { method: "POST", body: JSON.stringify({ reason }) });
export const simulateBankConfirmation = (transactionId: string) => apiFetch(`/Transaction/simulate-bank-confirmation/${transactionId}`, { method: "POST" });
export const approveBranchSettlement = (transactionId: string) => apiFetch(`/Transaction/approve-branch/${transactionId}`, { method: "POST" });
export const billPayment = (data: unknown) => apiFetch("/Transaction/bill-payment", { method: "POST", body: JSON.stringify(data) });
export const transfer = (data: unknown) => apiFetch("/Transaction/transfer", { method: "POST", body: JSON.stringify(data) });

// Cards
export const getMyCards = () => apiFetch("/BankCard/my-cards");
export const getCardDetails = (cardId: string) => apiFetch(`/BankCard/details/${cardId}`);
export const createCard = (data: unknown) => apiFetch("/BankCard/create", { method: "POST", body: JSON.stringify(data) });
export const freezeCard = (cardId: string) => apiFetch(`/BankCard/freeze/${cardId}`, { method: "POST" });
export const unfreezeCard = (cardId: string) => apiFetch(`/BankCard/unfreeze/${cardId}`, { method: "POST" });
export const closeCard = (cardId: string) => apiFetch(`/BankCard/${cardId}`, { method: "DELETE" });
export type Guid = string & { readonly __guid: unique symbol };

export type PayWithCardRequest = {
  CardId: Guid; // JSON carries GUIDs as canonical strings; the API binds this to Guid.
  Amount: number;
  IdempotencyKey: string;
  Description?: string | null;
  Category?: string | null;
  MerchantName?: string | null;
};
export const payWithCard = (data: PayWithCardRequest) => apiFetch("/BankCard/pay", { method: "POST", body: JSON.stringify(data) });
