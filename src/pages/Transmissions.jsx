import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Link } from "react-router-dom";
import { formatDateTime } from "@/lib/format";
import { Send, RefreshCw, Inbox, ArrowUpDown, AlertCircle, CheckCircle2, Clock } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";

const TX_STATUS_CONFIG = {
  pending: { label: "Pending", color: "bg-slate-100 text-slate-700" },
  accepted_by_asp: { label: "Accepted by ASP", color: "bg-indigo-50 text-indigo-700" },
  transmitted_over_peppol: { label: "Transmitted", color: "bg-blue-50 text-blue-700" },
  fta_acknowledged: { label: "FTA Acknowledged", color: "bg-cyan-50 text-cyan-700" },
  fta_cleared: { label: "FTA Cleared", color: "bg-emerald-50 text-emerald-700" },
  fta_rejected: { label: "FTA Rejected", color: "bg-red-50 text-red-700" },
  failed: { label: "Failed", color: "bg-red-50 text-red-700" },
};

export default function Transmissions() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [direction, setDirection] = useState("outbound");

  const { data: transmissions = [], isLoading } = useQuery({
    queryKey: ["all-transmissions", direction],
    queryFn: async () => base44.entities.ASPTransmission.filter({ direction }, "-submitted_at", 100),
  });

  const handlePollAll = async () => {
    let updated = 0;
    for (const tx of transmissions.filter((t) => ["pending", "accepted_by_asp", "transmitted_over_peppol", "fta_acknowledged"].includes(t.status))) {
      try {
        const res = await base44.functions.invoke("aspAdapter", { action: "poll_status", transmission_id: tx.id });
        const data = res.data || res;
        if (data.status !== tx.status) updated++;
      } catch (e) { /* skip */ }
    }
    queryClient.invalidateQueries(["all-transmissions", direction]);
    queryClient.invalidateQueries(["dashboard-transmissions"]);
    toast({ title: "Status polled", description: `${updated} transmission(s) updated.` });
  };

  const handleSimulateInbound = async () => {
    try {
      const res = await base44.functions.invoke("aspAdapter", { action: "inbound_receive" });
      const data = res.data || res;
      queryClient.invalidateQueries(["all-transmissions", direction]);
      toast({ title: "Inbound received", description: `Simulated supplier invoice ${data.invoice_id?.slice(0, 8)}` });
    } catch (e) {
      toast({ title: "Error", description: e.message, variant: "destructive" });
    }
  };

  const handleRetry = async (tx) => {
    try {
      const res = await base44.functions.invoke("aspAdapter", {
        action: "submit",
        invoice_id: tx.invoice_id,
        invoice_number: tx.invoice_number,
        idempotency_key: `retry-${tx.id}-${Date.now()}`,
      });
      const data = res.data || res;
      queryClient.invalidateQueries(["all-transmissions", direction]);
      queryClient.invalidateQueries(["dashboard-transmissions"]);
      toast({ title: data.success ? "Retransmitted" : "Retry failed", description: data.message, variant: data.success ? "default" : "destructive" });
    } catch (e) {
      toast({ title: "Error", description: e.message, variant: "destructive" });
    }
  };

  const stats = {
    total: transmissions.length,
    cleared: transmissions.filter((t) => t.status === "fta_cleared").length,
    pending: transmissions.filter((t) => ["pending", "accepted_by_asp", "transmitted_over_peppol", "fta_acknowledged"].includes(t.status)).length,
    failed: transmissions.filter((t) => t.status === "failed").length,
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">ASP Transmission Tracking</h1>
          <p className="text-sm text-slate-500 mt-1">Monitor outbound and inbound invoice transmissions via the ASP connector (sandbox)</p>
        </div>
        <div className="flex items-center gap-2">
          {direction === "inbound" && (
            <button onClick={handleSimulateInbound} className="inline-flex items-center gap-2 px-3 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50">
              <Inbox className="w-4 h-4" /> Simulate Inbound
            </button>
          )}
          <button onClick={handlePollAll} className="inline-flex items-center gap-2 px-3 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800">
            <RefreshCw className="w-4 h-4" /> Poll All Status
          </button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center gap-2 text-slate-500"><ArrowUpDown className="w-4 h-4" /><span className="text-xs font-medium uppercase">Total</span></div>
          <p className="text-2xl font-bold text-slate-900 mt-1">{stats.total}</p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center gap-2 text-emerald-500"><CheckCircle2 className="w-4 h-4" /><span className="text-xs font-medium uppercase">FTA Cleared</span></div>
          <p className="text-2xl font-bold text-emerald-600 mt-1">{stats.cleared}</p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center gap-2 text-amber-500"><Clock className="w-4 h-4" /><span className="text-xs font-medium uppercase">In Transit</span></div>
          <p className="text-2xl font-bold text-amber-600 mt-1">{stats.pending}</p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center gap-2 text-red-500"><AlertCircle className="w-4 h-4" /><span className="text-xs font-medium uppercase">Failed</span></div>
          <p className="text-2xl font-bold text-red-600 mt-1">{stats.failed}</p>
        </div>
      </div>

      {/* Direction tabs */}
      <div className="flex gap-2">
        {[
          { v: "outbound", l: "Outbound", icon: Send },
          { v: "inbound", l: "Inbound", icon: Inbox },
        ].map((d) => (
          <button key={d.v} onClick={() => setDirection(d.v)}
            className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg transition-colors ${direction === d.v ? "bg-slate-900 text-white" : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"}`}>
            <d.icon className="w-4 h-4" /> {d.l}
          </button>
        ))}
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        {isLoading ? (
          <div className="flex items-center justify-center h-64"><div className="w-8 h-8 border-4 border-slate-200 border-t-slate-800 rounded-full animate-spin" /></div>
        ) : transmissions.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <Send className="w-12 h-12 text-slate-300 mb-3" />
            <p className="text-sm font-medium text-slate-600">No {direction} transmissions yet</p>
            <p className="text-xs text-slate-400 mt-1">{direction === "outbound" ? "Approve invoices and transmit them to the ASP" : "Inbound supplier invoices will appear here"}</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 text-left border-b border-slate-200">
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">Invoice</th>
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">ASP Reference</th>
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">Peppol Msg ID</th>
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">Status</th>
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">Submitted</th>
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {transmissions.map((tx) => {
                  const sc = TX_STATUS_CONFIG[tx.status] || { label: tx.status, color: "bg-slate-100 text-slate-700" };
                  return (
                    <tr key={tx.id} className="border-t border-slate-100 hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <Link to={`/invoices/${tx.invoice_id}`} className="font-medium text-slate-900 hover:text-indigo-600">{tx.invoice_number || tx.invoice_id?.slice(0, 8)}</Link>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600">{tx.asp_reference_id || "—"}</td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600">{tx.peppol_message_id || "—"}</td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex px-2 py-0.5 text-xs font-medium rounded-full ${sc.color}`}>{sc.label}</span>
                        {tx.retry_count > 0 && <span className="ml-1.5 text-[10px] text-slate-400">↻{tx.retry_count}</span>}
                      </td>
                      <td className="px-4 py-3 text-slate-500 text-xs">{formatDateTime(tx.submitted_at)}</td>
                      <td className="px-4 py-3 text-right">
                        {tx.status === "failed" && (
                          <button onClick={() => handleRetry(tx)} className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-indigo-700 bg-indigo-50 rounded-md hover:bg-indigo-100">
                            <RefreshCw className="w-3 h-3" /> Retry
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
      </div>
    </div>
  );
}