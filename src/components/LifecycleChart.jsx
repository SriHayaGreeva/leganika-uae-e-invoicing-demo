import React, { useMemo } from "react";
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Cell, LabelList,
} from "recharts";

// Full invoice lifecycle pipeline: draft → validation → approval → ASP → FTA → SAP
const STAGES = [
  { key: "draft", label: "Draft", color: "#94a3b8" },
  { key: "validation_failed", label: "Validation Failed", color: "#ef4444" },
  { key: "pending_approval", label: "Pending Approval", color: "#f59e0b" },
  { key: "approved", label: "Approved", color: "#3b82f6" },
  { key: "sent_to_asp", label: "Sent to ASP", color: "#6366f1" },
  { key: "cleared_by_fta", label: "Cleared by FTA", color: "#10b981" },
  { key: "rejected", label: "Rejected", color: "#dc2626" },
  { key: "archived", label: "Archived", color: "#64748b" },
];

export default function LifecycleChart({ invoices = [] }) {
  const data = useMemo(() => {
    const counts = STAGES.map((s) => ({
      name: s.label,
      count: invoices.filter((i) => i.status === s.key).length,
      color: s.color,
    }));
    // SAP synced is the final transmission stage (separate field)
    counts.push({
      name: "SAP Synced",
      count: invoices.filter((i) => i.sap_sync_status === "synced").length,
      color: "#8b5cf6",
    });
    return counts;
  }, [invoices]);

  const total = invoices.length || 1;

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-5">
      <div className="flex items-center justify-between mb-1">
        <h3 className="text-sm font-semibold text-slate-900">Lifecycle Pipeline</h3>
        <span className="text-xs text-slate-400">Draft → Validation → Approval → ASP → FTA → SAP</span>
      </div>
      <p className="text-xs text-slate-500 mb-4">Volume of invoices at each lifecycle stage, end-to-end</p>
      <ResponsiveContainer width="100%" height={280}>
        <BarChart data={data} margin={{ top: 20, right: 10, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
          <XAxis dataKey="name" tick={{ fontSize: 10, fill: "#64748b" }} axisLine={false} tickLine={false} angle={-20} textAnchor="end" height={60} interval={0} />
          <YAxis tick={{ fontSize: 12, fill: "#64748b" }} axisLine={false} tickLine={false} allowDecimals={false} />
          <Tooltip
            contentStyle={{ borderRadius: 8, border: "1px solid #e2e8f0", fontSize: 13 }}
            formatter={(value) => [`${value} (${Math.round((value / total) * 100)}%)`, "Invoices"]}
          />
          <Bar dataKey="count" radius={[4, 4, 0, 0]} barSize={42}>
            {data.map((entry, idx) => (
              <Cell key={idx} fill={entry.color} />
            ))}
            <LabelList dataKey="count" position="top" style={{ fontSize: 11, fill: "#475569", fontWeight: 600 }} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}