import type {
  AppSettings,
  AuditLog,
  BackupRecord,
  DashboardSummary,
  GoldEntry,
  GoldEntryDetail,
  GoldEntryListResponse,
  TurnoverPeriodType,
  TurnoverReport,
  User,
} from "../types";

const API_ORIGIN = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/+$/, "");
const TOKEN_KEY = "mana_auth_token";
const USER_KEY = "mana_auth_user";

export class ApiError extends Error {
  status: number;
  isNetworkOrServerError: boolean;

  constructor(message: string, status: number, isNetworkOrServerError = false) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.isNetworkOrServerError = isNetworkOrServerError;
  }
}

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function getStoredUser(): User | null {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? (JSON.parse(raw) as User) : null;
  } catch {
    return null;
  }
}

export function storeAuth(token: string, user: User): void {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearAuth(): void {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

type UnauthorizedHandler = () => void;
let onUnauthorized: UnauthorizedHandler | null = null;

export function setUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  onUnauthorized = handler;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(init.headers);
  if (!headers.has("Content-Type") && init.body !== undefined) {
    headers.set("Content-Type", "application/json");
  }
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  let res: Response;
  try {
    res = await fetch(`${API_ORIGIN}/api/v1${path}`, { ...init, headers });
  } catch {
    throw new ApiError("Network unreachable. Changes saved locally.", 0, true);
  }

  if (res.status === 401 && path !== "/auth/login") {
    clearAuth();
    onUnauthorized?.();
    throw new ApiError("Session expired. Please sign in again.", 401, false);
  }

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (typeof data?.detail === "string") {
        message = data.detail;
      } else if (Array.isArray(data?.detail) && data.detail.length > 0) {
        message = data.detail.map((d: { msg?: string }) => d.msg || "Validation error").join("; ");
      }
    } catch {
      // ignore json parse failure
    }
    throw new ApiError(message, res.status, res.status >= 500);
  }

  if (res.status === 204) {
    return undefined as T;
  }
  return (await res.json()) as T;
}

export async function downloadAuthenticatedFile(apiPath: string, fallbackFilename: string): Promise<void> {
  const token = getStoredToken();
  const res = await fetch(`${API_ORIGIN}/api/v1${apiPath}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) {
    throw new ApiError(`Download failed (${res.status})`, res.status, res.status >= 500);
  }
  const blob = await res.blob();
  const disposition = res.headers.get("Content-Disposition") || "";
  const match = disposition.match(/filename="?([^"]+)"?/i);
  const filename = match?.[1] || fallbackFilename;

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export interface GoldEntryPayload {
  bill_number: string;
  name: string;
  entry_date: string;
  entry_time: string;
  gold_weight_in: string;
  wastage: string;
  gold_weight_out: string;
  amount: string;
}

export interface GoldEntryQueryParams {
  bill_number?: string;
  name?: string;
  q?: string;
  entry_date?: string;
  start_date?: string;
  end_date?: string;
  sort_by?: "entry_date" | "bill_number" | "amount" | "created_at";
  sort_dir?: "asc" | "desc";
  page?: number;
  page_size?: number;
}

function buildQuery(params: Record<string, string | number | undefined>): string {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== "") {
      qs.set(k, String(v));
    }
  }
  const str = qs.toString();
  return str ? `?${str}` : "";
}

export const api = {
  async health(): Promise<boolean> {
    try {
      const res = await fetch(`${API_ORIGIN}/api/health`);
      return res.ok;
    } catch {
      return false;
    }
  },

  login(username: string, password: string) {
    return request<{ access_token: string; token_type: string; user: User }>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ username, password }),
    });
  },

  me() {
    return request<User>("/auth/me");
  },

  changePassword(current_password: string, new_password: string) {
    return request<{ message: string }>("/auth/change-password", {
      method: "POST",
      body: JSON.stringify({ current_password, new_password }),
    });
  },

  listUsers() {
    return request<User[]>("/users");
  },

  createUser(payload: { username: string; full_name: string; password: string; role: "admin" | "operator" }) {
    return request<User>("/users", { method: "POST", body: JSON.stringify(payload) });
  },

  updateUser(id: number, payload: { full_name?: string; role?: "admin" | "operator"; is_active?: boolean; password?: string }) {
    return request<User>(`/users/${id}`, { method: "PATCH", body: JSON.stringify(payload) });
  },

  listGoldEntries(params: GoldEntryQueryParams = {}) {
    return request<GoldEntryListResponse>(`/gold-entries${buildQuery(params as Record<string, string | number | undefined>)}`);
  },

  checkBillNumber(bill_number: string, exclude_id?: number) {
    return request<{ available: boolean; existing_id: number | null }>(
      `/gold-entries/check-bill${buildQuery({ bill_number, exclude_id })}`,
    );
  },

  createGoldEntry(payload: GoldEntryPayload) {
    return request<GoldEntry>("/gold-entries", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  updateGoldEntry(id: number, payload: Partial<GoldEntryPayload> & { expected_version?: number }) {
    return request<GoldEntry>(`/gold-entries/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  },

  deleteGoldEntry(id: number, reason?: string) {
    return request<{ message: string; id: number }>(`/gold-entries/${id}`, {
      method: "DELETE",
      body: JSON.stringify({ reason: reason || null }),
    });
  },

  getGoldEntryDetail(id: number) {
    return request<GoldEntryDetail>(`/gold-entries/${id}`);
  },

  listAuditLogs(bill_number?: string) {
    return request<AuditLog[]>(`/audit-logs${buildQuery({ bill_number })}`);
  },

  getDashboardSummary(ref_date?: string) {
    return request<DashboardSummary>(`/turnover/dashboard${buildQuery({ ref_date })}`);
  },

  getTurnoverReport(params: {
    period_type: TurnoverPeriodType;
    target_date?: string;
    start_date?: string;
    end_date?: string;
  }) {
    return request<TurnoverReport>(`/turnover${buildQuery(params)}`);
  },

  exportHistoryExcel(params: GoldEntryQueryParams) {
    return downloadAuthenticatedFile(
      `/gold-entries/export/excel${buildQuery(params as Record<string, string | number | undefined>)}`,
      "mana_history.xlsx",
    );
  },

  exportHistoryPdf(params: GoldEntryQueryParams) {
    return downloadAuthenticatedFile(
      `/gold-entries/export/pdf${buildQuery(params as Record<string, string | number | undefined>)}`,
      "mana_history.pdf",
    );
  },

  exportTurnoverExcel(params: {
    period_type: TurnoverPeriodType;
    target_date?: string;
    start_date?: string;
    end_date?: string;
  }) {
    return downloadAuthenticatedFile(`/turnover/export/excel${buildQuery(params)}`, "mana_turnover.xlsx");
  },

  exportTurnoverPdf(params: {
    period_type: TurnoverPeriodType;
    target_date?: string;
    start_date?: string;
    end_date?: string;
  }) {
    return downloadAuthenticatedFile(`/turnover/export/pdf${buildQuery(params)}`, "mana_turnover.pdf");
  },

  getSettings() {
    return request<AppSettings>("/settings");
  },

  updateSettings(payload: AppSettings) {
    return request<AppSettings>("/settings", { method: "PUT", body: JSON.stringify(payload) });
  },

  listBackups() {
    return request<BackupRecord[]>("/backups");
  },

  createBackup(fmt: "json" | "xlsx") {
    return request<BackupRecord>(`/backups?fmt=${fmt}`, { method: "POST" });
  },

  downloadBackup(id: number, filename: string) {
    return downloadAuthenticatedFile(`/backups/${id}/download`, filename);
  },
};

