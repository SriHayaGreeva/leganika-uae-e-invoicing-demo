import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Link } from "react-router-dom";
import {
  CheckCircle2, AlertTriangle, XCircle, GitCompare, RefreshCw, Download, FileSearch, Cloud,
} from "lucide-react";

const MATCH_STYLES = {
  matched: { badge: "bg-emerald-50 text-emerald-700 border-emerald-200", label: "Matched" },
  missing_in_sap: { badge: "bg-amber-50 text-amber-700 border-amber-200", label: "Missing in SAP" },
  mismatch: { badge: "bg-red-50 text-red-700 border-red-200", label: "Mismatch" },
  extra_in_sap: { badge: "bg-purple-50 text-purple-700 border-purple-200", label: "Extra in SAP" },
};

const fmtAed = (n) =>
  n == null ? "—" : Number(n).toLocaleString("en-AE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function SAPReconciliation() {
  const [filter, setFilter] = useState("all");

  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey: ["sap-reconciliation"],
    queryFn: async () => {
      const res = await base44.functions.invoke("sapAdapter", { action: "reconcile" });
      return res.data || res;
    },
  });

  const entries = data?.entries || [];
  const summary = data?.summary || { total_portal: 0, matched: 0, missing_in_sap: 0, mismatched: 0, extra_in_sap: 0 };
  const reconciledAt = data?.reconciled_at;

  const filtered = filter === "all" ? entries : entries.filter((e) => e.match_status === filter);

  const exportCsv = () => {
    const headers = ["Invoice Number", "Portal Status", "Portal Amount", "SAP Status", "SAP Amount", "SAP FI Document", "Match Status", "Discrepancy"];
    const rows = entries.map((e) => [
      e.invoice_number, e.portal_status || "", e.portal_amount ?? "", e.sap_status, e.sap_amount ?? "",
      e.sap_finance_document || "", MATCH_STYLES[e.match_status]?.label || e.match_status, e.discrepancy || "",
    ]);
    const csv = [headers, ...rows].map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `sap-reconciliation-${new Date().toISOString().split("T")[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const kpis = [
    { label: "Matched", value: summary.matched, icon: CheckCircle2, color: "emerald" },
    { label: "Missing in SAP", value: summary.missing_in_sap, icon: AlertTriangle, color: "amber" },
    { label: "Mismatched", value: summary.mismatched, icon: XCircle, color: "red" },
    { label: "Extra in SAP", value: summary.extra_in_sap, icon: FileSearch, color: "purple" },
  ];

  const colorMap = {
    emerald: "bg-emerald-50 text-emerald-600",
    amber: "bg-amber-50 text-amber-600",
    red: "bg-red-50 text-red-600",
    purple: "bg-purple-50 text-purple-600",
  };

  const filters = [
    { id: "all", label: "All", count: entries.length },
    { id: "matched", label: "Matched", count: summary.matched },
    { id: "missing_in_sap", label: "Missing in SAP", count: summary.missing_in_sap },
    { id: "mismatch", label: "Mismatched", count: summary.mismatched },
    { id: "extra_in_sap", label: "Extra in SAP", count: summary.extra_in_sap },
  ];

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">SAP Reconciliation Report</h1>
          <p className="text-sm text-slate-500 mt-1">
            Compares portal invoice statuses against actual SAP S/4HANA finance entries to surface sync gaps
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-blue-50 border border-blue-200">
            <Cloud className="w-4 h-4 text-blue-600" />
            <span className="text-xs font-medium text-blue-700">Sandbox Mode</span>
          </div>
          <button
            onClick={() => refetch()}
            disabled={isFetching}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${isFetching ? "animate-spin" : ""}`} /> Re-run
          </button>
          <button
            onClick={exportCsv}
            disabled={entries.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50"
          >
            <Download className="w-4 h-4" /> Export CSV
          </button>
        </div>
      </div>

      {reconciledAt && (
        <p className="text-xs text-slate-400">
          Last reconciled: {new Date(reconciledAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })} ·
          {" "}{summary.total_portal} eligible portal invoices compared against SAP S/4HANA
        </p>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((k) => (
          <div key={k.label} className="bg-white rounded-xl border border-slate-200 p-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-slate-500">{k.label}</p>
              <div className={`p-1.5 rounded-lg ${colorMap[k.color]}`}>
                <k.icon className="w-4 h-4" />
              </div>
            </div>
            <p className="text-2xl font-bold text-slate-900 mt-2 tabular-nums">{k.value}</p>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="flex gap-2 border-b border-slate-200 pb-px overflow-x-auto">
        {filters.map((f) => (
          <button
            key={f.id}
            onClick={() => setFilter(f.id)}
            className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
              filter === f.id ? "border-slate-900 text-slate-900" : "border-transparent text-slate-500 hover:text-slate-700"
            }`}
          >
            {f.label}
            <span className="text-xs px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-600 tabular-nums">{f.count}</span>
          </button>
        ))}
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        {isLoading ? (
          <div className="px-4 py-12 text-center text-slate-400 text-sm">Running reconciliation against SAP S/4HANA…</div>
        ) : filtered.length === 0 ? (
          <div className="px-4 py-12 text-center">
            <GitCompare className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            <p className="text-sm text-slate-400">
              {entries.length === 0 ? "No eligible invoices to reconcile yet." : "No entries in this category."}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 text-left border-b border-slate-200">
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">Invoice</th>
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">Portal Status</th>
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase text-right">Portal Amount</th>
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">SAP Status</th>
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase text-right">SAP Amount</th>
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">SAP FI Document</th>
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">Match</th>
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">Discrepancy</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((e, i) => {
                  const style = MATCH_STYLES[e.match_status] || {};
                  return (
                    <tr key={i} className={`border-t border-slate-100 ${e.match_status !== "matched" ? "bg-red-50/30" : ""}`}>
                      <td className="px-4 py-3">
                        {e.invoice_id ? (
                          <Link to={`/invoices/${e.invoice_id}`} className="font-medium text-slate-900 hover:underline">
                            {e.invoice_number}
                          </Link>
                        ) : (
                          <span className="font-mono text-xs text-slate-700">{e.invoice_number}</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs capitalize text-slate-600">{e.portal_status?.replace(/_/g, " ") || "—"}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-slate-700">{fmtAed(e.portal_amount)}</td>
                      <td className="px-4 py-3 text-xs capitalize text-slate-600">{e.sap_status?.replace(/_/g, " ") || "—"}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-slate-700">{fmtAed(e.sap_amount)}</td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600">{e.sap_finance_document || "—"}</td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-xs font-medium ${style.badge}`}>
                          {style.label}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500 max-w-xs">{e.discrepancy || "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <p className="text-xs text-slate-400">
        This report fetches live billing documents from SAP S/4HANA Cloud and compares them against portal invoices
        that are approved, sent to ASP, or FTA-cleared. Missing, mismatched, and orphan entries highlight sync gaps
        for resolution. In sandbox mode, SAP records are simulated.
      </p>
    </div>
  );
}