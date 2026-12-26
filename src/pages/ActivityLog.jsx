import React, { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Link } from "react-router-dom";
import { History, Download, Search, User, Clock, ArrowRight, Users, Send, FileText, FileSpreadsheet } from "lucide-react";
import UserTrail from "@/components/audit/UserTrail";
import TransactionTrail from "@/components/audit/TransactionTrail";
import { exportAuditLogToExcel } from "@/lib/auditExport";

const EVENT_STYLES = {
  created: { badge: "bg-slate-100 text-slate-600 border-slate-200", dot: "bg-slate-400" },
  edited: { badge: "bg-slate-100 text-slate-600 border-slate-200", dot: "bg-slate-400" },
  validated: { badge: "bg-blue-50 text-blue-700 border-blue-200", dot: "bg-blue-500" },
  validation_failed: { badge: "bg-amber-50 text-amber-700 border-amber-200", dot: "bg-amber-500" },
  submitted_for_approval: { badge: "bg-indigo-50 text-indigo-700 border-indigo-200", dot: "bg-indigo-500" },
  approved: { badge: "bg-emerald-50 text-emerald-700 border-emerald-200", dot: "bg-emerald-500" },
  rejected: { badge: "bg-red-50 text-red-700 border-red-200", dot: "bg-red-500" },
  sent_to_asp: { badge: "bg-violet-50 text-violet-700 border-violet-200", dot: "bg-violet-500" },
  asp_accepted: { badge: "bg-violet-50 text-violet-700 border-violet-200", dot: "bg-violet-500" },
  fta_cleared: { badge: "bg-emerald-50 text-emerald-700 border-emerald-200", dot: "bg-emerald-500" },
  fta_rejected: { badge: "bg-red-50 text-red-700 border-red-200", dot: "bg-red-500" },
  resubmitted: { badge: "bg-indigo-50 text-indigo-700 border-indigo-200", dot: "bg-indigo-500" },
  archived: { badge: "bg-slate-100 text-slate-600 border-slate-200", dot: "bg-slate-400" },
  inbound_received: { badge: "bg-cyan-50 text-cyan-700 border-cyan-200", dot: "bg-cyan-500" },
};

const EVENT_LABELS = {
  created: "Created", edited: "Edited", validated: "Validated", validation_failed: "Validation Failed",
  submitted_for_approval: "Submitted for Approval", approved: "Approved", rejected: "Rejected",
  sent_to_asp: "Sent to ASP", asp_accepted: "ASP Accepted", fta_cleared: "FTA Cleared",
  fta_rejected: "FTA Rejected", resubmitted: "Resubmitted", archived: "Archived", inbound_received: "Inbound Received",
};

const fmtDateTime = (d) =>
  d ? new Date(d).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit" }) : "—";

const TABS = [
  { id: "lifecycle", label: "Invoice Lifecycle", icon: FileText },
  { id: "users", label: "User Activity", icon: Users },
  { id: "transactions", label: "Transaction Trail", icon: Send },
];

function LifecycleTab({ exportCsv }) {
  const [actorSearch, setActorSearch] = useState("");
  const [eventFilter, setEventFilter] = useState("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const { data: events = [], isLoading } = useQuery({
    queryKey: ["activity-log-events"],
    queryFn: async () => base44.entities.LifecycleEvent.list("-created_date", 500),
  });
  const { data: invoices = [] } = useQuery({
    queryKey: ["activity-log-invoices"],
    queryFn: async () => base44.entities.Invoice.list("-created_date", 500),
  });

  const invoiceMap = useMemo(() => {
    const m = {};
    invoices.forEach((i) => { m[i.id] = i.invoice_number; });
    return m;
  }, [invoices]);

  const filtered = useMemo(() => {
    return events.filter((e) => {
      if (eventFilter !== "all" && e.event_type !== eventFilter) return false;
      if (actorSearch && !(e.actor || "").toLowerCase().includes(actorSearch.toLowerCase())) return false;
      if (fromDate && new Date(e.created_date) < new Date(fromDate)) return false;
      if (toDate && new Date(e.created_date) > new Date(toDate + "T23:59:59")) return false;
      return true;
    });
  }, [events, eventFilter, actorSearch, fromDate, toDate]);

  const actorCounts = useMemo(() => {
    const m = {};
    events.forEach((e) => { if (e.actor) m[e.actor] = (m[e.actor] || 0) + 1; });
    return Object.entries(m).sort((a, b) => b[1] - a[1]);
  }, [events]);

  const handleExport = () => {
    const headers = ["Timestamp", "Invoice", "Event", "From State", "To State", "Actor", "Notes"];
    const rows = filtered.map((e) => [
      fmtDateTime(e.created_date), invoiceMap[e.invoice_id] || e.invoice_id || "", EVENT_LABELS[e.event_type] || e.event_type,
      e.from_state || "", e.to_state || "", e.actor || "", (e.notes || "").replace(/"/g, '""'),
    ]);
    const csv = [headers, ...rows].map((r) => r.map((c) => `"${String(c)}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `invoice-lifecycle-${new Date().toISOString().split("T")[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <button
          onClick={handleExport}
          disabled={filtered.length === 0}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50"
        >
          <Download className="w-4 h-4" /> Export CSV
        </button>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            value={actorSearch}
            onChange={(e) => setActorSearch(e.target.value)}
            placeholder="Search actor…"
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
          />
        </div>
        <select
          value={eventFilter}
          onChange={(e) => setEventFilter(e.target.value)}
          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900 bg-white"
        >
          <option value="all">All event types</option>
          {Object.keys(EVENT_LABELS).map((t) => (
            <option key={t} value={t}>{EVENT_LABELS[t]}</option>
          ))}
        </select>
        <div>
          <label className="block text-xs text-slate-500 mb-1">From date</label>
          <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900" />
        </div>
        <div>
          <label className="block text-xs text-slate-500 mb-1">To date</label>
          <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900" />
        </div>
      </div>

      {actorCounts.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {actorCounts.slice(0, 6).map(([actor, count]) => (
            <button
              key={actor}
              onClick={() => setActorSearch(actor)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-slate-200 rounded-full hover:border-slate-400"
            >
              <User className="w-3 h-3 text-slate-400" />
              <span className="text-slate-700">{actor}</span>
              <span className="text-slate-400 tabular-nums">{count}</span>
            </button>
          ))}
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        {isLoading ? (
          <div className="px-4 py-12 text-center text-slate-400 text-sm">Loading activity log…</div>
        ) : filtered.length === 0 ? (
          <div className="px-4 py-12 text-center">
            <History className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            <p className="text-sm text-slate-400">
              {events.length === 0 ? "No lifecycle events recorded yet." : "No events match the current filters."}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto max-h-[600px] overflow-y-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0">
                <tr className="bg-slate-50 text-left border-b border-slate-200">
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase whitespace-nowrap">
                    <span className="inline-flex items-center gap-1"><Clock className="w-3 h-3" /> Timestamp</span>
                  </th>
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">Invoice</th>
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">Event</th>
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">State Change</th>
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">
                    <span className="inline-flex items-center gap-1"><User className="w-3 h-3" /> Actor</span>
                  </th>
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">Notes</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((e, i) => {
                  const style = EVENT_STYLES[e.event_type] || EVENT_STYLES.created;
                  const invNum = invoiceMap[e.invoice_id];
                  return (
                    <tr key={i} className="border-t border-slate-100 hover:bg-slate-50/50">
                      <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap tabular-nums">{fmtDateTime(e.created_date)}</td>
                      <td className="px-4 py-3">
                        {invNum ? (
                          <Link to={`/invoices/${e.invoice_id}`} className="font-medium text-slate-900 hover:underline">{invNum}</Link>
                        ) : (
                          <span className="text-xs text-slate-400 font-mono">{e.invoice_id?.slice(-8) || "—"}</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-xs font-medium ${style.badge}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${style.dot}`} />
                          {EVENT_LABELS[e.event_type] || e.event_type}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                        {e.from_state ? (
                          <span className="inline-flex items-center gap-1.5">
                            <span className="capitalize">{e.from_state.replace(/_/g, " ")}</span>
                            <ArrowRight className="w-3 h-3 text-slate-400" />
                            <span className="font-medium capitalize">{e.to_state?.replace(/_/g, " ")}</span>
                          </span>
                        ) : (
                          <span className="font-medium capitalize">{e.to_state?.replace(/_/g, " ")}</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs font-medium text-slate-700">{e.actor || "—"}</td>
                      <td className="px-4 py-3 text-xs text-slate-500 max-w-xs truncate" title={e.notes || ""}>{e.notes || "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <p className="text-xs text-slate-400">
        Showing {filtered.length} of {events.length} events. This log is immutable and records every status transition
        across the invoice lifecycle, including the actor (user or system) and exact timestamp.
      </p>
    </div>
  );
}

export default function ActivityLog() {
  const [tab, setTab] = useState("lifecycle");
  const [exporting, setExporting] = useState(false);

  const handleExportExcel = async () => {
    setExporting(true);
    try {
      await exportAuditLogToExcel();
    } catch (e) {
      console.error(e);
      alert("Export failed: " + e.message);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Audit Log</h1>
          <p className="text-sm text-slate-500 mt-1">
            Complete audit trail — user activity, transaction history, and the full invoice lifecycle with who-did-what-when attribution
          </p>
        </div>
        <button
          onClick={handleExportExcel}
          disabled={exporting}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-60"
        >
          {exporting ? (
            <>
              <div className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" /> Preparing…
            </>
          ) : (
            <>
              <FileSpreadsheet className="w-4 h-4" /> Export to Excel
            </>
          )}
        </button>
      </div>

      {/* Tabs */}
      <div className="border-b border-slate-200 flex gap-1 overflow-x-auto">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
              tab === t.id ? "border-slate-900 text-slate-900" : "border-transparent text-slate-500 hover:text-slate-700"
            }`}
          >
            <t.icon className="w-4 h-4" /> {t.label}
          </button>
        ))}
      </div>

      {tab === "lifecycle" && <LifecycleTab />}
      {tab === "users" && <UserTrail />}
      {tab === "transactions" && <TransactionTrail />}
    </div>
  );
}