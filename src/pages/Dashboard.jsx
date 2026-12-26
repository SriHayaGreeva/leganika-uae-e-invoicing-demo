import React from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { KpiCard } from "@/components/KpiCard";
import { StatusBadge } from "@/components/StatusBadge";
import { formatCurrency, formatDate } from "@/lib/format";
import {
  FileText, AlertTriangle, CheckCircle2, Clock, Send, CalendarClock, TrendingUp,
} from "lucide-react";
import {
  ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid,
  PieChart, Pie, Cell, BarChart, Bar, Legend,
} from "recharts";
import { Link } from "react-router-dom";
import LifecycleChart from "@/components/LifecycleChart";
import VendorPerformance from "@/components/VendorPerformance";

const STATUS_FUNNEL = [
  { status: "draft", label: "Draft" },
  { status: "pending_approval", label: "Pending Approval" },
  { status: "approved", label: "Approved" },
  { status: "sent_to_asp", label: "Sent to ASP" },
  { status: "cleared_by_fta", label: "Cleared" },
];

const VAT_COLORS = ["#6366f1", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6"];

export default function Dashboard() {
  const { data: invoices = [], isLoading } = useQuery({
    queryKey: ["dashboard-invoices"],
    queryFn: async () => {
      const res = await base44.entities.Invoice.list("-issue_date", 500);
      return res;
    },
  });

  const { data: transmissions = [] } = useQuery({
    queryKey: ["dashboard-transmissions"],
    queryFn: async () => {
      const res = await base44.entities.ASPTransmission.list("-submitted_at", 100);
      return res;
    },
  });

  const now = new Date();
  const thisMonth = now.getMonth();
  const thisYear = now.getFullYear();

  const monthInvoices = invoices.filter((inv) => {
    if (!inv.issue_date) return false;
    const d = new Date(inv.issue_date);
    return d.getMonth() === thisMonth && d.getFullYear() === thisYear;
  });

  const pendingApproval = invoices.filter((i) => i.status === "pending_approval").length;
  const validationFailures = invoices.filter((i) => i.status === "validation_failed").length;
  const cleared = invoices.filter((i) => i.status === "cleared_by_fta").length;
  const failedTx = transmissions.filter((t) => t.status === "failed").length;

  const totalClearedValue = invoices
    .filter((i) => i.status === "cleared_by_fta")
    .reduce((s, i) => s + (i.payable_amount || 0), 0);

  // Volume over last 6 months
  const volumeData = [];
  for (let m = 5; m >= 0; m--) {
    const d = new Date(thisYear, thisMonth - m, 1);
    const count = invoices.filter((inv) => {
      if (!inv.issue_date) return false;
      const id = new Date(inv.issue_date);
      return id.getMonth() === d.getMonth() && id.getFullYear() === d.getFullYear();
    }).length;
    volumeData.push({
      month: d.toLocaleString("en", { month: "short" }),
      invoices: count,
    });
  }

  // VAT category breakdown
  const vatBreakdown = [
    { name: "Standard", value: invoices.filter((i) => i.vat_treatment === "standard").length, color: VAT_COLORS[0] },
    { name: "Zero Rated", value: invoices.filter((i) => i.vat_treatment === "zero_rated").length, color: VAT_COLORS[1] },
    { name: "Exempt", value: invoices.filter((i) => i.vat_treatment === "exempt").length, color: VAT_COLORS[2] },
    { name: "Reverse Charge", value: invoices.filter((i) => i.vat_treatment === "reverse_charge").length, color: VAT_COLORS[3] },
    { name: "Out of Scope", value: invoices.filter((i) => i.vat_treatment === "out_of_scope").length, color: VAT_COLORS[4] },
  ].filter((v) => v.value > 0);

  // Status funnel
  const funnelData = STATUS_FUNNEL.map((s) => ({
    name: s.label,
    count: invoices.filter((i) => i.status === s.status).length,
  }));

  // Deadlines
  const deadlines = [
    { label: "Phase 1 — Large businesses ASP appointment", date: "2026-10-30", phase: "Phase 1" },
    { label: "Phase 1 — Large businesses go-live", date: "2027-01-01", phase: "Phase 1" },
    { label: "Phase 2 — Small businesses ASP appointment", date: "2027-03-31", phase: "Phase 2" },
    { label: "Phase 2 — Small businesses go-live", date: "2027-07-01", phase: "Phase 2" },
  ].map((d) => ({ ...d, daysLeft: Math.ceil((new Date(d.date) - now) / 86400000) }));

  const recentInvoices = invoices.slice(0, 6);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-96">
        <div className="w-8 h-8 border-4 border-slate-200 border-t-slate-800 rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Compliance Dashboard</h1>
        <p className="text-sm text-slate-500 mt-1">Overview of invoice lifecycle, validation health, and FTA clearance status</p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        <KpiCard label="Invoices (Month)" value={monthInvoices.length} icon={FileText} accent="blue" trend={12} />
        <KpiCard label="Pending Approval" value={pendingApproval} icon={Clock} accent="amber" />
        <KpiCard label="Validation Failures" value={validationFailures} icon={AlertTriangle} accent="red" />
        <KpiCard label="Cleared by FTA" value={cleared} icon={CheckCircle2} accent="emerald" subtitle={formatCurrency(totalClearedValue)} />
        <KpiCard label="Failed Transmissions" value={failedTx} icon={Send} accent="red" />
        <KpiCard label="Total Invoices" value={invoices.length} icon={TrendingUp} accent="indigo" />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Volume over time */}
        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-4">Invoice Volume (6 months)</h3>
          <ResponsiveContainer width="100%" height={260}>
            <AreaChart data={volumeData}>
              <defs>
                <linearGradient id="colorInv" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#6366f1" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
              <XAxis dataKey="month" tick={{ fontSize: 12, fill: "#64748b" }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 12, fill: "#64748b" }} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={{ borderRadius: 8, border: "1px solid #e2e8f0", fontSize: 13 }} />
              <Area type="monotone" dataKey="invoices" stroke="#6366f1" strokeWidth={2} fill="url(#colorInv)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {/* VAT category pie */}
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-4">Value by VAT Treatment</h3>
          {vatBreakdown.length > 0 ? (
            <ResponsiveContainer width="100%" height={260}>
              <PieChart>
                <Pie data={vatBreakdown} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={80} innerRadius={45} paddingAngle={2}>
                  {vatBreakdown.map((entry, idx) => (
                    <Cell key={idx} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ borderRadius: 8, border: "1px solid #e2e8f0", fontSize: 13 }} />
                <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-[260px] flex items-center justify-center text-sm text-slate-400">No data</div>
          )}
        </div>
      </div>

      {/* Lifecycle pipeline */}
      <LifecycleChart invoices={invoices} />

      {/* Status funnel + deadlines */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-4">Status Funnel</h3>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={funnelData} layout="vertical" margin={{ left: 20 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" horizontal={false} />
              <XAxis type="number" tick={{ fontSize: 12, fill: "#64748b" }} axisLine={false} tickLine={false} />
              <YAxis type="category" dataKey="name" tick={{ fontSize: 12, fill: "#64748b" }} axisLine={false} tickLine={false} width={120} />
              <Tooltip contentStyle={{ borderRadius: 8, border: "1px solid #e2e8f0", fontSize: 13 }} />
              <Bar dataKey="count" fill="#6366f1" radius={[0, 4, 4, 0]} barSize={28} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Deadlines */}
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <div className="flex items-center gap-2 mb-4">
            <CalendarClock className="w-4 h-4 text-amber-600" />
            <h3 className="text-sm font-semibold text-slate-900">Compliance Deadlines</h3>
          </div>
          <div className="space-y-3">
            {deadlines.map((d, i) => (
              <div key={i} className="flex items-center justify-between py-2 border-b border-slate-100 last:border-0">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-700 truncate">{d.label}</p>
                  <p className="text-[11px] text-slate-400">{formatDate(d.date)}</p>
                </div>
                <span className={`text-xs font-semibold px-2 py-1 rounded-md whitespace-nowrap ${
                  d.daysLeft < 60 ? "bg-red-50 text-red-700" : d.daysLeft < 180 ? "bg-amber-50 text-amber-700" : "bg-emerald-50 text-emerald-700"
                }`}>
                  {d.daysLeft}d left
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Vendor performance */}
      <VendorPerformance />

      {/* Recent invoices */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">Recent Invoices</h3>
          <Link to="/invoices" className="text-xs font-medium text-indigo-600 hover:text-indigo-700">View all →</Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 text-left">
                <th className="px-5 py-2.5 text-xs font-medium text-slate-500 uppercase tracking-wide">Invoice #</th>
                <th className="px-5 py-2.5 text-xs font-medium text-slate-500 uppercase tracking-wide">Type</th>
                <th className="px-5 py-2.5 text-xs font-medium text-slate-500 uppercase tracking-wide">Issue Date</th>
                <th className="px-5 py-2.5 text-xs font-medium text-slate-500 uppercase tracking-wide text-right">Amount</th>
                <th className="px-5 py-2.5 text-xs font-medium text-slate-500 uppercase tracking-wide">Status</th>
              </tr>
            </thead>
            <tbody>
              {recentInvoices.length === 0 ? (
                <tr><td colSpan={5} className="px-5 py-12 text-center text-slate-400">No invoices yet — create your first one in the Invoice Workspace</td></tr>
              ) : (
                recentInvoices.map((inv) => (
                  <tr key={inv.id} className="border-t border-slate-100 hover:bg-slate-50">
                    <td className="px-5 py-3 font-medium text-slate-900">{inv.invoice_number}</td>
                    <td className="px-5 py-3 text-slate-600">{inv.invoice_type_code || "380"}</td>
                    <td className="px-5 py-3 text-slate-600">{formatDate(inv.issue_date)}</td>
                    <td className="px-5 py-3 text-right tabular-nums text-slate-900 font-medium">{formatCurrency(inv.payable_amount, inv.currency)}</td>
                    <td className="px-5 py-3"><StatusBadge status={inv.status} /></td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}