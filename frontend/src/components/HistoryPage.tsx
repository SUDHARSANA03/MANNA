import React, { useCallback, useEffect, useState } from "react";
import {
  ArrowUpDown,
  Eye,
  FileSpreadsheet,
  FileText,
  History as HistoryIcon,
  Pencil,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { api, ApiError } from "../lib/api";
import { formatCurrency, formatDateTime, formatTimeShort, formatWeight } from "../lib/format";
import type { AuditLog, GoldEntry, GoldEntryDetail } from "../types";
import { ConfirmModal } from "./ConfirmModal";

type SortBy = "entry_date" | "bill_number" | "amount";
type SortDir = "asc" | "desc";

export const HistoryPage: React.FC = () => {
  const [tab, setTab] = useState<"records" | "audit">("records");

  // Records state
  const [entries, setEntries] = useState<GoldEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 25;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters & sorting
  const [billSearch, setBillSearch] = useState("");
  const [nameSearch, setNameSearch] = useState("");
  const [entryDate, setEntryDate] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [sortBy, setSortBy] = useState<SortBy>("entry_date");
  const [sortDir, setSortDir] = useState<SortDir>("desc");

  // Detail / Edit modal
  const [selectedDetail, setSelectedDetail] = useState<GoldEntryDetail | null>(null);
  const [editMode, setEditMode] = useState(false);
  const [editForm, setEditForm] = useState({
    bill_number: "",
    name: "",
    entry_date: "",
    entry_time: "",
    gold_weight_in: "",
    wastage: "",
    gold_weight_out: "",
    amount: "",
  });
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  // Delete confirmation
  const [deleteTarget, setDeleteTarget] = useState<GoldEntry | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Audit log tab
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [auditSearch, setAuditSearch] = useState("");
  const [auditLoading, setAuditLoading] = useState(false);

  const [exporting, setExporting] = useState<"excel" | "pdf" | null>(null);

  const buildFilterParams = useCallback(
    () => ({
      bill_number: billSearch.trim() || undefined,
      name: nameSearch.trim() || undefined,
      entry_date: entryDate || undefined,
      start_date: startDate || undefined,
      end_date: endDate || undefined,
      sort_by: sortBy,
      sort_dir: sortDir,
    }),
    [billSearch, nameSearch, entryDate, startDate, endDate, sortBy, sortDir],
  );

  const loadEntries = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.listGoldEntries({
        ...buildFilterParams(),
        page,
        page_size: pageSize,
      });
      setEntries(res.items);
      setTotal(res.total);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load history.");
    } finally {
      setLoading(false);
    }
  }, [buildFilterParams, page]);

  const loadAudits = useCallback(async () => {
    setAuditLoading(true);
    try {
      const logs = await api.listAuditLogs(auditSearch.trim() || undefined);
      setAuditLogs(logs);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load audit trail.");
    } finally {
      setAuditLoading(false);
    }
  }, [auditSearch]);

  useEffect(() => {
    if (tab === "records") {
      void loadEntries();
    } else {
      void loadAudits();
    }
  }, [tab, loadEntries, loadAudits]);

  const openRecord = async (entryId: number, startInEditMode = false) => {
    setEditError(null);
    try {
      const detail = await api.getGoldEntryDetail(entryId);
      setSelectedDetail(detail);
      setEditMode(startInEditMode);
      setEditForm({
        bill_number: detail.bill_number,
        name: detail.name,
        entry_date: detail.entry_date,
        entry_time: formatTimeShort(detail.entry_time),
        gold_weight_in: detail.gold_weight_in,
        wastage: detail.wastage,
        gold_weight_out: detail.gold_weight_out,
        amount: detail.amount,
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load record details.");
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDetail) return;
    setSavingEdit(true);
    setEditError(null);
    try {
      await api.updateGoldEntry(selectedDetail.id, {
        ...editForm,
        expected_version: selectedDetail.version,
      });
      const refreshed = await api.getGoldEntryDetail(selectedDetail.id);
      setSelectedDetail(refreshed);
      setEditMode(false);
      await loadEntries();
    } catch (err) {
      setEditError(err instanceof ApiError ? err.message : "Failed to save changes.");
    } finally {
      setSavingEdit(false);
    }
  };

  const confirmDelete = async (reason?: string) => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.deleteGoldEntry(deleteTarget.id, reason);
      if (selectedDetail?.id === deleteTarget.id) {
        setSelectedDetail(null);
      }
      setDeleteTarget(null);
      await loadEntries();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to delete record.");
    } finally {
      setDeleting(false);
    }
  };

  const toggleSort = (col: SortBy) => {
    setPage(1);
    if (sortBy === col) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(col);
      setSortDir("desc");
    }
  };

  const handleExport = async (kind: "excel" | "pdf") => {
    setExporting(kind);
    try {
      if (kind === "excel") {
        await api.exportHistoryExcel(buildFilterParams());
      } else {
        await api.exportHistoryPdf(buildFilterParams());
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Export failed.");
    } finally {
      setExporting(null);
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-charcoal-900">History &amp; Audit Trail</h1>
          <p className="text-sm text-charcoal-600">
            Permanent record archive. Edits and deletions automatically update Turnover reports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleExport("excel")}
            disabled={exporting !== null}
            className="inline-flex items-center gap-1.5 rounded-md border border-ivory-200 bg-white px-3.5 py-2 text-xs font-semibold text-charcoal-800 hover:bg-ivory-100 disabled:opacity-50"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" />
            {exporting === "excel" ? "Exporting..." : "Export Excel"}
          </button>
          <button
            type="button"
            onClick={() => void handleExport("pdf")}
            disabled={exporting !== null}
            className="inline-flex items-center gap-1.5 rounded-md bg-charcoal-900 px-3.5 py-2 text-xs font-semibold text-gold-200 hover:bg-charcoal-800 disabled:opacity-50"
          >
            <FileText className="h-3.5 w-3.5" />
            {exporting === "pdf" ? "Exporting..." : "Export PDF"}
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-ivory-200">
        <button
          type="button"
          onClick={() => setTab("records")}
          className={`border-b-2 px-4 py-2 text-xs font-semibold uppercase tracking-wider transition ${tab === "records"
              ? "border-gold-500 text-charcoal-900"
              : "border-transparent text-charcoal-500 hover:text-charcoal-800"
            }`}
        >
          Saved Records ({total})
        </button>
        <button
          type="button"
          onClick={() => setTab("audit")}
          className={`inline-flex items-center gap-1.5 border-b-2 px-4 py-2 text-xs font-semibold uppercase tracking-wider transition ${tab === "audit"
              ? "border-gold-500 text-charcoal-900"
              : "border-transparent text-charcoal-500 hover:text-charcoal-800"
            }`}
        >
          <HistoryIcon className="h-3.5 w-3.5" />
          Edit &amp; Deletion Audit Log
        </button>
      </div>

      {error && (
        <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      {tab === "records" ? (
        <>
          {/* Filter Bar */}
          <div className="grid grid-cols-1 gap-3 rounded-lg border border-ivory-200 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-6">
            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-charcoal-500">
                Bill Number
              </label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-charcoal-500" />
                <input
                  type="text"
                  value={billSearch}
                  onChange={(e) => {
                    setPage(1);
                    setBillSearch(e.target.value);
                  }}
                  placeholder="Bill no..."
                  className="w-full rounded-md border border-ivory-200 bg-ivory-50 py-1.5 pl-8 pr-2 text-xs outline-none focus:border-gold-500 focus:bg-white"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-charcoal-500">
                Name
              </label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-charcoal-500" />
                <input
                  type="text"
                  value={nameSearch}
                  onChange={(e) => {
                    setPage(1);
                    setNameSearch(e.target.value);
                  }}
                  placeholder="Party name..."
                  className="w-full rounded-md border border-ivory-200 bg-ivory-50 py-1.5 pl-8 pr-2 text-xs outline-none focus:border-gold-500 focus:bg-white"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-charcoal-500">
                Exact Entry Date
              </label>
              <input
                type="date"
                value={entryDate}
                onChange={(e) => {
                  setPage(1);
                  setEntryDate(e.target.value);
                }}
                className="w-full rounded-md border border-ivory-200 bg-ivory-50 px-2.5 py-1.5 text-xs outline-none focus:border-gold-500 focus:bg-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-charcoal-500">
                Range From
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => {
                  setPage(1);
                  setStartDate(e.target.value);
                }}
                className="w-full rounded-md border border-ivory-200 bg-ivory-50 px-2.5 py-1.5 text-xs outline-none focus:border-gold-500 focus:bg-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-charcoal-500">
                Range To
              </label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => {
                  setPage(1);
                  setEndDate(e.target.value);
                }}
                className="w-full rounded-md border border-ivory-200 bg-ivory-50 px-2.5 py-1.5 text-xs outline-none focus:border-gold-500 focus:bg-white"
              />
            </div>

            <div className="flex items-end gap-2">
              <div className="flex-1">
                <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-charcoal-500">
                  Sort
                </label>
                <select
                  value={`${sortBy}:${sortDir}`}
                  onChange={(e) => {
                    const [col, dir] = e.target.value.split(":") as [SortBy, SortDir];
                    setPage(1);
                    setSortBy(col);
                    setSortDir(dir);
                  }}
                  className="w-full rounded-md border border-ivory-200 bg-ivory-50 px-2 py-1.5 text-xs outline-none focus:border-gold-500 focus:bg-white"
                >
                  <option value="entry_date:desc">Date (Newest)</option>
                  <option value="entry_date:asc">Date (Oldest)</option>
                  <option value="bill_number:asc">Bill No (A-Z)</option>
                  <option value="bill_number:desc">Bill No (Z-A)</option>
                  <option value="amount:desc">Amount (High-Low)</option>
                  <option value="amount:asc">Amount (Low-High)</option>
                </select>
              </div>
              {(billSearch || nameSearch || entryDate || startDate || endDate) && (
                <button
                  type="button"
                  onClick={() => {
                    setBillSearch("");
                    setNameSearch("");
                    setEntryDate("");
                    setStartDate("");
                    setEndDate("");
                    setPage(1);
                  }}
                  className="rounded-md border border-ivory-200 px-2.5 py-1.5 text-xs text-charcoal-600 hover:bg-ivory-100"
                >
                  Reset
                </button>
              )}
            </div>
          </div>

          {/* Records Table */}
          <div className="rounded-lg border border-ivory-200 bg-white shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-ivory-200 bg-charcoal-900 text-ivory-100 uppercase tracking-wider">
                    <th className="px-3.5 py-3">S.No</th>
                    <th className="px-3.5 py-3">
                      <button
                        type="button"
                        onClick={() => toggleSort("bill_number")}
                        className="inline-flex items-center gap-1 hover:text-gold-300"
                      >
                        Bill No
                        <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="px-3.5 py-3">Name</th>
                    <th className="px-3.5 py-3">
                      <button
                        type="button"
                        onClick={() => toggleSort("entry_date")}
                        className="inline-flex items-center gap-1 hover:text-gold-300"
                      >
                        Entry Date
                        <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="px-3.5 py-3">Time</th>
                    <th className="px-3.5 py-3 text-right">Weight In (g)</th>
                    <th className="px-3.5 py-3 text-right">Wastage (g)</th>
                    <th className="px-3.5 py-3 text-right">Weight Out (g)</th>
                    <th className="px-3.5 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => toggleSort("amount")}
                        className="inline-flex items-center gap-1 hover:text-gold-300"
                      >
                        Amount (₹)
                        <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="px-3.5 py-3 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ivory-200">
                  {loading ? (
                    <tr>
                      <td colSpan={10} className="px-4 py-8 text-center text-sm text-charcoal-500">
                        Loading saved records...
                      </td>
                    </tr>
                  ) : entries.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="px-4 py-8 text-center text-sm text-charcoal-500">
                        No matching gold entry records found.
                      </td>
                    </tr>
                  ) : (
                    entries.map((entry, idx) => (
                      <tr key={entry.id} className="hover:bg-ivory-50">
                        <td className="px-3.5 py-2.5 font-mono text-charcoal-500">
                          {(page - 1) * pageSize + idx + 1}
                        </td>
                        <td className="px-3.5 py-2.5 font-mono font-semibold text-charcoal-900">
                          <button
                            type="button"
                            onClick={() => void openRecord(entry.id, false)}
                            className="underline decoration-gold-300 underline-offset-2 hover:text-gold-600"
                          >
                            {entry.bill_number}
                          </button>
                        </td>
                        <td className="px-3.5 py-2.5 text-charcoal-800">{entry.name}</td>
                        <td className="px-3.5 py-2.5 font-mono text-charcoal-700">{entry.entry_date}</td>
                        <td className="px-3.5 py-2.5 font-mono text-charcoal-700">
                          {formatTimeShort(entry.entry_time)}
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-mono tabular-nums text-charcoal-800">
                          {formatWeight(entry.gold_weight_in)}
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-mono tabular-nums text-charcoal-800">
                          {formatWeight(entry.wastage)}
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-mono tabular-nums text-charcoal-800">
                          {formatWeight(entry.gold_weight_out)}
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-mono font-semibold tabular-nums text-charcoal-900">
                          {formatCurrency(entry.amount)}
                        </td>
                        <td className="px-3.5 py-2.5">
                          <div className="flex items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={() => void openRecord(entry.id, false)}
                              title="Open record & audit log"
                              className="rounded p-1.5 text-charcoal-600 hover:bg-ivory-100 hover:text-charcoal-900"
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void openRecord(entry.id, true)}
                              title="Edit record"
                              className="rounded p-1.5 text-charcoal-600 hover:bg-gold-50 hover:text-gold-700"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(entry)}
                              title="Delete record"
                              className="rounded p-1.5 text-charcoal-500 hover:bg-red-50 hover:text-red-700"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            <div className="flex items-center justify-between border-t border-ivory-200 bg-ivory-50 px-4 py-2.5 text-xs text-charcoal-600">
              <span>
                Page {page} of {totalPages} ({total} total records)
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="rounded border border-ivory-200 bg-white px-2.5 py-1 hover:bg-ivory-100 disabled:opacity-40"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="rounded border border-ivory-200 bg-white px-2.5 py-1 hover:bg-ivory-100 disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          </div>
        </>
      ) : (
        /* Audit Log View */
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3 rounded-lg border border-ivory-200 bg-white p-3.5 shadow-sm">
            <div className="relative w-72">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-charcoal-500" />
              <input
                type="text"
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                placeholder="Filter audit log by Bill Number..."
                className="w-full rounded-md border border-ivory-200 bg-ivory-50 py-1.5 pl-8 pr-2.5 text-xs outline-none focus:border-gold-500 focus:bg-white"
              />
            </div>
            <span className="text-xs text-charcoal-500">Showing latest {auditLogs.length} audit events</span>
          </div>

          <div className="rounded-lg border border-ivory-200 bg-white shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-ivory-200 bg-ivory-100 font-semibold uppercase tracking-wider text-charcoal-600">
                    <th className="px-4 py-2.5">Timestamp</th>
                    <th className="px-4 py-2.5">Action</th>
                    <th className="px-4 py-2.5">Bill Number</th>
                    <th className="px-4 py-2.5">Employee</th>
                    <th className="px-4 py-2.5">Details / Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ivory-200">
                  {auditLoading ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-6 text-center text-charcoal-500">
                        Loading audit logs...
                      </td>
                    </tr>
                  ) : auditLogs.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-6 text-center text-charcoal-500">
                        No audit events recorded yet.
                      </td>
                    </tr>
                  ) : (
                    auditLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-ivory-50">
                        <td className="px-4 py-2.5 font-mono text-charcoal-600">
                          {formatDateTime(log.changed_at)}
                        </td>
                        <td className="px-4 py-2.5">
                          <span
                            className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${log.action === "CREATE"
                                ? "bg-emerald-50 text-emerald-700"
                                : log.action === "UPDATE"
                                  ? "bg-gold-100 text-gold-700"
                                  : "bg-red-50 text-red-700"
                              }`}
                          >
                            {log.action}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 font-mono font-medium text-charcoal-900">
                          {log.bill_number}
                        </td>
                        <td className="px-4 py-2.5 text-charcoal-700">@{log.changed_by_username}</td>
                        <td className="px-4 py-2.5 text-charcoal-600">
                          {log.reason && <div className="mb-1 font-medium text-red-700">Reason: {log.reason}</div>}
                          {log.new_values && (
                            <span className="font-mono text-[11px]">
                              {String(log.new_values.name ?? "")} &bull;{" "}
                              {String(log.new_values.entry_date ?? "")}{" "}
                              {String(log.new_values.entry_time ?? "").slice(0, 5)} &bull; In:{" "}
                              {String(log.new_values.gold_weight_in ?? "")}g &bull; Wastage:{" "}
                              {String(log.new_values.wastage ?? "")}g &bull; Out:{" "}
                              {String(log.new_values.gold_weight_out ?? "")}g &bull; Amount: ₹
                              {String(log.new_values.amount ?? "")}
                            </span>
                          )}
                          {!log.new_values && log.old_values && (
                            <span className="font-mono text-[11px] text-charcoal-500">
                              Previous: {String(log.old_values.name ?? "")} &bull;{" "}
                              {String(log.old_values.entry_date ?? "")}{" "}
                              {String(log.old_values.entry_time ?? "").slice(0, 5)} &bull; In:{" "}
                              {String(log.old_values.gold_weight_in ?? "")}g &bull; Wastage:{" "}
                              {String(log.old_values.wastage ?? "")}g &bull; Out:{" "}
                              {String(log.old_values.gold_weight_out ?? "")}g &bull; Amount: ₹
                              {String(log.old_values.amount ?? "")}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Individual Record Modal */}
      {selectedDetail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-charcoal-950/60 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-lg border border-ivory-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-ivory-200 bg-charcoal-900 px-6 py-4 text-white">
              <div>
                <h3 className="text-base font-bold">
                  Bill {selectedDetail.bill_number} — {selectedDetail.name}
                </h3>
                <p className="text-xs text-gold-300">
                  Version {selectedDetail.version} &bull; Created {formatDateTime(selectedDetail.created_at)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDetail(null)}
                className="rounded p-1 text-charcoal-500 hover:bg-charcoal-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-6 space-y-6">
              {editError && (
                <div className="rounded-md border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-800">
                  {editError}
                </div>
              )}

              {editMode ? (
                <form onSubmit={handleSaveEdit} className="space-y-4">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-charcoal-700">
                        Bill Number
                      </label>
                      <input
                        type="text"
                        value={editForm.bill_number}
                        onChange={(e) => setEditForm({ ...editForm, bill_number: e.target.value })}
                        className="w-full rounded-md border border-ivory-200 px-3 py-2 font-mono text-sm outline-none focus:border-gold-500"
                        required
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-charcoal-700">Name</label>
                      <input
                        type="text"
                        value={editForm.name}
                        onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                        className="w-full rounded-md border border-ivory-200 px-3 py-2 text-sm outline-none focus:border-gold-500"
                        required
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-charcoal-700">
                        Entry Date
                      </label>
                      <input
                        type="date"
                        value={editForm.entry_date}
                        onChange={(e) => setEditForm({ ...editForm, entry_date: e.target.value })}
                        className="w-full rounded-md border border-ivory-200 px-3 py-2 font-mono text-sm outline-none focus:border-gold-500"
                        required
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-charcoal-700">
                        Entry Time
                      </label>
                      <input
                        type="time"
                        step={60}
                        value={editForm.entry_time}
                        onChange={(e) => setEditForm({ ...editForm, entry_time: e.target.value })}
                        className="w-full rounded-md border border-ivory-200 px-3 py-2 font-mono text-sm outline-none focus:border-gold-500"
                        required
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-charcoal-700">
                        Gold Weight In (grams)
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={editForm.gold_weight_in}
                        onChange={(e) => setEditForm({ ...editForm, gold_weight_in: e.target.value })}
                        className="w-full rounded-md border border-ivory-200 px-3 py-2 font-mono text-sm outline-none focus:border-gold-500"
                        required
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-charcoal-700">
                        Wastage (grams)
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={editForm.wastage}
                        onChange={(e) => setEditForm({ ...editForm, wastage: e.target.value })}
                        className="w-full rounded-md border border-ivory-200 px-3 py-2 font-mono text-sm outline-none focus:border-gold-500"
                        required
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-charcoal-700">
                        Gold Weight Out (grams)
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={editForm.gold_weight_out}
                        onChange={(e) => setEditForm({ ...editForm, gold_weight_out: e.target.value })}
                        className="w-full rounded-md border border-ivory-200 px-3 py-2 font-mono text-sm outline-none focus:border-gold-500"
                        required
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-charcoal-700">
                        Amount (₹)
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={editForm.amount}
                        onChange={(e) => setEditForm({ ...editForm, amount: e.target.value })}
                        className="w-full rounded-md border border-ivory-200 px-3 py-2 font-mono text-sm font-semibold outline-none focus:border-gold-500"
                        required
                      />
                    </div>
                  </div>
                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setEditMode(false)}
                      className="rounded-md border border-ivory-200 px-4 py-2 text-xs font-medium text-charcoal-700 hover:bg-ivory-100"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={savingEdit}
                      className="rounded-md bg-charcoal-900 px-4 py-2 text-xs font-semibold text-gold-200 hover:bg-charcoal-800 disabled:opacity-50"
                    >
                      {savingEdit ? "Saving..." : "Save Changes"}
                    </button>
                  </div>
                </form>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-4 rounded-md border border-ivory-200 bg-ivory-50 p-4 text-sm sm:grid-cols-4">
                    <div>
                      <div className="text-[11px] uppercase text-charcoal-500">Bill Number</div>
                      <div className="mt-0.5 font-mono font-semibold">{selectedDetail.bill_number}</div>
                    </div>
                    <div>
                      <div className="text-[11px] uppercase text-charcoal-500">Name</div>
                      <div className="mt-0.5 font-medium">{selectedDetail.name}</div>
                    </div>
                    <div>
                      <div className="text-[11px] uppercase text-charcoal-500">Entry Date</div>
                      <div className="mt-0.5 font-mono font-medium">{selectedDetail.entry_date}</div>
                    </div>
                    <div>
                      <div className="text-[11px] uppercase text-charcoal-500">Entry Time</div>
                      <div className="mt-0.5 font-mono font-medium">
                        {formatTimeShort(selectedDetail.entry_time)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] uppercase text-charcoal-500">Weight In (g)</div>
                      <div className="mt-0.5 font-mono font-semibold">
                        {formatWeight(selectedDetail.gold_weight_in)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] uppercase text-charcoal-500">Wastage (g)</div>
                      <div className="mt-0.5 font-mono font-semibold">
                        {formatWeight(selectedDetail.wastage)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] uppercase text-charcoal-500">Weight Out (g)</div>
                      <div className="mt-0.5 font-mono font-semibold">
                        {formatWeight(selectedDetail.gold_weight_out)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] uppercase text-charcoal-500">Amount</div>
                      <div className="mt-0.5 font-mono font-bold text-gold-700">
                        {formatCurrency(selectedDetail.amount)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] uppercase text-charcoal-500">Created By</div>
                      <div className="mt-0.5 font-medium">{selectedDetail.created_by_name || "—"}</div>
                    </div>
                    <div>
                      <div className="text-[11px] uppercase text-charcoal-500">Updated By</div>
                      <div className="mt-0.5 font-medium">{selectedDetail.updated_by_name || "—"}</div>
                    </div>
                    <div>
                      <div className="text-[11px] uppercase text-charcoal-500">Created At</div>
                      <div className="mt-0.5 text-xs">{formatDateTime(selectedDetail.created_at)}</div>
                    </div>
                    <div>
                      <div className="text-[11px] uppercase text-charcoal-500">Last Updated</div>
                      <div className="mt-0.5 text-xs">{formatDateTime(selectedDetail.updated_at)}</div>
                    </div>
                  </div>

                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditMode(true)}
                      className="inline-flex items-center gap-1.5 rounded-md bg-charcoal-900 px-3.5 py-2 text-xs font-semibold text-gold-200 hover:bg-charcoal-800"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit Record
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(selectedDetail)}
                      className="inline-flex items-center gap-1.5 rounded-md border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete
                    </button>
                  </div>
                </>
              )}

              {/* Record Audit History */}
              <div>
                <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-charcoal-500">
                  Record Audit History
                </h4>
                <div className="space-y-2">
                  {selectedDetail.audit_logs.map((log) => (
                    <div
                      key={log.id}
                      className="rounded-md border border-ivory-200 bg-white px-3.5 py-2.5 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-charcoal-900">
                          {log.action} by @{log.changed_by_username}
                        </span>
                        <span className="font-mono text-charcoal-500">
                          {formatDateTime(log.changed_at)}
                        </span>
                      </div>
                      {log.new_values && (
                        <div className="mt-1 font-mono text-[11px] text-charcoal-600">
                          Bill: {String(log.new_values.bill_number)} &bull; Name: {String(log.new_values.name)} &bull;{" "}
                          {String(log.new_values.entry_date)} {String(log.new_values.entry_time).slice(0, 5)} &bull;{" "}
                          In: {String(log.new_values.gold_weight_in)}g &bull; Wastage:{" "}
                          {String(log.new_values.wastage)}g &bull; Out:{" "}
                          {String(log.new_values.gold_weight_out)}g &bull; Amount: ₹
                          {String(log.new_values.amount)}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Gold Entry Record"
        description={
          deleteTarget
            ? `Delete Bill "${deleteTarget.bill_number}" (${deleteTarget.name}, ${formatCurrency(deleteTarget.amount)})? Turnover totals will recalculate automatically.`
            : ""
        }
        showReasonInput
        isBusy={deleting}
        onConfirm={(reason) => void confirmDelete(reason)}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};

