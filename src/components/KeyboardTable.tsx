"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Check, LayoutGrid, Pencil, Table2, X } from "lucide-react";

export interface KeyboardColumn<T> {
  key: string;
  label: string;
  align?: "left" | "right" | "center";
  minWidth?: string;
  editable?: boolean;
  editType?: "text" | "number" | "date" | "select";
  options?: readonly string[] | { label: string; value: string }[];
  getEditValue?: (row: T) => string;
  render: (row: T) => React.ReactNode;
  isAction?: boolean;
}

export function KeyboardTable<T>({
  columns,
  rows,
  rowKey,
  loading = false,
  emptyMessage = "No records found.",
  onCellSave,
  maxHeightClass = "max-h-[68vh]",
  renderMobileCard,
}: {
  columns: KeyboardColumn<T>[];
  rows: T[];
  rowKey: (row: T) => string | number;
  loading?: boolean;
  emptyMessage?: string;
  onCellSave?: (row: T, colKey: string, nextValue: string) => Promise<void>;
  maxHeightClass?: string;
  renderMobileCard?: (row: T) => React.ReactNode;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [mobileView, setMobileView] = useState<"cards" | "table">("cards");
  const [editingCell, setEditingCell] = useState<{
    rowIdx: number;
    colIdx: number;
    rowId: string | number;
    colKey: string;
    initialValue: string;
  } | null>(null);
  const [draftValue, setDraftValue] = useState("");
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | HTMLSelectElement | null>(null);

  useEffect(() => {
    if (editingCell && inputRef.current) {
      inputRef.current.focus();
      if (inputRef.current instanceof HTMLInputElement && inputRef.current.type === "text") {
        inputRef.current.select();
      }
    }
  }, [editingCell]);

  const focusCell = useCallback(
    (r: number, c: number) => {
      if (r < 0 || r >= rows.length || c < 0 || c >= columns.length) return;
      const el = containerRef.current?.querySelector<HTMLElement>(
        `[data-grid-cell="${r}-${c}"]`
      );
      if (el) {
        el.focus();
        el.scrollIntoView({ block: "nearest", inline: "nearest" });
      }
    },
    [rows.length, columns.length]
  );

  const startEditing = useCallback(
    (rowIdx: number, colIdx: number, overrideInitial?: string) => {
      const col = columns[colIdx];
      const row = rows[rowIdx];
      if (!col || !row || !col.editable || !onCellSave) return;
      const currentVal = col.getEditValue ? col.getEditValue(row) : "";
      setEditingCell({
        rowIdx,
        colIdx,
        rowId: rowKey(row),
        colKey: col.key,
        initialValue: currentVal,
      });
      setDraftValue(overrideInitial !== undefined ? overrideInitial : currentVal);
    },
    [columns, rows, rowKey, onCellSave]
  );

  const commitEdit = useCallback(
    async (moveTo?: { r: number; c: number }) => {
      if (!editingCell || !onCellSave) {
        setEditingCell(null);
        return;
      }
      const { rowIdx, colIdx, colKey, initialValue } = editingCell;
      const row = rows[rowIdx];
      const trimmed = draftValue.trim();
      setEditingCell(null);

      if (row && trimmed !== initialValue.trim()) {
        const key = `${rowKey(row)}-${colKey}`;
        setSavingKey(key);
        try {
          await onCellSave(row, colKey, draftValue);
        } finally {
          setSavingKey(null);
        }
      }

      if (moveTo) {
        requestAnimationFrame(() => focusCell(moveTo.r, moveTo.c));
      } else {
        requestAnimationFrame(() => focusCell(rowIdx, colIdx));
      }
    },
    [editingCell, draftValue, rows, rowKey, onCellSave, focusCell]
  );

  const handleCellKeyDown = (
    e: React.KeyboardEvent<HTMLTableCellElement>,
    rIdx: number,
    cIdx: number
  ) => {
    if (editingCell) return;
    const col = columns[cIdx];

    if (e.key === "ArrowRight") {
      e.preventDefault();
      focusCell(rIdx, Math.min(columns.length - 1, cIdx + 1));
      return;
    }
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      focusCell(rIdx, Math.max(0, cIdx - 1));
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      focusCell(Math.min(rows.length - 1, rIdx + 1), cIdx);
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      focusCell(Math.max(0, rIdx - 1), cIdx);
      return;
    }
    if (e.key === "Tab") {
      e.preventDefault();
      if (e.shiftKey) {
        if (cIdx > 0) focusCell(rIdx, cIdx - 1);
        else if (rIdx > 0) focusCell(rIdx - 1, columns.length - 1);
      } else {
        if (cIdx < columns.length - 1) focusCell(rIdx, cIdx + 1);
        else if (rIdx < rows.length - 1) focusCell(rIdx + 1, 0);
      }
      return;
    }
    if (e.key === "Enter" || e.key === "F2") {
      if (col.editable && onCellSave) {
        e.preventDefault();
        startEditing(rIdx, cIdx);
      } else {
        e.preventDefault();
        focusCell(Math.min(rows.length - 1, rIdx + 1), cIdx);
      }
      return;
    }
    // Direct character typing enters edit mode for text/number cells
    if (
      col.editable &&
      onCellSave &&
      col.editType !== "select" &&
      col.editType !== "date" &&
      e.key.length === 1 &&
      !e.ctrlKey &&
      !e.metaKey &&
      !e.altKey
    ) {
      e.preventDefault();
      startEditing(rIdx, cIdx, e.key);
    }
  };

  const handleEditorKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement | HTMLSelectElement>,
    rIdx: number,
    cIdx: number
  ) => {
    if (e.key === "Escape") {
      e.preventDefault();
      setEditingCell(null);
      requestAnimationFrame(() => focusCell(rIdx, cIdx));
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      commitEdit({ r: Math.min(rows.length - 1, rIdx + 1), c: cIdx });
      return;
    }
    if (e.key === "Tab") {
      e.preventDefault();
      if (e.shiftKey) {
        const prev = cIdx > 0 ? { r: rIdx, c: cIdx - 1 } : { r: Math.max(0, rIdx - 1), c: columns.length - 1 };
        commitEdit(prev);
      } else {
        const next =
          cIdx < columns.length - 1
            ? { r: rIdx, c: cIdx + 1 }
            : { r: Math.min(rows.length - 1, rIdx + 1), c: 0 };
        commitEdit(next);
      }
    }
  };

  const showCardsOnMobile = Boolean(renderMobileCard) && mobileView === "cards";

  return (
    <div className="space-y-2.5">
      {renderMobileCard && (
        <div className="no-print flex items-center justify-between gap-2 md:hidden">
          <span className="text-xs font-medium text-slate-500">
            {rows.length} {rows.length === 1 ? "record" : "records"}
          </span>
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setMobileView("cards")}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 ${
                mobileView === "cards"
                  ? "bg-[#c2410c] text-white"
                  : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" /> Cards
            </button>
            <button
              type="button"
              onClick={() => setMobileView("table")}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 ${
                mobileView === "table"
                  ? "bg-[#c2410c] text-white"
                  : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              <Table2 className="h-3.5 w-3.5" /> Table
            </button>
          </div>
        </div>
      )}

      {showCardsOnMobile && (
        <div className="space-y-3 md:hidden">
          {loading ? (
            <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
              Loading records...
            </div>
          ) : rows.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
              {emptyMessage}
            </div>
          ) : (
            rows.map((row) => (
              <React.Fragment key={rowKey(row)}>{renderMobileCard?.(row)}</React.Fragment>
            ))
          )}
        </div>
      )}

      <div
        ref={containerRef}
        className={`${showCardsOnMobile ? "hidden md:block" : "block"} overflow-auto ${maxHeightClass} rounded-xl border border-slate-200 bg-white shadow-xs`}
      >
      <table className="w-full border-collapse text-left text-sm">
        <thead className="sticky top-0 z-20 border-b border-slate-200 bg-[#fcfaf2] text-xs font-semibold uppercase text-slate-600 shadow-[0_1px_0_0_#e2e8f0]">
          <tr>
            {columns.map((col, colIdx) => (
              <th
                key={col.key}
                style={{ minWidth: col.minWidth || "120px" }}
                className={`px-3.5 py-3 sm:px-4 whitespace-nowrap ${
                  colIdx === 0 ? "sticky left-0 z-30 bg-[#fcfaf2] shadow-[1px_0_0_#e2e8f0]" : ""
                } ${
                  col.align === "right"
                    ? "text-right"
                    : col.align === "center"
                    ? "text-center"
                    : "text-left"
                } ${col.isAction ? "no-print" : ""}`}
              >
                <span className="inline-flex items-center gap-1">
                  {col.label}
                  {col.editable && onCellSave && (
                    <span
                      title="Editable cell (Double-click, tap pencil, or press Enter)"
                      className="text-[10px] font-normal text-[#b45309]"
                    >
                      ✎
                    </span>
                  )}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {loading ? (
            <tr>
              <td colSpan={columns.length} className="px-4 py-8 text-center text-slate-500">
                Loading records...
              </td>
            </tr>
          ) : rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className="px-4 py-8 text-center text-slate-500">
                {emptyMessage}
              </td>
            </tr>
          ) : (
            rows.map((row, rIdx) => {
              const id = rowKey(row);
              return (
                <tr key={id} className="group hover:bg-[#fcfaf2]">
                  {columns.map((col, cIdx) => {
                    const isEditing =
                      editingCell?.rowIdx === rIdx && editingCell?.colIdx === cIdx;
                    const isSaving = savingKey === `${id}-${col.key}`;
                    const alignCls =
                      col.align === "right"
                        ? "text-right"
                        : col.align === "center"
                        ? "text-center"
                        : "text-left";

                    return (
                      <td
                        key={col.key}
                        data-grid-cell={`${rIdx}-${cIdx}`}
                        tabIndex={0}
                        onKeyDown={(e) => handleCellKeyDown(e, rIdx, cIdx)}
                        onDoubleClick={() => {
                          if (col.editable && onCellSave) startEditing(rIdx, cIdx);
                        }}
                        style={{ minWidth: col.minWidth || "120px" }}
                        className={`px-3.5 py-3 sm:px-4 align-middle ${
                          cIdx === 0
                            ? "sticky left-0 z-10 bg-white group-hover:bg-[#fcfaf2] shadow-[1px_0_0_#f1f5f9]"
                            : ""
                        } ${alignCls} ${
                          col.isAction ? "no-print" : ""
                        } ${
                          col.editable && onCellSave ? "cursor-cell" : ""
                        } focus:outline-none focus:ring-2 focus:ring-inset focus:ring-[#c2410c] focus:bg-[#fff7ed]/60 ${
                          isSaving ? "opacity-60" : ""
                        }`}
                      >
                        {isEditing ? (
                          <div className="flex items-center gap-1">
                            {col.editType === "select" && col.options ? (
                              <select
                                ref={(el) => {
                                  inputRef.current = el;
                                }}
                                value={draftValue}
                                onChange={(e) => setDraftValue(e.target.value)}
                                onKeyDown={(e) => handleEditorKeyDown(e, rIdx, cIdx)}
                                onBlur={() => commitEdit()}
                                className="w-full min-h-[34px] rounded border border-[#c2410c] bg-white px-2 py-1 text-xs font-medium text-slate-900 focus:outline-none"
                              >
                                {col.options.map((opt) => {
                                  const val = typeof opt === "string" ? opt : opt.value;
                                  const lbl = typeof opt === "string" ? opt : opt.label;
                                  return (
                                    <option key={val} value={val}>
                                      {lbl}
                                    </option>
                                  );
                                })}
                              </select>
                            ) : (
                              <input
                                ref={(el) => {
                                  inputRef.current = el;
                                }}
                                type={col.editType === "date" ? "date" : "text"}
                                inputMode={col.editType === "number" ? "decimal" : undefined}
                                value={draftValue}
                                onChange={(e) => setDraftValue(e.target.value)}
                                onWheel={(e) => {
                                  e.stopPropagation();
                                }}
                                onKeyDown={(e) => handleEditorKeyDown(e, rIdx, cIdx)}
                                onBlur={() => commitEdit()}
                                className={`w-full min-h-[34px] rounded border border-[#c2410c] bg-white px-2 py-1 text-xs font-medium text-slate-900 focus:outline-none ${
                                  col.align === "right" ? "text-right" : ""
                                }`}
                              />
                            )}
                            <button
                              type="button"
                              onMouseDown={(e) => e.preventDefault()}
                              onClick={() => commitEdit()}
                              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded bg-emerald-600 text-white hover:bg-emerald-700"
                              title="Save cell"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onMouseDown={(e) => e.preventDefault()}
                              onClick={() => setEditingCell(null)}
                              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded border border-slate-300 bg-white text-slate-600 hover:bg-slate-100"
                              title="Cancel edit"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1.5 w-full justify-between">
                            <span className={col.align === "right" ? "ml-auto" : ""}>
                              {col.render(row)}
                            </span>
                            {col.editable && onCellSave && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  startEditing(rIdx, cIdx);
                                }}
                                className="md:hidden inline-flex h-6 w-6 shrink-0 items-center justify-center rounded border border-[#fed7aa] bg-[#fff7ed] text-[#c2410c]"
                                title={`Edit ${col.label}`}
                              >
                                <Pencil className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })
          )}
        </tbody>
      </table>
      </div>
    </div>
  );
}
