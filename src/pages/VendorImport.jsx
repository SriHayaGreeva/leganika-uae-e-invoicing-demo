import React, { useState, useRef } from "react";
import { base44 } from "@/api/base44Client";
import { useToast } from "@/components/ui/use-toast";
import { useQueryClient } from "@tanstack/react-query";
import {
  UploadCloud, FileSpreadsheet, Loader2, CheckCircle2, XCircle, Trash2, Package,
} from "lucide-react";

// Parse a vendor reconciliation filename like "A038-ARLAFOODSLLCFEB-2026.xlsx"
// into { code, vendor, period }. Best-effort; user can edit before importing.
function parseFilename(name) {
  const base = name.replace(/\.(xlsx|xls)$/i, "");
  const dashIdx = base.indexOf("-");
  let code = "", rest = base;
  if (dashIdx > 0 && /^[A-Z0-9]{1,6}$/i.test(base.slice(0, dashIdx))) {
    code = base.slice(0, dashIdx);
    rest = base.slice(dashIdx + 1);
  }
  const m = rest.match(/(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)[-]?(\d{4})$/i);
  let vendor = rest, period = "";
  if (m) {
    vendor = rest.slice(0, m.index);
    period = `${m[1].toUpperCase()}-${m[2]}`;
  }
  return { code, vendor, period };
}

const STATUS_META = {
  pending: { label: "Ready", cls: "bg-slate-100 text-slate-600" },
  uploading: { label: "Uploading", cls: "bg-blue-100 text-blue-700" },
  processing: { label: "Processing", cls: "bg-indigo-100 text-indigo-700" },
  done: { label: "Imported", cls: "bg-emerald-100 text-emerald-700" },
  failed: { label: "Failed", cls: "bg-red-100 text-red-700" },
};

export default function VendorImport() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [rows, setRows] = useState([]);
  const [importing, setImporting] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const inputRef = useRef(null);

  const handleFiles = (files) => {
    const newRows = Array.from(files).map((file) => {
      const parsed = parseFilename(file.name);
      return { file, ...parsed, status: "pending", result: null, error: null };
    });
    setRows((r) => [...r, ...newRows]);
  };

  const updateRow = (idx, patch) =>
    setRows((r) => r.map((row, i) => (i === idx ? { ...row, ...patch } : row)));

  const removeRow = (idx) => setRows((r) => r.filter((_, i) => i !== idx));

  const importAll = async () => {
    const queue = rows
      .map((r, i) => ({ ...r, idx: i }))
      .filter((r) => r.status === "pending" || r.status === "failed");
    if (queue.length === 0) {
      toast({ title: "Nothing to import", description: "Add spreadsheet files first", variant: "destructive" });
      return;
    }
    setImporting(true);
    for (const row of queue) {
      if (!row.vendor) {
        updateRow(row.idx, { status: "failed", error: "Vendor name required" });
        continue;
      }
      updateRow(row.idx, { status: "uploading", error: null });
      try {
        const { file_url } = await base44.integrations.Core.UploadFile({ file: row.file });
        updateRow(row.idx, { status: "processing" });
        const res = await base44.functions.invoke("importVendorRecon", {
          file_url,
          vendor_name: row.vendor,
          vendor_code: row.code,
          period: row.period,
        });
        const data = res.data || res;
        if (data.success) {
          updateRow(row.idx, { status: "done", result: data });
        } else {
          updateRow(row.idx, { status: "failed", error: data.message || data.error || "Import failed" });
        }
      } catch (e) {
        updateRow(row.idx, { status: "failed", error: e.message });
      }
    }
    setImporting(false);
    queryClient.invalidateQueries(["invoices-list"]);
    queryClient.invalidateQueries(["invoices"]);
    queryClient.invalidateQueries(["dashboard-invoices"]);
    queryClient.invalidateQueries(["settings-partners"]);
    const totalImported = rows.reduce((s, r) => s + (r.result?.imported || 0), 0);
    toast({ title: "Bulk import complete", description: `${totalImported} inbound invoices created` });
  };

  const doneCount = rows.filter((r) => r.status === "done").length;
  const failedCount = rows.filter((r) => r.status === "failed").length;
  const totalImported = rows.reduce((s, r) => s + (r.result?.imported || 0), 0);
  const inputCls = "w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900";

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Bulk Vendor Import</h1>
        <p className="text-sm text-slate-500 mt-1">
          Upload multiple vendor reconciliation spreadsheets at once. PUR (purchase) entries are automatically
          extracted and mapped into draft inbound invoices ready for PINT AE validation.
        </p>
      </div>

      {/* Dropzone */}
      <div
        onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => { e.preventDefault(); setDragOver(false); handleFiles(e.dataTransfer.files); }}
        onClick={() => inputRef.current?.click()}
        className={`border-2 border-dashed rounded-xl p-10 text-center cursor-pointer transition-colors ${
          dragOver ? "border-slate-900 bg-slate-50" : "border-slate-300 bg-white hover:border-slate-400"
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".xlsx,.xls"
          multiple
          className="hidden"
          onChange={(e) => { handleFiles(e.target.files); e.target.value = ""; }}
        />
        <UploadCloud className="w-10 h-10 text-slate-400 mx-auto mb-3" />
        <p className="text-sm font-medium text-slate-700">Drop vendor reconciliation spreadsheets here, or click to browse</p>
        <p className="text-xs text-slate-400 mt-1">Supports multiple .xlsx files · vendor code, name and period are auto-detected from the filename</p>
      </div>

      {/* Summary + actions */}
      {rows.length > 0 && (
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div className="flex gap-3">
            <div className="bg-white border border-slate-200 rounded-lg px-4 py-2">
              <p className="text-[10px] uppercase text-slate-400 font-semibold">Files</p>
              <p className="text-lg font-bold text-slate-900">{rows.length}</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg px-4 py-2">
              <p className="text-[10px] uppercase text-slate-400 font-semibold">Imported</p>
              <p className="text-lg font-bold text-emerald-600">{doneCount}</p>
            </div>
            {failedCount > 0 && (
              <div className="bg-white border border-slate-200 rounded-lg px-4 py-2">
                <p className="text-[10px] uppercase text-slate-400 font-semibold">Failed</p>
                <p className="text-lg font-bold text-red-600">{failedCount}</p>
              </div>
            )}
            <div className="bg-white border border-slate-200 rounded-lg px-4 py-2">
              <p className="text-[10px] uppercase text-slate-400 font-semibold">Invoices Created</p>
              <p className="text-lg font-bold text-slate-900">{totalImported}</p>
            </div>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => setRows([])}
              disabled={importing}
              className="px-4 py-2 text-sm font-medium text-slate-600 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50"
            >
              Clear
            </button>
            <button
              onClick={importAll}
              disabled={importing || rows.every((r) => r.status === "done")}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50"
            >
              {importing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Package className="w-4 h-4" />}
              {importing ? "Importing..." : "Import All"}
            </button>
          </div>
        </div>
      )}

      {/* File table */}
      {rows.length > 0 && (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 text-left border-b border-slate-200">
                <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">File</th>
                <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">Vendor Code</th>
                <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">Vendor Name</th>
                <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">Period</th>
                <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">Status</th>
                <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase text-right">Result</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, idx) => {
                const meta = STATUS_META[row.status];
                const editable = row.status === "pending" || row.status === "failed";
                return (
                  <tr key={idx} className="border-t border-slate-100 align-top">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <FileSpreadsheet className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                        <span className="text-xs font-mono text-slate-700 break-all max-w-[220px]">{row.file.name}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <input
                        value={row.code}
                        disabled={!editable}
                        onChange={(e) => updateRow(idx, { code: e.target.value })}
                        className={`${inputCls} font-mono w-20`}
                      />
                    </td>
                    <td className="px-4 py-3">
                      <input
                        value={row.vendor}
                        disabled={!editable}
                        onChange={(e) => updateRow(idx, { vendor: e.target.value })}
                        className={inputCls}
                      />
                    </td>
                    <td className="px-4 py-3">
                      <input
                        value={row.period}
                        disabled={!editable}
                        onChange={(e) => updateRow(idx, { period: e.target.value })}
                        className={`${inputCls} w-24`}
                      />
                    </td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center gap-1.5 px-2 py-1 text-xs font-medium rounded ${meta.cls}`}>
                        {(row.status === "uploading" || row.status === "processing") && <Loader2 className="w-3 h-3 animate-spin" />}
                        {row.status === "done" && <CheckCircle2 className="w-3 h-3" />}
                        {row.status === "failed" && <XCircle className="w-3 h-3" />}
                        {meta.label}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {row.result?.imported != null ? (
                        <span className="text-xs font-medium text-emerald-700">{row.result.imported} invoices</span>
                      ) : row.error ? (
                        <span className="text-xs text-red-600 max-w-[200px] block ml-auto">{row.error}</span>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {editable && (
                        <button onClick={() => removeRow(idx)} className="p-1 text-slate-400 hover:text-red-600">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {rows.length === 0 && (
        <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 flex items-start gap-3">
          <Package className="w-5 h-5 text-blue-600 mt-0.5 flex-shrink-0" />
          <div className="text-xs text-blue-800">
            <p className="font-medium mb-1">How it works</p>
            <ul className="list-disc list-inside space-y-0.5 text-blue-700">
              <li>Upload one or more vendor reconciliation spreadsheets (the OUTSTANDING DETAILS format).</li>
              <li>Vendor code, name and period are auto-detected from each filename — edit if needed.</li>
              <li>Click <strong>Import All</strong> — each file is parsed and its PUR (purchase) entries become draft inbound invoices with lines, lifecycle events and transmission records.</li>
              <li>Imported invoices appear in the Invoice Workspace for PINT AE validation and clearance.</li>
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}