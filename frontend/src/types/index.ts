export type UserRole = "admin" | "operator";

export interface User {
  id: number;
  username: string;
  full_name: string;
  role: UserRole;
  is_active: boolean;
  created_at: string;
}

export interface GoldEntry {
  id: number;
  bill_number: string;
  name: string;
  entry_date: string;
  entry_time: string;
  gold_weight_in: string;
  wastage: string;
  gold_weight_out: string;
  amount: string;
  version: number;
  created_by: number | null;
  updated_by: number | null;
  created_by_name: string | null;
  updated_by_name: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface AuditLog {
  id: number;
  gold_entry_id: number | null;
  bill_number: string;
  action: "CREATE" | "UPDATE" | "DELETE" | "RESTORE";
  changed_by: number | null;
  changed_by_username: string;
  changed_at: string;
  old_values: Record<string, unknown> | null;
  new_values: Record<string, unknown> | null;
  reason: string | null;
}

export interface GoldEntryDetail extends GoldEntry {
  audit_logs: AuditLog[];
}

export interface GoldEntryListResponse {
  items: GoldEntry[];
  total: number;
  page: number;
  page_size: number;
}

export interface DailyTurnoverRow {
  entry_date: string;
  bill_count: number;
  total_amount: string;
}

export interface PeriodComparison {
  label: string;
  current_start: string;
  current_end: string;
  current_amount: string;
  current_bills: number;
  previous_label: string;
  previous_start: string;
  previous_end: string;
  previous_amount: string;
  previous_bills: number;
  difference: string;
  percentage_change: string | null;
}

export type TurnoverPeriodType = "daily" | "weekly" | "monthly" | "custom";

export interface TurnoverReport {
  period_type: TurnoverPeriodType;
  start_date: string;
  end_date: string;
  total_turnover: string;
  bill_count: number;
  daily_summary: DailyTurnoverRow[];
  transactions: GoldEntry[];
  weekly_comparison: PeriodComparison;
  monthly_comparison: PeriodComparison;
}

export interface DashboardSummary {
  today_date: string;
  today_turnover: string;
  today_bills: number;
  week_start: string;
  week_end: string;
  week_turnover: string;
  week_bills: number;
  month_start: string;
  month_end: string;
  month_turnover: string;
  month_bills: number;
  total_bills: number;
  total_turnover_all_time: string;
  recent_entries: GoldEntry[];
}

export interface AppSettings {
  company_name: string;
  software_name: string;
  subtitle: string;
}

export interface BackupRecord {
  id: number;
  filename: string;
  format: string;
  record_count: number;
  file_size_bytes: number;
  created_by: number | null;
  created_at: string;
}

export type NavSection = "dashboard" | "gold-entry" | "turnover" | "history" | "settings";

