import React, { useCallback, useEffect, useState } from "react";
import { ArrowRight, BarChart3, History, RefreshCw, Table2 } from "lucide-react";
import { api, ApiError } from "../lib/api";
import { formatCurrency, formatTimeShort, formatWeight, todayISO } from "../lib/format";
import type { DashboardSummary, NavSection } from "../types";

interface DashboardPageProps {
  onNavigate: (section: NavSection) => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({ onNavigate }) => {
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getDashboardSummary(todayISO());
      setSummary(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load dashboard data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-charcoal-900">Operational Overview</h1>
          <p className="text-sm text-charcoal-600">
            Live financial and gold processing figures from saved database records.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadDashboard()}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-md border border-ivory-200 bg-white px-3.5 py-2 text-xs font-medium text-charcoal-700 hover:bg-ivory-100 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      {/* Key Metric Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-lg border border-gold-200 bg-white p-5 shadow-sm">
          <div className="text-xs font-semibold uppercase tracking-wider text-charcoal-500">
            Today&apos;s Turnover
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-charcoal-900 tabular-nums">
            {summary ? formatCurrency(summary.today_turnover) : "—"}
          </div>
          <div className="mt-1.5 text-xs text-charcoal-600">
            {summary ? `${summary.today_bills} bill(s) on ${summary.today_date}` : "Loading..."}
          </div>
        </div>

        <div className="rounded-lg border border-ivory-200 bg-white p-5 shadow-sm">
          <div className="text-xs font-semibold uppercase tracking-wider text-charcoal-500">
            This Week&apos;s Turnover
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-charcoal-900 tabular-nums">
            {summary ? formatCurrency(summary.week_turnover) : "—"}
          </div>
          <div className="mt-1.5 text-xs text-charcoal-600">
            {summary
              ? `${summary.week_bills} bill(s) (${summary.week_start} to ${summary.week_end})`
              : "Loading..."}
          </div>
        </div>

        <div className="rounded-lg border border-ivory-200 bg-white p-5 shadow-sm">
          <div className="text-xs font-semibold uppercase tracking-wider text-charcoal-500">
            This Month&apos;s Turnover
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-charcoal-900 tabular-nums">
            {summary ? formatCurrency(summary.month_turnover) : "—"}
          </div>
          <div className="mt-1.5 text-xs text-charcoal-600">
            {summary
              ? `${summary.month_bills} bill(s) (${summary.month_start} to ${summary.month_end})`
              : "Loading..."}
          </div>
        </div>

        <div className="rounded-lg border border-charcoal-800 bg-charcoal-900 p-5 text-white shadow-sm">
          <div className="text-xs font-semibold uppercase tracking-wider text-gold-300">
            Total Bills Recorded
          </div>
          <div className="mt-2 font-mono text-2xl font-bold text-white tabular-nums">
            {summary ? summary.total_bills.toLocaleString("en-IN") : "—"}
          </div>
          <div className="mt-1.5 text-xs text-charcoal-500">
            {summary
              ? `Cumulative: ${formatCurrency(summary.total_turnover_all_time)}`
              : "Loading..."}
          </div>
        </div>
      </div>

      {/* Quick Access Modules */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <button
          type="button"
          onClick={() => onNavigate("gold-entry")}
          className="group flex items-center justify-between rounded-lg border border-ivory-200 bg-white p-4 text-left transition hover:border-gold-400"
        >
          <div className="flex items-center gap-3.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-md bg-gold-50 text-gold-600 border border-gold-200">
              <Table2 className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-semibold text-charcoal-900">Gold Entry Sheet</div>
              <div className="text-xs text-charcoal-600">
                Excel-style manual entry with auto-save
              </div>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 text-charcoal-500 transition group-hover:translate-x-0.5 group-hover:text-gold-600" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate("turnover")}
          className="group flex items-center justify-between rounded-lg border border-ivory-200 bg-white p-4 text-left transition hover:border-gold-400"
        >
          <div className="flex items-center gap-3.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-md bg-gold-50 text-gold-600 border border-gold-200">
              <BarChart3 className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-semibold text-charcoal-900">Turnover Reports</div>
              <div className="text-xs text-charcoal-600">
                Daily, weekly, monthly &amp; PDF/Excel exports
              </div>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 text-charcoal-500 transition group-hover:translate-x-0.5 group-hover:text-gold-600" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate("history")}
          className="group flex items-center justify-between rounded-lg border border-ivory-200 bg-white p-4 text-left transition hover:border-gold-400"
        >
          <div className="flex items-center gap-3.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-md bg-gold-50 text-gold-600 border border-gold-200">
              <History className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-semibold text-charcoal-900">Record History</div>
              <div className="text-xs text-charcoal-600">
                Search, edit, audit trail &amp; permanent records
              </div>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 text-charcoal-500 transition group-hover:translate-x-0.5 group-hover:text-gold-600" />
        </button>
      </div>

      {/* Recent Gold Entries */}
      <div className="rounded-lg border border-ivory-200 bg-white shadow-sm overflow-hidden">
        <div className="flex items-center justify-between border-b border-ivory-200 px-5 py-3.5">
          <h2 className="text-sm font-semibold text-charcoal-900">Recent Gold Entries</h2>
          <button
            type="button"
            onClick={() => onNavigate("history")}
            className="text-xs font-medium text-gold-600 hover:text-gold-700"
          >
            View All History
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-ivory-200 bg-ivory-100 text-xs font-semibold uppercase tracking-wider text-charcoal-600">
                <th className="px-4 py-2.5">S.No</th>
                <th className="px-4 py-2.5">Bill No</th>
                <th className="px-4 py-2.5">Name</th>
                <th className="px-4 py-2.5">Entry Date</th>
                <th className="px-4 py-2.5">Time</th>
                <th className="px-4 py-2.5 text-right">Weight In (g)</th>
                <th className="px-4 py-2.5 text-right">Wastage (g)</th>
                <th className="px-4 py-2.5 text-right">Weight Out (g)</th>
                <th className="px-4 py-2.5 text-right">Amount (₹)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ivory-200">
              {!summary || summary.recent_entries.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-sm text-charcoal-500">
                    {loading
                      ? "Loading recent records..."
                      : "No saved gold entries yet. Open Gold Entry to start recording."}
                  </td>
                </tr>
              ) : (
                summary.recent_entries.map((entry, idx) => (
                  <tr key={entry.id} className="hover:bg-ivory-50">
                    <td className="px-4 py-2.5 font-mono text-xs text-charcoal-500">{idx + 1}</td>
                    <td className="px-4 py-2.5 font-mono font-medium text-charcoal-900">
                      {entry.bill_number}
                    </td>
                    <td className="px-4 py-2.5 text-charcoal-800">{entry.name}</td>
                    <td className="px-4 py-2.5 font-mono text-xs text-charcoal-700">
                      {entry.entry_date}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-xs text-charcoal-700">
                      {formatTimeShort(entry.entry_time)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-charcoal-800">
                      {formatWeight(entry.gold_weight_in)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-charcoal-800">
                      {formatWeight(entry.wastage)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-charcoal-800">
                      {formatWeight(entry.gold_weight_out)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums text-charcoal-900">
                      {formatCurrency(entry.amount)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

