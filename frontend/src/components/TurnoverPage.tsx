import React, { useCallback, useEffect, useState } from "react";
import { Download, FileSpreadsheet, FileText, RefreshCw, TrendingDown, TrendingUp } from "lucide-react";
import { api, ApiError } from "../lib/api";
import { formatCurrency, formatTimeShort, formatWeight, todayISO } from "../lib/format";
import type { PeriodComparison, TurnoverPeriodType, TurnoverReport } from "../types";

const ComparisonCard: React.FC<{ title: string; comp: PeriodComparison }> = ({ title, comp }) => {
  const diffNum = Number(comp.difference);
  const isPositive = diffNum > 0;
  const isNegative = diffNum < 0;

  return (
    <div className="rounded-lg border border-ivory-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-charcoal-500">{title}</h3>
        {comp.percentage_change !== null && (
          <span
            className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-mono text-xs font-semibold ${
              isPositive
                ? "bg-emerald-50 text-emerald-700"
                : isNegative
                  ? "bg-red-50 text-red-700"
                  : "bg-ivory-100 text-charcoal-600"
            }`}
          >
            {isPositive ? (
              <TrendingUp className="h-3 w-3" />
            ) : isNegative ? (
              <TrendingDown className="h-3 w-3" />
            ) : null}
            {isPositive ? "+" : ""}
            {comp.percentage_change}%
          </span>
        )}
      </div>

      <div className="mt-3 grid grid-cols-2 gap-4">
        <div>
          <div className="text-xs text-charcoal-500">{comp.label}</div>
          <div className="mt-0.5 font-mono text-lg font-bold text-charcoal-900 tabular-nums">
            {formatCurrency(comp.current_amount)}
          </div>
          <div className="text-[11px] text-charcoal-500">
            {comp.current_bills} bill(s) &bull; {comp.current_start} to {comp.current_end}
          </div>
        </div>
        <div className="border-l border-ivory-200 pl-4">
          <div className="text-xs text-charcoal-500">{comp.previous_label}</div>
          <div className="mt-0.5 font-mono text-lg font-semibold text-charcoal-700 tabular-nums">
            {formatCurrency(comp.previous_amount)}
          </div>
          <div className="text-[11px] text-charcoal-500">
            {comp.previous_bills} bill(s) &bull; {comp.previous_start} to {comp.previous_end}
          </div>
        </div>
      </div>

      <div className="mt-3 border-t border-ivory-200 pt-2.5 text-xs text-charcoal-600">
        Difference:{" "}
        <span className="font-mono font-semibold text-charcoal-900 tabular-nums">
          {diffNum >= 0 ? "+" : ""}
          {formatCurrency(comp.difference)}
        </span>
      </div>
    </div>
  );
};

export const TurnoverPage: React.FC = () => {
  const [periodType, setPeriodType] = useState<TurnoverPeriodType>("daily");
  const [targetDate, setTargetDate] = useState<string>(todayISO());
  const [startDate, setStartDate] = useState<string>(todayISO());
  const [endDate, setEndDate] = useState<string>(todayISO());

  const [report, setReport] = useState<TurnoverReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState<"excel" | "pdf" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadReport = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getTurnoverReport({
        period_type: periodType,
        target_date: periodType === "custom" ? undefined : targetDate,
        start_date: periodType === "custom" ? startDate : undefined,
        end_date: periodType === "custom" ? endDate : undefined,
      });
      setReport(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load turnover report.");
    } finally {
      setLoading(false);
    }
  }, [periodType, targetDate, startDate, endDate]);

  useEffect(() => {
    void loadReport();
  }, [loadReport]);

  const handleExport = async (kind: "excel" | "pdf") => {
    setExporting(kind);
    setError(null);
    const params = {
      period_type: periodType,
      target_date: periodType === "custom" ? undefined : targetDate,
      start_date: periodType === "custom" ? startDate : undefined,
      end_date: periodType === "custom" ? endDate : undefined,
    };
    try {
      if (kind === "excel") {
        await api.exportTurnoverExcel(params);
      } else {
        await api.exportTurnoverPdf(params);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Export failed.");
    } finally {
      setExporting(null);
    }
  };

  const maxDailyAmount =
    report && report.daily_summary.length > 0
      ? Math.max(...report.daily_summary.map((d) => Number(d.total_amount)), 1)
      : 1;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-charcoal-900">Turnover Reports</h1>
          <p className="text-sm text-charcoal-600">
            Calculated automatically from the Amount (₹) column of saved records in History.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleExport("excel")}
            disabled={exporting !== null || loading}
            className="inline-flex items-center gap-1.5 rounded-md border border-ivory-200 bg-white px-3.5 py-2 text-xs font-semibold text-charcoal-800 hover:bg-ivory-100 disabled:opacity-50"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" />
            {exporting === "excel" ? "Exporting..." : "Export Excel"}
          </button>
          <button
            type="button"
            onClick={() => void handleExport("pdf")}
            disabled={exporting !== null || loading}
            className="inline-flex items-center gap-1.5 rounded-md bg-charcoal-900 px-3.5 py-2 text-xs font-semibold text-gold-200 hover:bg-charcoal-800 disabled:opacity-50"
          >
            <FileText className="h-3.5 w-3.5" />
            {exporting === "pdf" ? "Exporting..." : "Export PDF"}
          </button>
        </div>
      </div>

      {/* Period Selector */}
      <div className="flex flex-wrap items-end justify-between gap-4 rounded-lg border border-ivory-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          {(["daily", "weekly", "monthly", "custom"] as TurnoverPeriodType[]).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPeriodType(p)}
              className={`rounded-md px-3.5 py-2 text-xs font-semibold capitalize transition ${
                periodType === p
                  ? "bg-charcoal-900 text-gold-200"
                  : "border border-ivory-200 bg-ivory-50 text-charcoal-700 hover:bg-ivory-100"
              }`}
            >
              {p === "custom" ? "Custom Date Range" : `${p} Turnover`}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-end gap-3">
          {periodType === "custom" ? (
            <>
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-charcoal-500">
                  From Date
                </label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="rounded-md border border-ivory-200 bg-ivory-50 px-2.5 py-1.5 text-xs text-charcoal-900 outline-none focus:border-gold-500 focus:bg-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-charcoal-500">
                  To Date
                </label>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="rounded-md border border-ivory-200 bg-ivory-50 px-2.5 py-1.5 text-xs text-charcoal-900 outline-none focus:border-gold-500 focus:bg-white"
                />
              </div>
            </>
          ) : (
            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-charcoal-500">
                Reference Date
              </label>
              <input
                type="date"
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
                className="rounded-md border border-ivory-200 bg-ivory-50 px-2.5 py-1.5 text-xs text-charcoal-900 outline-none focus:border-gold-500 focus:bg-white"
              />
            </div>
          )}

          <button
            type="button"
            onClick={() => void loadReport()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-md border border-ivory-200 bg-white px-3 py-1.5 text-xs font-medium text-charcoal-700 hover:bg-ivory-100"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      {/* Primary Summary + Comparisons */}
      {report && (
        <>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <div className="rounded-lg border border-gold-300 bg-charcoal-900 p-5 text-white shadow-sm">
              <div className="text-xs font-semibold uppercase tracking-wider text-gold-300">
                Selected Period Turnover
              </div>
              <div className="mt-2 font-mono text-3xl font-bold text-white tabular-nums">
                {formatCurrency(report.total_turnover)}
              </div>
              <div className="mt-2 flex items-center justify-between text-xs text-ivory-200">
                <span>
                  {report.start_date} to {report.end_date}
                </span>
                <span className="rounded bg-charcoal-800 px-2 py-0.5 font-mono text-gold-200">
                  {report.bill_count} bill(s)
                </span>
              </div>
            </div>

            <ComparisonCard title="Weekly Comparison" comp={report.weekly_comparison} />
            <ComparisonCard title="Monthly Comparison" comp={report.monthly_comparison} />
          </div>

          {/* Date-wise Turnover Summary */}
          <div className="rounded-lg border border-ivory-200 bg-white shadow-sm overflow-hidden">
            <div className="flex items-center justify-between border-b border-ivory-200 px-5 py-3.5">
              <h2 className="text-sm font-semibold text-charcoal-900">Date-wise Turnover Summary</h2>
              <span className="text-xs text-charcoal-500">
                {report.daily_summary.length} active day(s)
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-ivory-200 bg-ivory-100 text-xs font-semibold uppercase tracking-wider text-charcoal-600">
                    <th className="w-16 px-4 py-2.5">S.No</th>
                    <th className="px-4 py-2.5">Entry Date</th>
                    <th className="px-4 py-2.5 text-center">Bills</th>
                    <th className="w-1/3 px-4 py-2.5">Share</th>
                    <th className="px-4 py-2.5 text-right">Daily Turnover (₹)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ivory-200">
                  {report.daily_summary.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-6 text-center text-sm text-charcoal-500">
                        No saved bills found for this reporting period.
                      </td>
                    </tr>
                  ) : (
                    report.daily_summary.map((row, idx) => {
                      const pct = Math.max(4, Math.round((Number(row.total_amount) / maxDailyAmount) * 100));
                      return (
                        <tr key={row.entry_date} className="hover:bg-ivory-50">
                          <td className="px-4 py-2.5 font-mono text-xs text-charcoal-500">{idx + 1}</td>
                          <td className="px-4 py-2.5 font-mono text-xs font-medium text-charcoal-900">
                            {row.entry_date}
                          </td>
                          <td className="px-4 py-2.5 text-center font-mono text-xs text-charcoal-700">
                            {row.bill_count}
                          </td>
                          <td className="px-4 py-2.5">
                            <div className="h-2 w-full rounded-full bg-ivory-100">
                              <div
                                className="h-2 rounded-full bg-gold-500"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums text-charcoal-900">
                            {formatCurrency(row.total_amount)}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Individual Transactions */}
          <div className="rounded-lg border border-ivory-200 bg-white shadow-sm overflow-hidden">
            <div className="flex items-center justify-between border-b border-ivory-200 px-5 py-3.5">
              <h2 className="text-sm font-semibold text-charcoal-900">
                Individual Transactions in Period
              </h2>
              <span className="inline-flex items-center gap-1 text-xs text-charcoal-500">
                <Download className="h-3.5 w-3.5" />
                Included in Excel &amp; PDF exports
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-ivory-200 bg-ivory-100 font-semibold uppercase tracking-wider text-charcoal-600">
                    <th className="px-4 py-2.5">S.No</th>
                    <th className="px-4 py-2.5">Bill Number</th>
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
                  {report.transactions.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-4 py-8 text-center text-sm text-charcoal-500">
                        <div>No transactions recorded in the selected date range ({report.start_date} to {report.end_date}).</div>
                        {periodType === "daily" && (
                          <div className="mt-2.5 flex items-center justify-center gap-2">
                            <button
                              type="button"
                              onClick={() => setPeriodType("weekly")}
                              className="rounded border border-ivory-200 bg-ivory-50 px-3 py-1 text-xs font-medium text-charcoal-700 hover:bg-ivory-100"
                            >
                              View Weekly
                            </button>
                            <button
                              type="button"
                              onClick={() => setPeriodType("monthly")}
                              className="rounded border border-ivory-200 bg-ivory-50 px-3 py-1 text-xs font-medium text-charcoal-700 hover:bg-ivory-100"
                            >
                              View Monthly
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ) : (
                    report.transactions.map((entry, idx) => (
                      <tr key={entry.id} className="hover:bg-ivory-50">
                        <td className="px-4 py-2.5 font-mono text-charcoal-500">{idx + 1}</td>
                        <td className="px-4 py-2.5 font-mono font-medium text-charcoal-900">
                          {entry.bill_number}
                        </td>
                        <td className="px-4 py-2.5 text-charcoal-800">{entry.name}</td>
                        <td className="px-4 py-2.5 font-mono text-charcoal-700">{entry.entry_date}</td>
                        <td className="px-4 py-2.5 font-mono text-charcoal-700">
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
        </>
      )}
    </div>
  );
};

