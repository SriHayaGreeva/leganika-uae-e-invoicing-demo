import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { formatCurrency, formatDate } from "@/lib/format";
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, PieChart, Pie, Cell, Legend,
} from "recharts";
import { FileBarChart, TrendingUp, Percent, Download, Calendar } from "lucide-react";

const REPORT_TABS = [
  { id: "vat_summary", label: "VAT Summary", icon: Percent },
  { id: "transmission", label: "Transmission Report", icon: TrendingUp },
  { id: "aging", label: "Aging Analysis", icon: Calendar },
  { id: "audit", label: "Audit Trail Export", icon: FileBarChart },
];

const COLORS = ["#6366f1", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6"];

export default function Reports() {
  const [tab, setTab] = useState("vat_summary");

  const { data: invoices = [] } = useQuery({
    queryKey: ["report-invoices"],
    queryFn: async () => base44.entities.Invoice.list("-issue_date", 500),
  });

  const { data: events = [] } = useQuery({
    queryKey: ["report-events"],
    queryFn: async () => base44.entities.LifecycleEvent.list("-created_date", 200),
  });

  const { data: transmissions = [] } = useQuery({
    queryKey: ["report-transmissions"],
    queryFn: async () => base44.entities.ASPTransmission.list("-submitted_at", 200),
  });

  // VAT summary
  const vatSummary = [
    { treatment: "Standard (5%)", count: invoices.filter((i) => i.vat_treatment === "standard").length, amount: invoices.filter((i) => i.vat_treatment === "standard").reduce((s, i) => s + (i.tax_amount || 0), 0) },
    { treatment: "Zero Rated", count: invoices.filter((i) => i.vat_treatment === "zero_rated").length, amount: 0 },
    { treatment: "Exempt", count: invoices.filter((i) => i.vat_treatment === "exempt").length, amount: 0 },
    { treatment: "Reverse Charge", count: invoices.filter((i) => i.vat_treatment === "reverse_charge").length, amount: 0 },
    { treatment: "Out of Scope", count: invoices.filter((i) => i.vat_treatment === "out_of_scope").length, amount: 0 },
  ];

  // Transmission report
  const txStatusBreakdown = [
    { name: "Cleared", value: transmissions.filter((t) => t.status === "fta_cleared").length, color: "#10b981" },
    { name: "In Transit", value: transmissions.filter((t) => ["pending", "accepted_by_asp", "transmitted_over_peppol", "fta_acknowledged"].includes(t.status)).length, color: "#f59e0b" },
    { name: "Failed", value: transmissions.filter((t) => t.status === "failed").length, color: "#ef4444" },
    { name: "Rejected", value: transmissions.filter((t) => t.status === "fta_rejected").length, color: "#8b5cf6" },
  ].filter((t) => t.value > 0);

  // Aging
  const agingBuckets = [
    { range: "0-7 days", count: 0, value: 0 },
    { range: "8-30 days", count: 0, value: 0 },
    { range: "31-60 days", count: 0, value: 0 },
    { range: "60+ days", count: 0, value: 0 },
  ];
  const now = new Date();
  invoices.filter((i) => ["draft", "pending_approval", "validation_failed"].includes(i.status)).forEach((inv) => {
    if (!inv.issue_date) return;
    const days = Math.floor((now - new Date(inv.issue_date)) / 86400000);
    const idx = days <= 7 ? 0 : days <= 30 ? 1 : days <= 60 ? 2 : 3;
    agingBuckets[idx].count++;
    agingBuckets[idx].value += inv.payable_amount || 0;
  });

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Reports</h1>
        <p className="text-sm text-slate-500 mt-1">Compliance, VAT, and reconciliation reporting for finance and audit teams</p>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 overflow-x-auto border-b border-slate-200 pb-px">
        {REPORT_TABS.map((t) => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 whitespace-nowrap transition-colors ${tab === t.id ? "border-slate-900 text-slate-900" : "border-transparent text-slate-500 hover:text-slate-700"}`}>
            <t.icon className="w-4 h-4" /> {t.label}
          </button>
        ))}
      </div>

      {tab === "vat_summary" && (
        <div className="space-y-5">
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">VAT Summary by Treatment</h3>
              <button className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200">
                <Download className="w-3.5 h-3.5" /> Export CSV
              </button>
            </div>
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 text-left border-b border-slate-200">
                  <th className="px-5 py-2.5 text-xs font-semibold text-slate-500 uppercase">Treatment</th>
                  <th className="px-5 py-2.5 text-xs font-semibold text-slate-500 uppercase text-right">Invoice Count</th>
                  <th className="px-5 py-2.5 text-xs font-semibold text-slate-500 uppercase text-right">VAT Amount</th>
                </tr>
              </thead>
              <tbody>
                {vatSummary.map((v, i) => (
                  <tr key={i} className="border-t border-slate-100">
                    <td className="px-5 py-3 font-medium text-slate-800">{v.treatment}</td>
                    <td className="px-5 py-3 text-right tabular-nums">{v.count}</td>
                    <td className="px-5 py-3 text-right tabular-nums">{formatCurrency(v.amount)}</td>
                  </tr>
                ))}
                <tr className="border-t-2 border-slate-200 bg-slate-50 font-semibold">
                  <td className="px-5 py-3 text-slate-900">Total</td>
                  <td className="px-5 py-3 text-right tabular-nums">{vatSummary.reduce((s, v) => s + v.count, 0)}</td>
                  <td className="px-5 py-3 text-right tabular-nums">{formatCurrency(vatSummary.reduce((s, v) => s + v.amount, 0))}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "transmission" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <h3 className="text-sm font-semibold text-slate-900 mb-4">Transmission Status Breakdown</h3>
            {txStatusBreakdown.length > 0 ? (
              <ResponsiveContainer width="100%" height={280}>
                <PieChart>
                  <Pie data={txStatusBreakdown} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={90} label>
                    {txStatusBreakdown.map((e, i) => <Cell key={i} fill={e.color} />)}
                  </Pie>
                  <Tooltip />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            ) : <div className="h-[280px] flex items-center justify-center text-sm text-slate-400">No transmission data</div>}
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <h3 className="text-sm font-semibold text-slate-900 mb-4">Success Rate</h3>
            <div className="space-y-3">
              {[
                { label: "Submitted to ASP", value: transmissions.length, pct: transmissions.length ? 100 : 0 },
                { label: "Accepted by ASP", value: transmissions.filter((t) => t.status !== "failed").length, pct: transmissions.length ? Math.round((transmissions.filter((t) => t.status !== "failed").length / transmissions.length) * 100) : 0 },
                { label: "FTA Cleared", value: transmissions.filter((t) => t.status === "fta_cleared").length, pct: transmissions.length ? Math.round((transmissions.filter((t) => t.status === "fta_cleared").length / transmissions.length) * 100) : 0 },
              ].map((s, i) => (
                <div key={i}>
                  <div className="flex justify-between text-sm mb-1">
                    <span className="text-slate-600">{s.label}</span>
                    <span className="font-medium text-slate-900">{s.value} ({s.pct}%)</span>
                  </div>
                  <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div className="h-full bg-indigo-500 rounded-full transition-all" style={{ width: `${s.pct}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === "aging" && (
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-4">Pending Invoice Aging</h3>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={agingBuckets}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
              <XAxis dataKey="range" tick={{ fontSize: 12, fill: "#64748b" }} />
              <YAxis tick={{ fontSize: 12, fill: "#64748b" }} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={{ borderRadius: 8, border: "1px solid #e2e8f0", fontSize: 13 }} />
              <Bar dataKey="count" fill="#6366f1" radius={[4, 4, 0, 0]} barSize={60} />
            </BarChart>
          </ResponsiveContainer>
          <table className="w-full text-sm mt-4">
            <thead>
              <tr className="text-left border-b border-slate-200">
                <th className="py-2 text-xs font-semibold text-slate-500 uppercase">Aging Bucket</th>
                <th className="py-2 text-xs font-semibold text-slate-500 uppercase text-right">Count</th>
                <th className="py-2 text-xs font-semibold text-slate-500 uppercase text-right">Total Value</th>
              </tr>
            </thead>
            <tbody>
              {agingBuckets.map((b, i) => (
                <tr key={i} className="border-t border-slate-100">
                  <td className="py-2.5 font-medium text-slate-800">{b.range}</td>
                  <td className="py-2.5 text-right tabular-nums">{b.count}</td>
                  <td className="py-2.5 text-right tabular-nums">{formatCurrency(b.value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "audit" && (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">Audit Trail (Immutable Log)</h3>
            <button className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200">
              <Download className="w-3.5 h-3.5" /> Export Full Log
            </button>
          </div>
          <div className="overflow-x-auto max-h-[500px] overflow-y-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0">
                <tr className="bg-slate-50 text-left border-b border-slate-200">
                  <th className="px-4 py-2.5 text-xs font-semibold text-slate-500 uppercase">Timestamp</th>
                  <th className="px-4 py-2.5 text-xs font-semibold text-slate-500 uppercase">Event</th>
                  <th className="px-4 py-2.5 text-xs font-semibold text-slate-500 uppercase">Transition</th>
                  <th className="px-4 py-2.5 text-xs font-semibold text-slate-500 uppercase">Actor</th>
                  <th className="px-4 py-2.5 text-xs font-semibold text-slate-500 uppercase">Notes</th>
                </tr>
              </thead>
              <tbody>
                {events.length === 0 ? (
                  <tr><td colSpan={5} className="px-4 py-12 text-center text-slate-400">No audit events recorded yet</td></tr>
                ) : events.slice(0, 100).map((ev, i) => (
                  <tr key={i} className="border-t border-slate-100">
                    <td className="px-4 py-2.5 text-xs text-slate-500 whitespace-nowrap">{formatDate(ev.created_date, "dd MMM HH:mm")}</td>
                    <td className="px-4 py-2.5 text-xs font-medium text-slate-800 capitalize">{ev.event_type?.replace(/_/g, " ")}</td>
                    <td className="px-4 py-2.5 text-xs text-slate-600">
                      {ev.from_state ? <span className="capitalize">{ev.from_state.replace(/_/g, " ")}</span> : "—"}
                      {ev.from_state && <span> → </span>}
                      <span className="font-medium capitalize">{ev.to_state?.replace(/_/g, " ")}</span>
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-500">{ev.actor || "—"}</td>
                    <td className="px-4 py-2.5 text-xs text-slate-400 max-w-xs truncate">{ev.notes || ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}