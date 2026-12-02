"use client";

import React, { useState } from "react";
import { AlertCircle, CheckCircle2, Download, FileSpreadsheet, Upload } from "lucide-react";
import { Modal, StatusBadge } from "@/components/ui";
import { useApp } from "@/components/AppContext";

interface PreviewRow {
  rowNumber: number;
  status: "VALID" | "INVALID" | "DUPLICATE";
  errors: string[];
  invalidFields: string[];
  raw: Record<string, string>;
}

interface ImportResponse {
  mode: "preview" | "commit";
  headers: string[];
  summary: {
    totalRows: number;
    validCount?: number;
    successCount?: number;
    failedCount?: number;
    invalidCount: number;
    duplicateCount: number;
  };
  rows: PreviewRow[];
  failedRows?: { rowNumber: number; lrNo: string; reason: string }[];
}

export function TripExcelImportModal({
  open,
  onClose,
  onImported,
}: {
  open: boolean;
  onClose: () => void;
  onImported: () => void;
}) {
  const { notify } = useApp();
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ImportResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState("");

  async function submitImport(action: "preview" | "commit") {
    if (!file) return;
    setLoading(true);
    setErrorMsg("");
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("action", action);
      const res = await fetch("/api/trips/import", {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Import failed");
      }
      setResult(data);
      if (action === "commit") {
        notify(
          `Trip import finished: ${data.summary.successCount} imported, ${data.summary.failedCount} failed.`
        );
        onImported();
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to process Excel file";
      setErrorMsg(msg);
      notify(msg, "error");
    } finally {
      setLoading(false);
    }
  }

  function handleClose() {
    setFile(null);
    setResult(null);
    setErrorMsg("");
    onClose();
  }

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="Import Trips from Excel (.xlsx / .xls)"
      maxWidth="max-w-6xl"
    >
      <div className="space-y-4">
        {/* Step 1: Template Download */}
        <div className="flex flex-col gap-3 rounded-xl border border-[#eae4d3] bg-[#fcfaf2] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-bold text-[#451a03]">
              <FileSpreadsheet className="h-4 w-4 text-[#c2410c]" />
              <span>Exact Trip Excel Format (25 Columns)</span>
            </div>
            <p className="text-[11px] text-[#64748b]">
              S.No, Date, LR No, Truck No, Driver No, Transport Name, Shipper Name, From, To,
              Material, Loading Weight, Unloading Weight, Package No, Rate, Shipper Rate, Trucker
              Rate, Bill Amt, Advance, Paid Advance Date, TDS Deduction, Deduction, Balance Amt,
              Paid POD Amt, POD Date, Balance
            </p>
          </div>
          <a
            href="/api/trips/import?mode=template"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[#fed7aa] bg-white px-3.5 py-2 text-xs font-semibold text-[#c2410c] hover:bg-[#fff7ed]"
          >
            <Download className="h-4 w-4" /> Download Excel Template
          </a>
        </div>

        {/* Step 2: File Upload */}
        <div className="flex flex-col gap-2 rounded-xl border border-[#e2e8f0] bg-white p-4 sm:flex-row sm:items-center">
          <input
            type="file"
            accept=".xlsx,.xls"
            onChange={(e) => {
              setFile(e.target.files?.[0] || null);
              setResult(null);
              setErrorMsg("");
            }}
            className="block w-full text-sm text-[#64748b] file:mr-3 file:rounded-lg file:border-0 file:bg-[#ffedd5] file:px-3.5 file:py-2 file:text-xs file:font-semibold file:text-[#c2410c] hover:file:bg-[#fed7aa]"
          />
          <button
            type="button"
            disabled={!file || loading}
            onClick={() => submitImport("preview")}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[#78350f] px-4 py-2 text-xs font-semibold text-white hover:bg-[#451a03] disabled:opacity-50"
          >
            <Upload className="h-3.5 w-3.5" />
            {loading ? "Processing..." : "Validate & Preview"}
          </button>
        </div>

        {errorMsg && (
          <div className="flex items-start gap-2 rounded-lg border border-[#fecaca] bg-[#fef2f2] p-3 text-xs text-[#991b1b]">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Step 3: Preview & Results */}
        {result && (
          <div className="space-y-3">
            {result.mode === "preview" ? (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 text-center">
                <div className="rounded-lg border border-[#e2e8f0] bg-white p-2.5">
                  <div className="text-[11px] font-medium text-[#64748b]">Total Rows</div>
                  <div className="text-lg font-bold text-[#0f172a]">
                    {result.summary.totalRows}
                  </div>
                </div>
                <div className="rounded-lg border border-emerald-200 bg-[#dcfce7] p-2.5">
                  <div className="text-[11px] font-medium text-[#166534]">Valid Ready</div>
                  <div className="text-lg font-bold text-[#166534]">
                    {result.summary.validCount ?? 0}
                  </div>
                </div>
                <div className="rounded-lg border border-[#fecaca] bg-[#fee2e2] p-2.5">
                  <div className="text-[11px] font-medium text-[#991b1b]">Invalid / Missing</div>
                  <div className="text-lg font-bold text-[#991b1b]">
                    {result.summary.invalidCount}
                  </div>
                </div>
                <div className="rounded-lg border border-[#fde68a] bg-[#fef9c3] p-2.5">
                  <div className="text-[11px] font-medium text-[#b45309]">Duplicate LR No</div>
                  <div className="text-lg font-bold text-[#b45309]">
                    {result.summary.duplicateCount}
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-2 rounded-xl border border-emerald-200 bg-[#dcfce7] p-4 text-xs text-[#166534] sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2 font-semibold">
                  <CheckCircle2 className="h-5 w-5 shrink-0" />
                  <span>
                    Import Complete — Successful:{" "}
                    <strong className="text-sm">{result.summary.successCount ?? 0}</strong> |
                    Failed / Skipped:{" "}
                    <strong className="text-sm text-[#991b1b]">
                      {result.summary.failedCount ?? 0}
                    </strong>{" "}
                    (Total Rows: {result.summary.totalRows})
                  </span>
                </div>
              </div>
            )}

            {/* Preview Table with exact columns */}
            <div className="max-h-80 overflow-auto rounded-xl border border-[#e2e8f0]">
              <table className="w-full text-left text-[11px] whitespace-nowrap">
                <thead className="sticky top-0 z-10 border-b border-[#e2e8f0] bg-[#fcfaf2] font-semibold text-[#451a03]">
                  <tr>
                    <th className="px-2.5 py-2">Row</th>
                    <th className="px-2.5 py-2">Status</th>
                    <th className="px-2.5 py-2">Validation Details</th>
                    {result.headers.map((h) => (
                      <th key={h} className="px-2.5 py-2">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {result.rows.map((row) => (
                    <tr
                      key={row.rowNumber}
                      className={
                        row.status === "INVALID"
                          ? "bg-[#fef2f2]/60"
                          : row.status === "DUPLICATE"
                          ? "bg-[#fef9c3]/50"
                          : ""
                      }
                    >
                      <td className="px-2.5 py-2 font-mono">{row.rowNumber}</td>
                      <td className="px-2.5 py-2">
                        <StatusBadge status={row.status} />
                      </td>
                      <td className="px-2.5 py-2 text-[#991b1b] max-w-xs truncate">
                        {row.errors.length > 0 ? (
                          <span title={row.errors.join("; ")}>{row.errors.join("; ")}</span>
                        ) : (
                          <span className="text-[#166534]">Valid</span>
                        )}
                      </td>
                      {result.headers.map((h) => {
                        const isBad = row.invalidFields.includes(h);
                        return (
                          <td
                            key={h}
                            className={`px-2.5 py-2 ${
                              isBad
                                ? "bg-[#fee2e2] font-semibold text-[#991b1b]"
                                : "text-[#0f172a]"
                            }`}
                          >
                            {row.raw[h] || (isBad ? "(missing)" : "-")}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {result.mode === "preview" && (result.summary.validCount ?? 0) > 0 && (
              <div className="flex items-center justify-between pt-1">
                <span className="text-xs text-[#64748b]">
                  Only valid rows will be imported. Invalid & duplicate LR rows will be skipped.
                </span>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => submitImport("commit")}
                  className="rounded-lg bg-[#c2410c] px-4 py-2 text-xs font-semibold text-white hover:bg-[#9a3412] disabled:opacity-50"
                >
                  {loading
                    ? "Importing..."
                    : `Confirm & Import ${result.summary.validCount} Valid Trip(s)`}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
