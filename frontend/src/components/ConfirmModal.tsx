import React, { useState } from "react";
import { AlertTriangle, X } from "lucide-react";

interface ConfirmModalProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  showReasonInput?: boolean;
  reasonPlaceholder?: string;
  isBusy?: boolean;
  onConfirm: (reason?: string) => void;
  onCancel: () => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  open,
  title,
  description,
  confirmLabel = "Delete Record",
  showReasonInput = false,
  reasonPlaceholder = "Optional reason for audit log...",
  isBusy = false,
  onConfirm,
  onCancel,
}) => {
  const [reason, setReason] = useState("");

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-charcoal-950/60 p-4">
      <div className="w-full max-w-md rounded-lg border border-ivory-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-ivory-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-red-50 text-red-700">
              <AlertTriangle className="h-4 w-4" />
            </div>
            <h3 className="text-base font-semibold text-charcoal-900">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={isBusy}
            className="rounded p-1 text-charcoal-500 hover:bg-ivory-100 hover:text-charcoal-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 px-5 py-4">
          <p className="text-sm leading-relaxed text-charcoal-700">{description}</p>
          {showReasonInput && (
            <div>
              <label className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-charcoal-600">
                Audit Note (Optional)
              </label>
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={reasonPlaceholder}
                className="w-full rounded-md border border-ivory-200 bg-ivory-50 px-3 py-2 text-sm text-charcoal-900 outline-none focus:border-gold-500 focus:bg-white"
              />
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-ivory-200 bg-ivory-50 px-5 py-3.5 rounded-b-lg">
          <button
            type="button"
            onClick={onCancel}
            disabled={isBusy}
            className="rounded-md border border-ivory-200 bg-white px-4 py-2 text-sm font-medium text-charcoal-700 hover:bg-ivory-100 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              onConfirm(reason.trim() || undefined);
              setReason("");
            }}
            disabled={isBusy}
            className="rounded-md bg-red-700 px-4 py-2 text-sm font-medium text-white hover:bg-red-800 disabled:opacity-50"
          >
            {isBusy ? "Deleting..." : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

