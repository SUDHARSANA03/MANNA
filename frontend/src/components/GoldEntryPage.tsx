import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  CloudOff,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Wifi,
} from "lucide-react";
import { api, ApiError } from "../lib/api";
import { formatTimeShort } from "../lib/format";
import type { GoldEntry, User } from "../types";
import { ConfirmModal } from "./ConfirmModal";

type RowSyncState = "draft" | "dirty" | "saving" | "saved" | "queued" | "error";

interface GridRow {
  localId: string;
  serverId: number | null;
  version: number;
  bill_number: string;
  name: string;
  entry_date: string;
  entry_time: string;
  gold_weight_in: string;
  wastage: string;
  gold_weight_out: string;
  amount: string;
  syncState: RowSyncState;
  errorMessage?: string;
}

interface PersistedPendingItem {
  localId: string;
  serverId: number | null;
  version: number;
  bill_number: string;
  name: string;
  entry_date: string;
  entry_time: string;
  gold_weight_in: string;
  wastage: string;
  gold_weight_out: string;
  amount: string;
  syncState: RowSyncState;
}

interface GoldEntryPageProps {
  user: User;
  registerFlushHandler?: (fn: (() => Promise<void>) | null) => void;
}

const EDITABLE_FIELDS = [
  "bill_number",
  "name",
  "entry_date",
  "entry_time",
  "gold_weight_in",
  "wastage",
  "gold_weight_out",
  "amount",
] as const;

type EditableField = (typeof EDITABLE_FIELDS)[number];

function makeEmptyRow(): GridRow {
  return {
    localId: `draft-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    serverId: null,
    version: 1,
    bill_number: "",
    name: "",
    entry_date: "",
    entry_time: "",
    gold_weight_in: "",
    wastage: "",
    gold_weight_out: "",
    amount: "",
    syncState: "draft",
  };
}

function serverEntryToRow(e: GoldEntry): GridRow {
  return {
    localId: `srv-${e.id}`,
    serverId: e.id,
    version: e.version,
    bill_number: e.bill_number,
    name: e.name,
    entry_date: e.entry_date,
    entry_time: formatTimeShort(e.entry_time),
    gold_weight_in: e.gold_weight_in,
    wastage: e.wastage,
    gold_weight_out: e.gold_weight_out,
    amount: e.amount,
    syncState: "saved",
  };
}

function isValidNonNegDecimal(raw: string, maxDecimals: number): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  const regex = new RegExp(`^(\\d+(\\.\\d{1,${maxDecimals}})?|\\.\\d{1,${maxDecimals}})$`);
  return regex.test(trimmed);
}

function validateRowForSave(row: GridRow, allRows: GridRow[]): { valid: boolean; isComplete: boolean; message?: string } {
  const hasAny = EDITABLE_FIELDS.some((f) => row[f].trim() !== "");
  const allFilled = EDITABLE_FIELDS.every((f) => row[f].trim() !== "");

  if (!hasAny || (!row.serverId && !allFilled)) {
    return { valid: false, isComplete: false };
  }

  if (!row.bill_number.trim()) return { valid: false, isComplete: true, message: "Bill Number is required." };
  if (!row.name.trim()) return { valid: false, isComplete: true, message: "Name is required." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(row.entry_date.trim())) {
    return { valid: false, isComplete: true, message: "Entry Date must be YYYY-MM-DD." };
  }
  if (!/^\d{2}:\d{2}(:\d{2})?$/.test(row.entry_time.trim())) {
    return { valid: false, isComplete: true, message: "Entry Time must be HH:MM." };
  }
  if (!isValidNonNegDecimal(row.gold_weight_in, 3)) {
    return { valid: false, isComplete: true, message: "Gold Weight In must be a valid decimal (up to 3 decimals)." };
  }
  if (!isValidNonNegDecimal(row.wastage, 3)) {
    return { valid: false, isComplete: true, message: "Wastage must be a valid decimal (up to 3 decimals)." };
  }
  if (!isValidNonNegDecimal(row.gold_weight_out, 3)) {
    return { valid: false, isComplete: true, message: "Gold Weight Out must be a valid decimal (up to 3 decimals)." };
  }
  if (!isValidNonNegDecimal(row.amount, 2)) {
    return { valid: false, isComplete: true, message: "Amount must be a valid decimal (up to 2 decimals)." };
  }

  const normalizedBill = row.bill_number.trim().toLowerCase();
  const dup = allRows.find(
    (other) =>
      other.localId !== row.localId &&
      other.bill_number.trim().toLowerCase() === normalizedBill &&
      other.bill_number.trim() !== "",
  );
  if (dup) {
    return { valid: false, isComplete: true, message: `Duplicate Bill Number "${row.bill_number.trim()}".` };
  }

  return { valid: true, isComplete: true };
}

export const GoldEntryPage: React.FC<GoldEntryPageProps> = ({ user, registerFlushHandler }) => {
  const storageKey = `mana_gold_entry_pending_v1_${user.id}`;

  const [rows, setRows] = useState<GridRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [isOnline, setIsOnline] = useState<boolean>(navigator.onLine);
  const [globalError, setGlobalError] = useState<string | null>(null);

  // Filters
  const [billSearch, setBillSearch] = useState("");
  const [nameSearch, setNameSearch] = useState("");
  const [dateFilter, setDateFilter] = useState("");

  // Delete confirmation
  const [deleteTarget, setDeleteTarget] = useState<GridRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  const rowsRef = useRef<GridRow[]>(rows);
  rowsRef.current = rows;

  const timersRef = useRef<Record<string, number>>({});
  const inputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const persistPending = useCallback(
    (nextRows: GridRow[]) => {
      const pending: PersistedPendingItem[] = nextRows
        .filter((r) => {
          if (r.syncState === "dirty" || r.syncState === "queued" || r.syncState === "saving") return true;
          if (r.syncState === "draft") {
            return EDITABLE_FIELDS.some((f) => r[f].trim() !== "");
          }
          return false;
        })
        .map((r) => ({
          localId: r.localId,
          serverId: r.serverId,
          version: r.version,
          bill_number: r.bill_number,
          name: r.name,
          entry_date: r.entry_date,
          entry_time: r.entry_time,
          gold_weight_in: r.gold_weight_in,
          wastage: r.wastage,
          gold_weight_out: r.gold_weight_out,
          amount: r.amount,
          syncState: r.syncState === "saving" ? "queued" : r.syncState,
        }));

      if (pending.length === 0) {
        localStorage.removeItem(storageKey);
      } else {
        localStorage.setItem(storageKey, JSON.stringify(pending));
      }
    },
    [storageKey],
  );

  const readPending = useCallback((): PersistedPendingItem[] => {
    try {
      const raw = localStorage.getItem(storageKey);
      return raw ? (JSON.parse(raw) as PersistedPendingItem[]) : [];
    } catch {
      return [];
    }
  }, [storageKey]);

  const loadRows = useCallback(async () => {
    setLoading(true);
    setGlobalError(null);
    const pending = readPending();

    try {
      const res = await api.listGoldEntries({
        bill_number: billSearch.trim() || undefined,
        name: nameSearch.trim() || undefined,
        entry_date: dateFilter || undefined,
        sort_by: "created_at",
        sort_dir: "asc",
        page: 1,
        page_size: 200,
      });
      setIsOnline(true);

      const serverRows = res.items.map((item) => {
        const pendingEdit = pending.find((p) => p.serverId === item.id);
        if (pendingEdit) {
          return {
            ...serverEntryToRow(item),
            bill_number: pendingEdit.bill_number,
            name: pendingEdit.name,
            entry_date: pendingEdit.entry_date,
            entry_time: pendingEdit.entry_time,
            gold_weight_in: pendingEdit.gold_weight_in,
            wastage: pendingEdit.wastage,
            gold_weight_out: pendingEdit.gold_weight_out,
            amount: pendingEdit.amount,
            syncState: "queued" as RowSyncState,
          };
        }
        return serverEntryToRow(item);
      });

      const pendingDrafts: GridRow[] = pending
        .filter((p) => p.serverId === null)
        .map((p) => ({
          ...p,
          syncState: p.syncState === "draft" ? "draft" : "queued",
        }));

      const combined = [...serverRows, ...pendingDrafts];
      if (pendingDrafts.length === 0) {
        combined.push(makeEmptyRow());
      }
      setRows(combined);
    } catch (err) {
      if (err instanceof ApiError && err.isNetworkOrServerError) {
        setIsOnline(false);
        setGlobalError("Server offline. Any unsaved drafts from this browser have been restored below.");
        const restored: GridRow[] = pending.map((p) => ({ ...p, syncState: p.syncState === "draft" ? "draft" : "queued" }));
        if (restored.length === 0) restored.push(makeEmptyRow());
        setRows(restored);
      } else {
        setGlobalError(err instanceof ApiError ? err.message : "Failed to load entries.");
      }
    } finally {
      setLoading(false);
    }
  }, [billSearch, nameSearch, dateFilter, readPending]);

  useEffect(() => {
    void loadRows();
  }, [loadRows]);

  const saveRowNow = useCallback(
    async (localId: string) => {
      const current = rowsRef.current.find((r) => r.localId === localId);
      if (!current) return;

      const check = validateRowForSave(current, rowsRef.current);
      if (!check.valid) {
        if (check.isComplete && check.message) {
          setRows((prev) =>
            prev.map((r) =>
              r.localId === localId ? { ...r, syncState: "error", errorMessage: check.message } : r,
            ),
          );
        }
        return;
      }

      setRows((prev) =>
        prev.map((r) =>
          r.localId === localId ? { ...r, syncState: "saving", errorMessage: undefined } : r,
        ),
      );

      const payload = {
        bill_number: current.bill_number.trim(),
        name: current.name.trim(),
        entry_date: current.entry_date.trim(),
        entry_time: current.entry_time.trim(),
        gold_weight_in: current.gold_weight_in.trim(),
        wastage: current.wastage.trim(),
        gold_weight_out: current.gold_weight_out.trim(),
        amount: current.amount.trim(),
      };

      try {
        let saved: GoldEntry;
        if (current.serverId === null) {
          saved = await api.createGoldEntry(payload);
        } else {
          saved = await api.updateGoldEntry(current.serverId, {
            ...payload,
            expected_version: current.version,
          });
        }
        setIsOnline(true);
        setGlobalError(null);

        setRows((prev) => {
          const updated = prev.map((r) => {
            if (r.localId !== localId) return r;
            // Check if user continued typing while save was in-flight
            const changedWhileSaving =
              r.bill_number.trim() !== payload.bill_number ||
              r.name.trim() !== payload.name ||
              r.entry_date.trim() !== payload.entry_date ||
              r.entry_time.trim() !== payload.entry_time ||
              r.gold_weight_in.trim() !== payload.gold_weight_in ||
              r.wastage.trim() !== payload.wastage ||
              r.gold_weight_out.trim() !== payload.gold_weight_out ||
              r.amount.trim() !== payload.amount;

            return {
              ...r,
              serverId: saved.id,
              version: saved.version,
              syncState: changedWhileSaving ? ("dirty" as RowSyncState) : ("saved" as RowSyncState),
              errorMessage: undefined,
            };
          });
          persistPending(updated);
          return updated;
        });
      } catch (err) {
        if (err instanceof ApiError && err.isNetworkOrServerError) {
          setIsOnline(false);
          setRows((prev) => {
            const updated = prev.map((r) =>
              r.localId === localId
                ? {
                    ...r,
                    syncState: "queued" as RowSyncState,
                    errorMessage: "Offline — saved locally, waiting to sync",
                  }
                : r,
            );
            persistPending(updated);
            return updated;
          });
        } else {
          const msg = err instanceof ApiError ? err.message : "Save failed.";
          setRows((prev) =>
            prev.map((r) =>
              r.localId === localId ? { ...r, syncState: "error", errorMessage: msg } : r,
            ),
          );
        }
      }
    },
    [persistPending],
  );

  const flushQueuedRows = useCallback(async () => {
    const pending = rowsRef.current.filter(
      (r) => r.syncState === "queued" || r.syncState === "dirty" || r.syncState === "draft",
    );
    if (pending.length === 0) return;

    const validPending = pending.filter((row) => validateRowForSave(row, rowsRef.current).valid);
    if (validPending.length === 0) return;

    const healthy = await api.health();
    if (!healthy) {
      setIsOnline(false);
      return;
    }
    setIsOnline(true);

    for (const row of validPending) {
      if (timersRef.current[row.localId]) {
        window.clearTimeout(timersRef.current[row.localId]);
        delete timersRef.current[row.localId];
      }
      await saveRowNow(row.localId);
    }
  }, [saveRowNow]);

  useEffect(() => {
    if (!registerFlushHandler) return;
    registerFlushHandler(flushQueuedRows);
    return () => registerFlushHandler(null);
  }, [registerFlushHandler, flushQueuedRows]);

  // Network online / periodic retry for queued offline changes
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      void flushQueuedRows();
    };
    const handleOffline = () => {
      setIsOnline(false);
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    const interval = window.setInterval(() => {
      const hasQueued = rowsRef.current.some((r) => r.syncState === "queued");
      if (hasQueued) {
        void flushQueuedRows();
      }
    }, 6000);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      window.clearInterval(interval);
    };
  }, [flushQueuedRows]);

  // Cleanup debounce timers on unmount
  useEffect(() => {
    return () => {
      Object.values(timersRef.current).forEach((t) => window.clearTimeout(t));
    };
  }, []);

  const handleCellChange = (localId: string, field: EditableField, value: string) => {
    setRows((prev) => {
      const next = prev.map((r) => {
        if (r.localId !== localId) return r;
        const updatedRow: GridRow = {
          ...r,
          [field]: value,
          syncState: r.serverId === null ? "draft" : "dirty",
          errorMessage: undefined,
        };
        const check = validateRowForSave(updatedRow, prev);
        if (check.valid) {
          updatedRow.syncState = "dirty";
        } else if (check.isComplete && check.message) {
          updatedRow.syncState = "error";
          updatedRow.errorMessage = check.message;
        }
        return updatedRow;
      });
      persistPending(next);
      return next;
    });

    if (timersRef.current[localId]) {
      window.clearTimeout(timersRef.current[localId]);
    }
    timersRef.current[localId] = window.setTimeout(() => {
      void saveRowNow(localId);
    }, 400);
  };

  const handleRowBlur = (e: React.FocusEvent<HTMLTableRowElement>, localId: string) => {
    const nextFocused = e.relatedTarget as Node | null;
    if (nextFocused && e.currentTarget.contains(nextFocused)) {
      return;
    }
    const row = rowsRef.current.find((r) => r.localId === localId);
    if (!row) return;
    if (row.syncState === "dirty" || row.syncState === "draft") {
      const check = validateRowForSave(row, rowsRef.current);
      if (check.valid) {
        if (timersRef.current[localId]) {
          window.clearTimeout(timersRef.current[localId]);
          delete timersRef.current[localId];
        }
        void saveRowNow(localId);
      }
    }
  };

  const addRows = (count: number) => {
    const additions = Array.from({ length: count }, () => makeEmptyRow());
    setRows((prev) => [...prev, ...additions]);
    window.setTimeout(() => {
      const firstNew = additions[0];
      inputRefs.current[`${firstNew.localId}:bill_number`]?.focus();
    }, 20);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>, rowIndex: number, fieldIndex: number) => {
    const field = EDITABLE_FIELDS[fieldIndex];
    if (e.key === "Enter") {
      e.preventDefault();
      // Trigger immediate save for current row
      const curRow = rows[rowIndex];
      if (curRow) {
        if (timersRef.current[curRow.localId]) {
          window.clearTimeout(timersRef.current[curRow.localId]);
        }
        void saveRowNow(curRow.localId);
      }

      if (rowIndex + 1 < rows.length) {
        const nextRow = rows[rowIndex + 1];
        inputRefs.current[`${nextRow.localId}:${field}`]?.focus();
      } else {
        const newRow = makeEmptyRow();
        setRows((prev) => [...prev, newRow]);
        window.setTimeout(() => {
          inputRefs.current[`${newRow.localId}:bill_number`]?.focus();
        }, 20);
      }
    } else if (e.key === "ArrowDown" && rowIndex + 1 < rows.length) {
      e.preventDefault();
      inputRefs.current[`${rows[rowIndex + 1].localId}:${field}`]?.focus();
    } else if (e.key === "ArrowUp" && rowIndex > 0) {
      e.preventDefault();
      inputRefs.current[`${rows[rowIndex - 1].localId}:${field}`]?.focus();
    }
  };

  const handleDeleteRowClick = (row: GridRow) => {
    if (row.serverId === null) {
      if (timersRef.current[row.localId]) {
        window.clearTimeout(timersRef.current[row.localId]);
      }
      setRows((prev) => {
        const filtered = prev.filter((r) => r.localId !== row.localId);
        const next = filtered.length > 0 ? filtered : [makeEmptyRow()];
        persistPending(next);
        return next;
      });
      return;
    }
    setDeleteTarget(row);
  };

  const confirmDelete = async (reason?: string) => {
    if (!deleteTarget || deleteTarget.serverId === null) return;
    setDeleting(true);
    try {
      await api.deleteGoldEntry(deleteTarget.serverId, reason);
      setRows((prev) => {
        const filtered = prev.filter((r) => r.localId !== deleteTarget.localId);
        const next = filtered.length > 0 ? filtered : [makeEmptyRow()];
        persistPending(next);
        return next;
      });
      setDeleteTarget(null);
    } catch (err) {
      setGlobalError(err instanceof ApiError ? err.message : "Failed to delete record.");
    } finally {
      setDeleting(false);
    }
  };

  const statusSummary = useMemo(() => {
    const savingCount = rows.filter((r) => r.syncState === "saving" || r.syncState === "dirty").length;
    const queuedCount = rows.filter((r) => r.syncState === "queued").length;
    const errorCount = rows.filter((r) => r.syncState === "error").length;
    return { savingCount, queuedCount, errorCount };
  }, [rows]);

  return (
    <div className="space-y-4">
      {/* Header & Auto-Save Status Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-charcoal-900">Gold Entry Sheet</h1>
          <p className="text-sm text-charcoal-600">
            Manual Excel-style entry. All fields are entered manually with no automatic calculations.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Global Sync Status Pill */}
          {!isOnline || statusSummary.queuedCount > 0 ? (
            <div className="inline-flex items-center gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-900">
              <CloudOff className="h-3.5 w-3.5 text-amber-700" />
              <span>
                {statusSummary.queuedCount} change(s) saved locally — waiting for connection
              </span>
              <button
                type="button"
                onClick={() => void flushQueuedRows()}
                className="ml-1 rounded bg-amber-200/70 px-2 py-0.5 text-[11px] font-semibold hover:bg-amber-200"
              >
                Retry Sync
              </button>
            </div>
          ) : statusSummary.savingCount > 0 ? (
            <div className="inline-flex items-center gap-1.5 rounded-md border border-gold-300 bg-gold-50 px-3 py-1.5 text-xs font-medium text-gold-700">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>Saving changes...</span>
            </div>
          ) : statusSummary.errorCount > 0 ? (
            <div className="inline-flex items-center gap-1.5 rounded-md border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-800">
              <AlertCircle className="h-3.5 w-3.5" />
              <span>{statusSummary.errorCount} row(s) need attention</span>
            </div>
          ) : (
            <div className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800">
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>All changes saved</span>
            </div>
          )}

          <span className="inline-flex items-center gap-1 rounded-md border border-ivory-200 bg-white px-2.5 py-1.5 text-xs text-charcoal-600">
            <Wifi className={`h-3.5 w-3.5 ${isOnline ? "text-emerald-600" : "text-red-500"}`} />
            {isOnline ? "Online" : "Offline"}
          </span>
        </div>
      </div>

      {globalError && (
        <div className="rounded-md border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm text-amber-900">
          {globalError}
        </div>
      )}

      {/* Search, Date Filter & Row Actions Toolbar */}
      <div className="flex flex-wrap items-end justify-between gap-3 rounded-lg border border-ivory-200 bg-white p-3.5 shadow-sm">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-charcoal-500">
              Bill Number
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-charcoal-500" />
              <input
                type="text"
                value={billSearch}
                onChange={(e) => setBillSearch(e.target.value)}
                placeholder="Search bill no..."
                className="w-40 rounded-md border border-ivory-200 bg-ivory-50 py-1.5 pl-8 pr-2.5 text-xs text-charcoal-900 outline-none focus:border-gold-500 focus:bg-white"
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
                onChange={(e) => setNameSearch(e.target.value)}
                placeholder="Search name..."
                className="w-44 rounded-md border border-ivory-200 bg-ivory-50 py-1.5 pl-8 pr-2.5 text-xs text-charcoal-900 outline-none focus:border-gold-500 focus:bg-white"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-charcoal-500">
              Entry Date
            </label>
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="rounded-md border border-ivory-200 bg-ivory-50 px-2.5 py-1.5 text-xs text-charcoal-900 outline-none focus:border-gold-500 focus:bg-white"
            />
          </div>

          {(billSearch || nameSearch || dateFilter) && (
            <button
              type="button"
              onClick={() => {
                setBillSearch("");
                setNameSearch("");
                setDateFilter("");
              }}
              className="rounded-md border border-ivory-200 px-2.5 py-1.5 text-xs font-medium text-charcoal-600 hover:bg-ivory-100"
            >
              Clear
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadRows()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-md border border-ivory-200 bg-white px-3 py-1.5 text-xs font-medium text-charcoal-700 hover:bg-ivory-100"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Reload
          </button>
          <button
            type="button"
            onClick={() => addRows(1)}
            className="inline-flex items-center gap-1.5 rounded-md bg-charcoal-900 px-3 py-1.5 text-xs font-semibold text-gold-200 hover:bg-charcoal-800"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Row
          </button>
          <button
            type="button"
            onClick={() => addRows(5)}
            className="inline-flex items-center gap-1.5 rounded-md border border-gold-400 bg-gold-50 px-3 py-1.5 text-xs font-semibold text-gold-700 hover:bg-gold-100"
          >
            <Plus className="h-3.5 w-3.5" />
            Add 5 Rows
          </button>
        </div>
      </div>

      {/* Excel-Style Grid */}
      <div className="rounded-lg border border-ivory-200 bg-white shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="bg-charcoal-900 text-ivory-100">
                <th className="w-14 border border-charcoal-800 px-2.5 py-2.5 text-center font-semibold uppercase tracking-wider">
                  S.No
                </th>
                <th className="min-w-[130px] border border-charcoal-800 px-2.5 py-2.5 text-left font-semibold uppercase tracking-wider">
                  Bill Number
                </th>
                <th className="min-w-[180px] border border-charcoal-800 px-2.5 py-2.5 text-left font-semibold uppercase tracking-wider">
                  Name
                </th>
                <th className="min-w-[132px] border border-charcoal-800 px-2.5 py-2.5 text-left font-semibold uppercase tracking-wider">
                  Entry Date
                </th>
                <th className="min-w-[112px] border border-charcoal-800 px-2.5 py-2.5 text-left font-semibold uppercase tracking-wider">
                  Entry Time
                </th>
                <th className="min-w-[135px] border border-charcoal-800 px-2.5 py-2.5 text-right font-semibold uppercase tracking-wider">
                  Gold Weight In (g)
                </th>
                <th className="min-w-[125px] border border-charcoal-800 px-2.5 py-2.5 text-right font-semibold uppercase tracking-wider">
                  Wastage (g)
                </th>
                <th className="min-w-[135px] border border-charcoal-800 px-2.5 py-2.5 text-right font-semibold uppercase tracking-wider">
                  Gold Weight Out (g)
                </th>
                <th className="min-w-[135px] border border-charcoal-800 px-2.5 py-2.5 text-right font-semibold uppercase tracking-wider">
                  Amount (₹)
                </th>
                <th className="w-36 border border-charcoal-800 px-2.5 py-2.5 text-center font-semibold uppercase tracking-wider">
                  Save Status
                </th>
                <th className="w-14 border border-charcoal-800 px-2 py-2.5 text-center font-semibold uppercase tracking-wider">
                  Del
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, rowIndex) => {
                const isErr = row.syncState === "error";
                const rowBg = isErr
                  ? "bg-red-50/40"
                  : rowIndex % 2 === 0
                    ? "bg-white"
                    : "bg-ivory-50/60";

                return (
                  <tr
                    key={row.localId}
                    onBlur={(e) => handleRowBlur(e, row.localId)}
                    className={`${rowBg} hover:bg-gold-50/50`}
                  >
                    <td className="border border-ivory-200 px-2 py-1.5 text-center font-mono text-charcoal-500 bg-ivory-100/70 select-none">
                      {rowIndex + 1}
                    </td>

                    {/* 1. Bill Number */}
                    <td className="border border-ivory-200 p-0">
                      <input
                        ref={(el) => {
                          inputRefs.current[`${row.localId}:bill_number`] = el;
                        }}
                        type="text"
                        value={row.bill_number}
                        onChange={(e) => handleCellChange(row.localId, "bill_number", e.target.value)}
                        onKeyDown={(e) => handleKeyDown(e, rowIndex, 0)}
                        placeholder="e.g. MDW-101"
                        className="w-full bg-transparent px-2.5 py-2 font-mono text-xs font-medium text-charcoal-900 outline-none focus:bg-white focus:ring-2 focus:ring-inset focus:ring-gold-500"
                      />
                    </td>

                    {/* 2. Name */}
                    <td className="border border-ivory-200 p-0">
                      <input
                        ref={(el) => {
                          inputRefs.current[`${row.localId}:name`] = el;
                        }}
                        type="text"
                        value={row.name}
                        onChange={(e) => handleCellChange(row.localId, "name", e.target.value)}
                        onKeyDown={(e) => handleKeyDown(e, rowIndex, 1)}
                        placeholder="Party / Employee name"
                        className="w-full bg-transparent px-2.5 py-2 text-xs text-charcoal-900 outline-none focus:bg-white focus:ring-2 focus:ring-inset focus:ring-gold-500"
                      />
                    </td>

                    {/* 3. Entry Date (manual) */}
                    <td className="border border-ivory-200 p-0">
                      <input
                        ref={(el) => {
                          inputRefs.current[`${row.localId}:entry_date`] = el;
                        }}
                        type="date"
                        value={row.entry_date}
                        onChange={(e) => handleCellChange(row.localId, "entry_date", e.target.value)}
                        onKeyDown={(e) => handleKeyDown(e, rowIndex, 2)}
                        className="w-full bg-transparent px-2 py-2 font-mono text-xs text-charcoal-900 outline-none focus:bg-white focus:ring-2 focus:ring-inset focus:ring-gold-500"
                      />
                    </td>

                    {/* 4. Entry Time (manual) */}
                    <td className="border border-ivory-200 p-0">
                      <input
                        ref={(el) => {
                          inputRefs.current[`${row.localId}:entry_time`] = el;
                        }}
                        type="time"
                        step={60}
                        value={row.entry_time}
                        onChange={(e) => handleCellChange(row.localId, "entry_time", e.target.value)}
                        onKeyDown={(e) => handleKeyDown(e, rowIndex, 3)}
                        className="w-full bg-transparent px-2 py-2 font-mono text-xs text-charcoal-900 outline-none focus:bg-white focus:ring-2 focus:ring-inset focus:ring-gold-500"
                      />
                    </td>

                    {/* 5. Gold Weight In (manual) */}
                    <td className="border border-ivory-200 p-0">
                      <input
                        ref={(el) => {
                          inputRefs.current[`${row.localId}:gold_weight_in`] = el;
                        }}
                        type="text"
                        inputMode="decimal"
                        value={row.gold_weight_in}
                        onChange={(e) => handleCellChange(row.localId, "gold_weight_in", e.target.value)}
                        onKeyDown={(e) => handleKeyDown(e, rowIndex, 4)}
                        placeholder="0.000"
                        className="w-full bg-transparent px-2.5 py-2 text-right font-mono text-xs tabular-nums text-charcoal-900 outline-none focus:bg-white focus:ring-2 focus:ring-inset focus:ring-gold-500"
                      />
                    </td>

                    {/* 6. Wastage (manual) */}
                    <td className="border border-ivory-200 p-0">
                      <input
                        ref={(el) => {
                          inputRefs.current[`${row.localId}:wastage`] = el;
                        }}
                        type="text"
                        inputMode="decimal"
                        value={row.wastage}
                        onChange={(e) => handleCellChange(row.localId, "wastage", e.target.value)}
                        onKeyDown={(e) => handleKeyDown(e, rowIndex, 5)}
                        placeholder="0.000"
                        className="w-full bg-transparent px-2.5 py-2 text-right font-mono text-xs tabular-nums text-charcoal-900 outline-none focus:bg-white focus:ring-2 focus:ring-inset focus:ring-gold-500"
                      />
                    </td>

                    {/* 7. Gold Weight Out (manual) */}
                    <td className="border border-ivory-200 p-0">
                      <input
                        ref={(el) => {
                          inputRefs.current[`${row.localId}:gold_weight_out`] = el;
                        }}
                        type="text"
                        inputMode="decimal"
                        value={row.gold_weight_out}
                        onChange={(e) => handleCellChange(row.localId, "gold_weight_out", e.target.value)}
                        onKeyDown={(e) => handleKeyDown(e, rowIndex, 6)}
                        placeholder="0.000"
                        className="w-full bg-transparent px-2.5 py-2 text-right font-mono text-xs tabular-nums text-charcoal-900 outline-none focus:bg-white focus:ring-2 focus:ring-inset focus:ring-gold-500"
                      />
                    </td>

                    {/* 8. Amount (manual) */}
                    <td className="border border-ivory-200 p-0">
                      <input
                        ref={(el) => {
                          inputRefs.current[`${row.localId}:amount`] = el;
                        }}
                        type="text"
                        inputMode="decimal"
                        value={row.amount}
                        onChange={(e) => handleCellChange(row.localId, "amount", e.target.value)}
                        onKeyDown={(e) => handleKeyDown(e, rowIndex, 7)}
                        placeholder="0.00"
                        className="w-full bg-transparent px-2.5 py-2 text-right font-mono text-xs font-semibold tabular-nums text-charcoal-900 outline-none focus:bg-white focus:ring-2 focus:ring-inset focus:ring-gold-500"
                      />
                    </td>

                    {/* Status */}
                    <td className="border border-ivory-200 px-2 py-1.5 text-center">
                      {row.syncState === "saved" && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                          <CheckCircle2 className="h-3 w-3" />
                          Saved
                        </span>
                      )}
                      {(row.syncState === "saving" || row.syncState === "dirty") && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-gold-600">
                          <Loader2 className="h-3 w-3 animate-spin" />
                          Saving...
                        </span>
                      )}
                      {row.syncState === "queued" && (
                        <span
                          title={row.errorMessage}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700"
                        >
                          <CloudOff className="h-3 w-3" />
                          Queued
                        </span>
                      )}
                      {row.syncState === "draft" && (
                        <span className="text-[11px] text-charcoal-500">Draft</span>
                      )}
                      {row.syncState === "error" && (
                        <span
                          title={row.errorMessage}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-red-700 cursor-help"
                        >
                          <AlertCircle className="h-3 w-3 shrink-0" />
                          <span className="max-w-[100px] truncate">{row.errorMessage || "Error"}</span>
                        </span>
                      )}
                    </td>

                    {/* Delete */}
                    <td className="border border-ivory-200 px-1.5 py-1 text-center">
                      <button
                        type="button"
                        onClick={() => handleDeleteRowClick(row)}
                        title="Delete row"
                        className="rounded p-1 text-charcoal-500 hover:bg-red-50 hover:text-red-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-ivory-200 bg-ivory-50 px-4 py-2.5 text-[11px] text-charcoal-600">
          <span>
            Tip: Use <kbd className="rounded border border-ivory-200 bg-white px-1">Tab</kbd> to move across columns and{" "}
            <kbd className="rounded border border-ivory-200 bg-white px-1">Enter</kbd> to save &amp; move down.
          </span>
          <span>Showing {rows.length} row(s)</span>
        </div>
      </div>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Gold Entry Record"
        description={
          deleteTarget
            ? `Are you sure you want to delete Bill "${deleteTarget.bill_number}" (${deleteTarget.name})? Turnover reports will update automatically and this deletion will be logged for audit.`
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

