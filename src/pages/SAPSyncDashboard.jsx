import React, { useState, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useToast } from "@/components/ui/use-toast";
import { Link } from "react-router-dom";
import {
  CheckCircle2, Clock, AlertTriangle, Cloud, RefreshCw, Loader2, ArrowRight, FileWarning,
  ChevronDown, ChevronUp, AlertCircle,
} from "lucide-react";

const ELIGIBLE_STATUSES = ["approved", "cleared_by_fta"];

const fmtAed = (n) =>
  (n ?? 0).toLocaleString("en-AE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const STATUS_BADGE = {
  synced: "bg-emerald-50 text-emerald-700 border-emerald-200",
  not_synced: "bg-amber-50 text-amber-700 border-amber-200",
  failed: "bg-red-50 text-red-700 border-red-200",
};

const SYNC_LABEL = {
  synced: "Synced",
  not_synced: "Pending",
  failed: "Failed",
};

export default function SAPSyncDashboard() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState("all");
  const [retrying, setRetrying] = useState(null);
  const [expandedError, setExpandedError] = useState(null);

  const { data: invoices = [], isLoading, dataUpdatedAt } = useQuery({
    queryKey: ["sap-sync-invoices"],
    queryFn: async () => base44.entities.Invoice.list("-updated_date", 500),
    refetchInterval: 10000,
  });

  const cats = useMemo(() => {
    const eligible = invoices.filter((i) => ELIGIBLE_STATUSES.includes(i.status));
    const synced = eligible.filter((i) => i.sap_sync_status === "synced");
    const failed = eligible.filter((i) => i.sap_sync_status === "failed");
    const pending = eligible.filter(
      (i) => i.sap_sync_status !== "synced" && i.sap_sync_status !== "failed"
    );
    return { eligible, synced, pending, failed };
  }, [invoices]);

  const handleSync = async (invoiceId, invoiceNumber) => {
    setRetrying(invoiceId);
    try {
      const res = await base44.functions.invoke("sapAdapter", {
        action: "sync_invoice",
        invoice_id: invoiceId,
      });
      if (res.data?.success) {
        toast({
          title: "Synced to SAP",
          description: `${invoiceNumber} → ${res.data.sap_finance_document}`,
        });
      } else {
        toast({
          title: "Sync failed",
          description: res.data?.message || res.data?.error || "Unknown error",
          variant: "destructive",
        });
      }
      queryClient.invalidateQueries(["sap-sync-invoices"]);
      queryClient.invalidateQueries(["invoices"]);
    } catch (e) {
      toast({ title: "Error", description: e.message, variant: "destructive" });
    } finally {
      setRetrying(null);
    }
  };

  const list =
    tab === "all" ? cats.eligible
    : tab === "synced" ? cats.synced
    : tab === "pending" ? cats.pending
    : cats.failed;

  const kpis = [
    { label: "Synced to SAP", value: cats.synced.length, icon: CheckCircle2, color: "emerald" },
    { label: "Pending Sync", value: cats.pending.length, icon: Clock, color: "amber" },
    { label: "Transmission Errors", value: cats.failed.length, icon: AlertTriangle, color: "red" },
    { label: "Total Eligible", value: cats.eligible.length, icon: Cloud, color: "slate" },
  ];

  const colorMap = {
    emerald: "bg-emerald-50 text-emerald-600",
    amber: "bg-amber-50 text-amber-600",
    red: "bg-red-50 text-red-600",
    slate: "bg-slate-100 text-slate-600",
  };

  const tabs = [
    { id: "all", label: "All Eligible", count: cats.eligible.length },
    { id: "synced", label: "Synced", count: cats.synced.length },
    { id: "pending", label: "Pending", count: cats.pending.length },
    { id: "failed", label: "Errors", count: cats.failed.length },
  ];

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">SAP S/4HANA Sync Status</h1>
          <p className="text-sm text-slate-500 mt-1">
            Real-time status of finance entries pushed from the portal to SAP S/4HANA Cloud
          </p>
        </div>
        <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-blue-50 border border-blue-200">
          <Cloud className="w-4 h-4 text-blue-600" />
          <span className="text-xs font-medium text-blue-700">Sandbox Mode</span>
        </div>
        <div className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200">
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
          </span>
          <span className="text-xs font-medium text-emerald-700">
            Live {dataUpdatedAt ? `· ${new Date(dataUpdatedAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}` : ""}
          </span>
        </div>
      </div>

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

      {/* Sync health bar */}
      {cats.eligible.length > 0 && (
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs font-semibold text-slate-600 uppercase tracking-wide">Sync Health</p>
            <p className="text-xs text-slate-500">
              {Math.round((cats.synced.length / cats.eligible.length) * 100)}% synced
            </p>
          </div>
          <div className="flex h-2.5 rounded-full overflow-hidden bg-slate-100">
            <div className="bg-emerald-500" style={{ width: `${(cats.synced.length / cats.eligible.length) * 100}%` }} />
            <div className="bg-amber-400" style={{ width: `${(cats.pending.length / cats.eligible.length) * 100}%` }} />
            <div className="bg-red-500" style={{ width: `${(cats.failed.length / cats.eligible.length) * 100}%` }} />
          </div>
          <div className="flex gap-4 mt-2 text-[11px] text-slate-500">
            <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-emerald-500" /> Synced</span>
            <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-amber-400" /> Pending</span>
            <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-red-500" /> Errors</span>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-2 border-b border-slate-200 pb-px">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${
              tab === t.id ? "border-slate-900 text-slate-900" : "border-transparent text-slate-500 hover:text-slate-700"
            }`}
          >
            {t.label}
            <span className="text-xs px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-600 tabular-nums">{t.count}</span>
          </button>
        ))}
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        {isLoading ? (
          <div className="px-4 py-12 text-center text-slate-400 text-sm">Loading sync status…</div>
        ) : list.length === 0 ? (
          <div className="px-4 py-12 text-center">
            <FileWarning className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            <p className="text-sm text-slate-400">
              {tab === "failed" ? "No transmission errors — all syncs healthy." : "No invoices in this category."}
            </p>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 text-left border-b border-slate-200">
                <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">Invoice</th>
                <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">Portal Status</th>
                <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">SAP Sync</th>
                <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">SAP FI Document</th>
                <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">Amount (AED)</th>
                <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">Synced At</th>
                <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {list.map((inv) => {
                const syncStatus = inv.sap_sync_status === "synced" ? "synced" : inv.sap_sync_status === "failed" ? "failed" : "not_synced";
                const isFailed = syncStatus === "failed";
                const isOpen = expandedError === inv.id;
                return (
                  <React.Fragment key={inv.id}>
                    <tr className={`border-t border-slate-100 hover:bg-slate-50 ${isFailed ? "cursor-pointer" : ""}`} onClick={isFailed ? () => setExpandedError(isOpen ? null : inv.id) : undefined}>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5">
                          {isFailed && (isOpen ? <ChevronUp className="w-3.5 h-3.5 text-slate-400" /> : <ChevronDown className="w-3.5 h-3.5 text-slate-400" />)}
                          <Link to={`/invoices/${inv.id}`} className="font-medium text-slate-900 hover:underline" onClick={(e) => e.stopPropagation()}>
                            {inv.invoice_number}
                          </Link>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs capitalize text-slate-600">{inv.status?.replace(/_/g, " ")}</td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-xs font-medium ${STATUS_BADGE[syncStatus]}`}>
                          {SYNC_LABEL[syncStatus]}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600">{inv.sap_finance_document || "—"}</td>
                      <td className="px-4 py-3 tabular-nums text-slate-700">{fmtAed(inv.tax_inclusive_amount)}</td>
                      <td className="px-4 py-3 text-xs text-slate-500">
                        {inv.sap_synced_at ? new Date(inv.sap_synced_at).toLocaleString("en-GB", { dateStyle: "short", timeStyle: "short" }) : "—"}
                      </td>
                      <td className="px-4 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                        {syncStatus !== "synced" && (
                          <button
                            onClick={() => handleSync(inv.id, inv.invoice_number)}
                            disabled={retrying === inv.id}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50"
                          >
                            {retrying === inv.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                            {syncStatus === "failed" ? "Retry" : "Sync Now"}
                          </button>
                        )}
                        {syncStatus === "synced" && (
                          <Link to={`/invoices/${inv.id}`} className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-900">
                            View <ArrowRight className="w-3 h-3" />
                          </Link>
                        )}
                      </td>
                    </tr>
                    {isFailed && isOpen && (
                      <tr className="bg-red-50/50">
                        <td colSpan={7} className="px-4 py-4">
                          <div className="flex items-start gap-3">
                            <AlertCircle className="w-4 h-4 text-red-500 mt-0.5 flex-shrink-0" />
                            <div className="flex-1 min-w-0">
                              <p className="text-xs font-semibold text-red-700 uppercase tracking-wide mb-1">SAP Sync Error</p>
                              <p className="text-sm text-slate-800 font-mono break-words">
                                {inv.sap_sync_error || "No error details recorded. Retry the sync or check the audit trail."}
                              </p>
                              <p className="text-[11px] text-slate-400 mt-2">
                                This error was captured automatically when the SAP finance entry posting failed. A critical alert has been raised in your notifications.
                              </p>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      <p className="text-xs text-slate-400">
        Approved and FTA-cleared invoices are automatically pushed to SAP via the SAP Finance Entry Sync workflow.
        Use “Retry” to re-attempt failed transmissions or “Sync Now” to push pending ones manually.
      </p>
    </div>
  );
}