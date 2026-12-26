import React, { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Link } from "react-router-dom";
import { Send, Cloud, AlertTriangle, CheckCircle2, XCircle, Clock, Search } from "lucide-react";

const fmtDateTime = (d) =>
  d ? new Date(d).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit" }) : "—";

const TX_TYPES = {
  asp: { label: "ASP Transmission", icon: Send, badge: "bg-violet-50 text-violet-700 border-violet-200" },
  sap: { label: "SAP Finance Posting", icon: Cloud, badge: "bg-blue-50 text-blue-700 border-blue-200" },
  sap_failed: { label: "SAP Sync Failed", icon: AlertTriangle, badge: "bg-red-50 text-red-700 border-red-200" },
};

const STATUS_STYLE = {
  synced: { icon: CheckCircle2, color: "text-emerald-600" },
  failed: { icon: XCircle, color: "text-red-600" },
  not_synced: { icon: Clock, color: "text-slate-400" },
  accepted_by_asp: { icon: CheckCircle2, color: "text-emerald-600" },
  transmitted_over_peppol: { icon: CheckCircle2, color: "text-emerald-600" },
  fta_cleared: { icon: CheckCircle2, color: "text-emerald-600" },
  fta_rejected: { icon: XCircle, color: "text-red-600" },
  pending: { icon: Clock, color: "text-slate-400" },
};

export default function TransactionTrail() {
  const [typeFilter, setTypeFilter] = useState("all");
  const [search, setSearch] = useState("");

  const { data: transmissions = [], isLoading: loadingTx } = useQuery({
    queryKey: ["tx-trail-transmissions"],
    queryFn: async () => base44.entities.ASPTransmission.list("-submitted_at", 500),
  });
  const { data: invoices = [], isLoading: loadingInv } = useQuery({
    queryKey: ["tx-trail-invoices"],
    queryFn: async () => base44.entities.Invoice.list("-created_date", 500),
  });

  const invoiceMap = useMemo(() => {
    const m = {};
    invoices.forEach((i) => { m[i.id] = i; });
    return m;
  }, [invoices]);

  const transactions = useMemo(() => {
    const rows = [];

    // ASP transmissions
    transmissions.forEach((t) => {
      rows.push({
        id: "asp-" + t.id,
        timestamp: t.submitted_at || t.last_updated || t.created_date,
        type: "asp",
        invoice_id: t.invoice_id,
        invoice_number: t.invoice_number || invoiceMap[t.invoice_id]?.invoice_number,
        reference: t.asp_reference_id || t.peppol_message_id || "—",
        status: t.status,
        direction: t.direction,
        details: t.direction === "inbound" ? "Inbound invoice received via Peppol" : "Outbound submission to ASP",
      });
    });

    // SAP syncs (successful + failed)
    invoices.forEach((inv) => {
      if (inv.sap_sync_status === "synced" && inv.sap_synced_at) {
        rows.push({
          id: "sap-" + inv.id,
          timestamp: inv.sap_synced_at,
          type: "sap",
          invoice_id: inv.id,
          invoice_number: inv.invoice_number,
          reference: inv.sap_finance_document || "—",
          status: "synced",
          direction: "outbound",
          details: "Finance entry posted to SAP S/4HANA",
        });
      } else if (inv.sap_sync_status === "failed") {
        rows.push({
          id: "sapf-" + inv.id,
          timestamp: inv.updated_date || inv.created_date,
          type: "sap_failed",
          invoice_id: inv.id,
          invoice_number: inv.invoice_number,
          reference: "—",
          status: "failed",
          direction: "outbound",
          details: inv.sap_sync_error || "SAP sync failed",
        });
      }
    });

    return rows
      .filter((r) => r.timestamp)
      .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
  }, [transmissions, invoices, invoiceMap]);

  const filtered = useMemo(() => {
    return transactions.filter((r) => {
      if (typeFilter !== "all" && r.type !== typeFilter) return false;
      if (search) {
        const q = search.toLowerCase();
        if (!(r.invoice_number || "").toLowerCase().includes(q) &&
            !(r.reference || "").toLowerCase().includes(q) &&
            !(r.details || "").toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [transactions, typeFilter, search]);

  const counts = useMemo(() => ({
    asp: transactions.filter((r) => r.type === "asp").length,
    sap: transactions.filter((r) => r.type === "sap").length,
    sap_failed: transactions.filter((r) => r.type === "sap_failed").length,
  }), [transactions]);

  if (loadingTx || loadingInv) {
    return <div className="px-4 py-12 text-center text-slate-400 text-sm">Loading transaction trail…</div>;
  }

  if (transactions.length === 0) {
    return (
      <div className="px-4 py-12 text-center">
        <Send className="w-8 h-8 text-slate-300 mx-auto mb-2" />
        <p className="text-sm text-slate-400">No transmission or SAP sync transactions recorded yet.</p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Summary chips */}
      <div className="flex flex-wrap gap-3">
        {Object.entries(TX_TYPES).map(([key, t]) => {
          const Icon = t.icon;
          return (
            <button
              key={key}
              onClick={() => setTypeFilter(typeFilter === key ? "all" : key)}
              className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg border text-sm font-medium transition-colors ${
                typeFilter === key ? "bg-slate-900 text-white border-slate-900" : "bg-white text-slate-700 border-slate-200 hover:border-slate-300"
              }`}
            >
              <Icon className="w-4 h-4" />
              {t.label}
              <span className={`px-1.5 py-0.5 rounded text-xs tabular-nums ${typeFilter === key ? "bg-white/20" : "bg-slate-100 text-slate-600"}`}>
                {counts[key]}
              </span>
            </button>
          );
        })}
      </div>

      {/* Search */}
      <div className="relative max-w-md">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search invoice, reference, or details…"
          className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
        />
      </div>

      {/* Transaction table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto max-h-[560px] overflow-y-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0">
              <tr className="bg-slate-50 text-left border-b border-slate-200">
                <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">
                  <span className="inline-flex items-center gap-1"><Clock className="w-3 h-3" /> Timestamp</span>
                </th>
                <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">Type</th>
                <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">Invoice</th>
                <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">Reference</th>
                <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">Status</th>
                <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">Details</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => {
                const tType = TX_TYPES[r.type];
                const Icon = tType.icon;
                const st = STATUS_STYLE[r.status] || STATUS_STYLE.not_synced;
                const StatusIcon = st.icon;
                return (
                  <tr key={r.id} className="border-t border-slate-100 hover:bg-slate-50/50">
                    <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap tabular-nums">{fmtDateTime(r.timestamp)}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-xs font-medium ${tType.badge}`}>
                        <Icon className="w-3 h-3" /> {tType.label}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {r.invoice_id ? (
                        <Link to={`/invoices/${r.invoice_id}`} className="font-medium text-slate-900 hover:underline">
                          {r.invoice_number || r.invoice_id.slice(-8)}
                        </Link>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs font-mono text-slate-600">{r.reference}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center gap-1 text-xs font-medium capitalize ${st.color}`}>
                        <StatusIcon className="w-3.5 h-3.5" /> {r.status?.replace(/_/g, " ")}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500 max-w-xs truncate" title={r.details}>
                      {r.details}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <p className="text-xs text-slate-400">
        Showing {filtered.length} of {transactions.length} transactions. This trail records every outbound/inbound ASP transmission
        and SAP S/4HANA finance posting, including failures for retry tracking.
      </p>
    </div>
  );
}