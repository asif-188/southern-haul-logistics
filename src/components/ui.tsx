"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Download,
  Eye,
  FileText,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useApp } from "./AppContext";
import { ENTITY_DOCUMENT_TYPES } from "@/lib/constants";

export function StatusBadge({ status }: { status: string }) {
  const s = status.toLowerCase();
  let cls = "bg-slate-100 text-slate-700 border-slate-200";
  if (
    ["available", "completed", "paid", "converted", "valid"].includes(s)
  ) {
    cls = "bg-[#dcfce7] text-[#166534] border-emerald-200";
  } else if (
    ["in transit", "on trip", "loading completed", "reached destination", "partially paid", "interested", "negotiation"].includes(s)
  ) {
    cls = "bg-[#ffedd5] text-[#9a3412] border-[#fed7aa]";
  } else if (
    ["pending truck allocation", "allocated", "truck allocated", "loading pending", "unloading pending", "follow-up", "expiring_soon", "unpaid"].includes(s)
  ) {
    cls = "bg-[#fef9c3] text-[#b45309] border-[#fde68a]";
  } else if (
    ["cancelled", "lost", "expired", "under maintenance", "inactive"].includes(s)
  ) {
    cls = "bg-[#fee2e2] text-[#991b1b] border-[#fecaca]";
  }

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${cls}`}
    >
      {status}
    </span>
  );
}

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-slate-900">{title}</h1>
        {subtitle && <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {actions && <div className="no-print flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
  maxWidth = "max-w-2xl",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;
  return (
    <div className="no-print fixed inset-0 z-50 flex items-end justify-center overflow-y-auto bg-slate-900/50 p-2 sm:items-start sm:p-4 sm:pt-8">
      <div className={`w-full ${maxWidth} rounded-2xl sm:rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden my-auto sm:my-0`}>
        <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 sm:px-5 sm:py-3.5">
          <h2 className="text-sm sm:text-base font-semibold text-slate-900 leading-snug break-words min-w-0">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="p-4 sm:p-5 max-h-[82dvh] overflow-y-auto overscroll-contain">{children}</div>
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = "Confirm",
  danger = false,
  loading = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (!open) return null;
  return (
    <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-xl">
        <div className="flex items-start gap-3">
          <div
            className={`rounded-full p-2 ${
              danger ? "bg-red-100 text-red-600" : "bg-amber-100 text-amber-600"
            }`}
          >
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-slate-900">{title}</h3>
            <p className="mt-1 text-sm text-slate-600">{message}</p>
          </div>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className={`rounded-lg px-3.5 py-2 text-sm font-medium text-white ${
              danger ? "bg-[#b91c1c] hover:bg-[#991b1b]" : "bg-[#c2410c] hover:bg-[#9a3412]"
            } disabled:opacity-60`}
          >
            {loading ? "Processing..." : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

interface DocRecord {
  id: number;
  entityType: string;
  entityId: number;
  documentType: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  storageProvider: string;
  uploadedByName?: string | null;
  uploadedAt: string;
}

export interface PendingDocItem {
  id: string;
  documentType: string;
  file: File;
}

export async function uploadPendingDocuments(
  entityType: string,
  entityId: number,
  queuedDocs: PendingDocItem[]
): Promise<{ uploadedCount: number; errorMessage?: string }> {
  if (!queuedDocs.length) return { uploadedCount: 0 };

  // Group files by selected document type so each batch preserves its category
  const byType = new Map<string, File[]>();
  for (const item of queuedDocs) {
    const arr = byType.get(item.documentType) || [];
    arr.push(item.file);
    byType.set(item.documentType, arr);
  }

  let uploadedCount = 0;
  for (const [documentType, files] of byType.entries()) {
    const fd = new FormData();
    fd.append("entityType", entityType);
    fd.append("entityId", String(entityId));
    fd.append("documentType", documentType);
    for (const file of files) {
      fd.append("files", file);
    }
    const res = await fetch("/api/documents", { method: "POST", body: fd });
    const data = await res.json();
    if (!res.ok) {
      return { uploadedCount, errorMessage: data.error || "Document upload failed" };
    }
    uploadedCount += files.length;
  }
  return { uploadedCount };
}

/** Upload queued files for a newly created record and surface a unified toast notification. */
export async function uploadAndNotifyPendingDocuments(
  notify: (msg: string, type?: "success" | "error") => void,
  successMessage: string,
  entityType: string,
  entityId: number | undefined,
  queuedDocs: PendingDocItem[]
): Promise<void> {
  if (queuedDocs.length > 0 && entityId) {
    const up = await uploadPendingDocuments(entityType, entityId, queuedDocs);
    if (up.errorMessage) {
      notify(`${successMessage} Document upload failed: ${up.errorMessage}`, "error");
    } else {
      notify(`${successMessage} (${up.uploadedCount} document(s) uploaded!)`);
    }
    return;
  }
  notify(successMessage);
}

export function PendingDocumentPicker({
  entityType,
  queuedDocs,
  onChange,
}: {
  entityType: keyof typeof ENTITY_DOCUMENT_TYPES | string;
  queuedDocs: PendingDocItem[];
  onChange: (next: PendingDocItem[]) => void;
}) {
  const { hasPermission } = useApp();
  const docTypes = ENTITY_DOCUMENT_TYPES[entityType] || ["Other Documents"];
  const [selectedDocType, setSelectedDocType] = useState(docTypes[0]);

  if (!hasPermission("canUploadDocuments")) return null;

  function handleSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const added: PendingDocItem[] = Array.from(files).map((file, idx) => ({
      id: `${Date.now()}-${idx}-${file.name}`,
      documentType: selectedDocType,
      file,
    }));
    onChange([...queuedDocs, ...added]);
    e.target.value = "";
  }

  function removeItem(id: string) {
    onChange(queuedDocs.filter((d) => d.id !== id));
  }

  return (
    <div className="space-y-2.5 rounded-lg border border-slate-200 bg-[#fcfaf2] p-3.5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="text-xs font-bold text-slate-800">
            Attach Documents (Optional) — {queuedDocs.length} selected
          </div>
          <div className="text-[11px] text-slate-500">
            Supported: PDF, JPG, JPEG, PNG, Excel. Uploaded automatically when saving.
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedDocType}
            onChange={(e) => setSelectedDocType(e.target.value)}
            className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
          >
            {docTypes.map((dt) => (
              <option key={dt} value={dt}>
                {dt}
              </option>
            ))}
          </select>
          <label className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-md border border-[#c2410c] bg-white px-3 py-1.5 text-xs font-semibold text-[#c2410c] hover:bg-[#fff7ed]">
            <Upload className="h-3.5 w-3.5" />
            <span>Choose / Camera</span>
            <input
              type="file"
              multiple
              accept="image/*,.pdf,.jpg,.jpeg,.png,.xlsx,.xls"
              onChange={handleSelect}
              className="hidden"
            />
          </label>
        </div>
      </div>

      {queuedDocs.length > 0 && (
        <div className="divide-y divide-slate-200 rounded-md border border-slate-200 bg-white">
          {queuedDocs.map((d) => (
            <div key={d.id} className="flex items-center justify-between px-3 py-1.5 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <FileText className="h-3.5 w-3.5 shrink-0 text-[#c2410c]" />
                <span className="truncate font-medium text-slate-800">{d.file.name}</span>
                <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600">
                  {d.documentType} • {(d.file.size / 1024).toFixed(1)} KB
                </span>
              </div>
              <button
                type="button"
                onClick={() => removeItem(d.id)}
                className="rounded p-1 text-red-600 hover:bg-red-50"
                title="Remove file"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function DocumentManager({
  entityType,
  entityId,
  onChanged,
}: {
  entityType: keyof typeof ENTITY_DOCUMENT_TYPES | string;
  entityId: number;
  onChanged?: () => void;
}) {
  const { hasPermission, notify } = useApp();
  const [docs, setDocs] = useState<DocRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const docTypes = ENTITY_DOCUMENT_TYPES[entityType] || ["Other Documents"];
  const [selectedDocType, setSelectedDocType] = useState(docTypes[0]);
  const [previewDoc, setPreviewDoc] = useState<DocRecord | null>(null);

  const loadDocs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/documents?entityType=${encodeURIComponent(entityType)}&entityId=${entityId}`
      );
      if (res.ok) {
        const data = await res.json();
        setDocs(data.documents || []);
      }
    } finally {
      setLoading(false);
    }
  }, [entityType, entityId]);

  useEffect(() => {
    loadDocs();
  }, [loadDocs]);

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("entityType", entityType);
      fd.append("entityId", String(entityId));
      fd.append("documentType", selectedDocType);
      for (const f of Array.from(files)) {
        fd.append("files", f);
      }
      const res = await fetch("/api/documents", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Upload failed");
      notify(`Uploaded ${files.length} document(s) to secure storage.`);
      await loadDocs();
      onChanged?.();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Upload failed", "error");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  async function handleReplace(docId: number, e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch(`/api/documents/${docId}`, { method: "PATCH", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Replace failed");
      notify("Document replaced successfully.");
      await loadDocs();
      onChanged?.();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Replace failed", "error");
    } finally {
      e.target.value = "";
    }
  }

  async function handleDelete(docId: number) {
    try {
      const res = await fetch(`/api/documents/${docId}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Delete failed");
      notify("Document deleted.");
      await loadDocs();
      onChanged?.();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Delete failed", "error");
    }
  }

  return (
    <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/70 p-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="text-sm font-semibold text-slate-800">
          Documents & Cloud Storage ({docs.length})
        </div>
        {hasPermission("canUploadDocuments") && (
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedDocType}
              onChange={(e) => setSelectedDocType(e.target.value)}
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
            >
              {docTypes.map((dt) => (
                <option key={dt} value={dt}>
                  {dt}
                </option>
              ))}
            </select>
            <label className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-md bg-[#c2410c] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#9a3412]">
              <Upload className="h-3.5 w-3.5" />
              <span>{uploading ? "Uploading..." : "Upload / Camera"}</span>
              <input
                type="file"
                multiple
                accept="image/*,.pdf,.jpg,.jpeg,.png,.xlsx,.xls"
                onChange={handleUpload}
                disabled={uploading}
                className="hidden"
              />
            </label>
          </div>
        )}
      </div>

      {loading ? (
        <div className="text-xs text-slate-500">Loading documents...</div>
      ) : docs.length === 0 ? (
        <div className="rounded border border-dashed border-slate-300 bg-white p-4 text-center text-xs text-slate-500">
          No documents uploaded yet. Supported: PDF, JPG, JPEG, PNG, Excel.
        </div>
      ) : (
        <div className="divide-y divide-slate-200 rounded-md border border-slate-200 bg-white">
          {docs.map((d) => (
            <div
              key={d.id}
              className="flex flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <FileText className="mt-0.5 h-4 w-4 shrink-0 text-[#c2410c]" />
                <div className="min-w-0">
                  <div className="truncate text-xs font-semibold text-slate-900">{d.fileName}</div>
                  <div className="text-[11px] text-slate-500">
                    {d.documentType} • {(d.fileSize / 1024).toFixed(1)} KB •{" "}
                    {d.uploadedByName || "User"} •{" "}
                    {new Date(d.uploadedAt).toLocaleDateString("en-IN")}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {(d.mimeType.includes("image") || d.mimeType.includes("pdf")) && (
                  <button
                    type="button"
                    onClick={() => setPreviewDoc(d)}
                    className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-xs text-slate-700 hover:bg-slate-50"
                  >
                    <Eye className="h-3.5 w-3.5" /> Preview
                  </button>
                )}
                <a
                  href={`/api/documents/${d.id}`}
                  className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-xs text-slate-700 hover:bg-slate-50"
                >
                  <Download className="h-3.5 w-3.5" /> Download
                </a>
                {hasPermission("canUploadDocuments") && (
                  <label className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-200 px-2 py-1 text-xs text-slate-700 hover:bg-slate-50">
                    <RefreshCw className="h-3.5 w-3.5" /> Replace
                    <input
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png,.xlsx,.xls"
                      onChange={(e) => handleReplace(d.id, e)}
                      className="hidden"
                    />
                  </label>
                )}
                {hasPermission("canDeleteRecords") && (
                  <button
                    type="button"
                    onClick={() => handleDelete(d.id)}
                    className="inline-flex items-center gap-1 rounded border border-red-200 px-2 py-1 text-xs text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={Boolean(previewDoc)}
        onClose={() => setPreviewDoc(null)}
        title={previewDoc?.fileName || "Document Preview"}
        maxWidth="max-w-4xl"
      >
        {previewDoc && (
          <div className="space-y-3">
            <div className="flex justify-end gap-2">
              <a
                href={`/api/documents/${previewDoc.id}?inline=1`}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Open Fullscreen
              </a>
              <a
                href={`/api/documents/${previewDoc.id}`}
                className="rounded-md bg-[#c2410c] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#9a3412]"
              >
                Download
              </a>
            </div>
            <div className="flex justify-center">
              {previewDoc.mimeType.includes("image") ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={`/api/documents/${previewDoc.id}?inline=1`}
                  alt={previewDoc.fileName}
                  className="max-h-[65dvh] rounded object-contain"
                />
              ) : (
                <iframe
                  src={`/api/documents/${previewDoc.id}?inline=1`}
                  className="h-[65dvh] w-full rounded border border-slate-200"
                  title={previewDoc.fileName}
                />
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

export function ExcelImportExportModal({
  open,
  onClose,
  moduleName,
  title,
  onImported,
}: {
  open: boolean;
  onClose: () => void;
  moduleName: "shippers" | "leads" | "truck_owners" | "vehicles" | "drivers" | "brokers";
  title: string;
  onImported: () => void;
}) {
  const { notify } = useApp();
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [preview, setPreview] = useState<{
    mode: string;
    insertedCount?: number;
    skippedCount?: number;
    summary: { totalRows: number; validCount: number; invalidCount: number; duplicateCount: number };
    rows: {
      rowNumber: number;
      status: "VALID" | "INVALID" | "DUPLICATE";
      missingFields: string[];
      duplicateReason?: string;
      data: Record<string, unknown>;
    }[];
  } | null>(null);

  async function runImport(action: "preview" | "commit") {
    if (!file) return;
    setLoading(true);
    try {
      const fd = new FormData();
      fd.append("module", moduleName);
      fd.append("action", action);
      fd.append("file", file);
      const res = await fetch("/api/import-export", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Import failed");
      setPreview(data);
      if (action === "commit") {
        notify(`Imported ${data.insertedCount} ${title} record(s).`);
        onImported();
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : "Import failed", "error");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={`Import / Export ${title}`} maxWidth="max-w-3xl">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
          <div className="text-xs text-slate-600">
            Step 1: Download the Excel template, fill rows, then upload to validate before importing.
          </div>
          <div className="flex gap-2">
            <a
              href={`/api/import-export?module=${moduleName}&mode=template`}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              <Download className="h-3.5 w-3.5" /> Download Template
            </a>
            <a
              href={`/api/import-export?module=${moduleName}&mode=export`}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              <Download className="h-3.5 w-3.5" /> Export Existing Excel
            </a>
          </div>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <input
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={(e) => {
              setFile(e.target.files?.[0] || null);
              setPreview(null);
            }}
            className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-md file:border-0 file:bg-[#ffedd5] file:px-3 file:py-2 file:text-xs file:font-semibold file:text-[#c2410c] hover:file:bg-[#fed7aa]"
          />
          <button
            type="button"
            disabled={!file || loading}
            onClick={() => runImport("preview")}
            className="shrink-0 rounded-lg bg-[#78350f] px-4 py-2 text-xs font-semibold text-white hover:bg-[#451a03] disabled:opacity-50"
          >
            {loading ? "Checking..." : "Validate & Preview"}
          </button>
        </div>

        {preview && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
              <div className="rounded-lg border border-slate-200 p-2">
                <div className="text-xs text-slate-500">Total Rows</div>
                <div className="text-lg font-bold text-slate-900">{preview.summary.totalRows}</div>
              </div>
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-2">
                <div className="text-xs text-emerald-700">Valid</div>
                <div className="text-lg font-bold text-emerald-700">{preview.summary.validCount}</div>
              </div>
              <div className="rounded-lg border border-red-200 bg-red-50 p-2">
                <div className="text-xs text-red-700">Missing Fields</div>
                <div className="text-lg font-bold text-red-700">{preview.summary.invalidCount}</div>
              </div>
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-2">
                <div className="text-xs text-amber-700">Duplicates</div>
                <div className="text-lg font-bold text-amber-700">{preview.summary.duplicateCount}</div>
              </div>
            </div>

            {preview.mode === "commit" && (
              <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-800">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                Import finished: {preview.insertedCount} inserted, {preview.skippedCount} skipped.
              </div>
            )}

            <div className="max-h-60 overflow-auto rounded-lg border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-3 py-2">Row</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2">Validation Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {preview.rows.map((r) => (
                    <tr key={r.rowNumber}>
                      <td className="px-3 py-2 font-mono">{r.rowNumber}</td>
                      <td className="px-3 py-2">
                        <StatusBadge status={r.status} />
                      </td>
                      <td className="px-3 py-2 text-slate-600">
                        {r.missingFields.length > 0
                          ? `Missing: ${r.missingFields.join(", ")}`
                          : r.duplicateReason || "Ready to import"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {preview.mode === "preview" && preview.summary.validCount > 0 && (
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => runImport("commit")}
                  className="rounded-lg bg-[#c2410c] px-4 py-2 text-sm font-semibold text-white hover:bg-[#9a3412] disabled:opacity-50"
                >
                  Confirm Import ({preview.summary.validCount} Valid Rows)
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}

export type DatePreset = "all" | "today" | "yesterday" | "week" | "month" | "custom";

function localIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function getPresetDateBounds(preset: DatePreset): { from: string; to: string } {
  const now = new Date();
  const today = localIsoDate(now);
  if (preset === "today") return { from: today, to: today };
  if (preset === "yesterday") {
    const y = new Date(now);
    y.setDate(y.getDate() - 1);
    const yd = localIsoDate(y);
    return { from: yd, to: yd };
  }
  if (preset === "week") {
    const w = new Date(now);
    const dayIdx = w.getDay() === 0 ? 6 : w.getDay() - 1;
    w.setDate(w.getDate() - dayIdx);
    return { from: localIsoDate(w), to: today };
  }
  if (preset === "month") {
    const m = new Date(now.getFullYear(), now.getMonth(), 1);
    return { from: localIsoDate(m), to: today };
  }
  return { from: "", to: "" };
}

export function DateRangeFilter({
  preset,
  from,
  to,
  onChange,
}: {
  preset: DatePreset;
  from: string;
  to: string;
  onChange: (next: { preset: DatePreset; from: string; to: string }) => void;
}) {
  const options: { id: DatePreset; label: string }[] = [
    { id: "all", label: "All Dates" },
    { id: "today", label: "Today" },
    { id: "yesterday", label: "Yesterday" },
    { id: "week", label: "This Week" },
    { id: "month", label: "This Month" },
    { id: "custom", label: "Custom" },
  ];

  return (
    <div className="flex flex-col gap-2.5 pt-2.5 border-t border-slate-100 lg:flex-row lg:items-center lg:justify-between">
      <div className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 bg-[#fcfaf2] p-0.5 text-xs font-medium w-fit max-w-full">
        {options.map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => {
              if (opt.id === "custom") {
                onChange({ preset: "custom", from, to });
              } else {
                const bounds = getPresetDateBounds(opt.id);
                onChange({ preset: opt.id, from: bounds.from, to: bounds.to });
              }
            }}
            className={`rounded-md px-2.5 py-1.5 sm:py-1 transition-colors cursor-pointer ${
              preset === opt.id
                ? "bg-[#c2410c] text-white font-semibold shadow-xs"
                : "text-slate-600 hover:bg-white"
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2 text-xs">
        <Calendar className="h-4 w-4 shrink-0 text-[#c2410c]" />
        <label className="flex items-center gap-1.5 text-slate-600 font-medium">
          <span>From</span>
          <input
            type="date"
            value={from}
            aria-label="From Date"
            onChange={(e) => onChange({ preset: "custom", from: e.target.value, to })}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-800 focus:border-[#c2410c] focus:outline-none"
          />
        </label>
        <label className="flex items-center gap-1.5 text-slate-600 font-medium">
          <span>To</span>
          <input
            type="date"
            value={to}
            aria-label="To Date"
            onChange={(e) => onChange({ preset: "custom", from, to: e.target.value })}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-800 focus:border-[#c2410c] focus:outline-none"
          />
        </label>
        {(preset !== "all" || from || to) && (
          <button
            type="button"
            onClick={() => onChange({ preset: "all", from: "", to: "" })}
            className="rounded-md px-2 py-1 text-xs font-semibold text-[#c2410c] hover:bg-[#fff7ed]"
          >
            Clear
          </button>
        )}
      </div>
    </div>
  );
}
