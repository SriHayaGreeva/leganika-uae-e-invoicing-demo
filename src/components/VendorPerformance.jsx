import React, { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Cell,
} from "recharts";
import { Building2, Clock, AlertTriangle, Gauge } from "lucide-react";

const SLOW_THRESHOLD_HOURS = 48;

function fmtDuration(hours) {
  if (hours == null) return "—";
  if (hours < 24) return `${hours.toFixed(1)}h`;
  const days = Math.floor(hours / 24);
  const rem = Math.round(hours % 24);
  return `${days}d ${rem}h`;
}

export default function VendorPerformance() {
  const { data: invoices = [], isLoading } = useQuery({
    queryKey: ["vendor-perf-invoices"],
    queryFn: async () => base44.entities.Invoice.list("-issue_date", 500),
  });

  const { data: partners = [] } = useQuery({
    queryKey: ["vendor-perf-partners"],
    queryFn: async () => base44.entities.BusinessPartner.list("-created_date", 500),
  });

  const partnerByTrn = useMemo(() => {
    const m = {};
    partners.forEach((p) => { if (p.trn) m[p.trn] = p.name; });
    return m;
  }, [partners]);

  const vendorStats = useMemo(() => {
    const synced = invoices.filter(
      (i) => i.sap_sync_status === "synced" && i.sap_synced_at && i.created_date
    );
    const byVendor = {};
    synced.forEach((inv) => {
      const cycleHours = (new Date(inv.sap_synced_at) - new Date(inv.created_date)) / 3600000;
      if (cycleHours < 0) return;
      const key = inv.supplier_trn || "unknown";
      if (!byVendor[key]) {
        byVendor[key] = { trn: key, name: partnerByTrn[key] || inv.supplier_trn || "Unknown Supplier", cycles: [] };
      }
      byVendor[key].cycles.push(cycleHours);
    });
    return Object.values(byVendor)
      .map((v) => {
        const avg = v.cycles.reduce((s, c) => s + c, 0) / v.cycles.length;
        return {
          trn: v.trn,
          name: v.name,
          count: v.cycles.length,
          avg,
          min: Math.min(...v.cycles),
          max: Math.max(...v.cycles),
          slow: avg > SLOW_THRESHOLD_HOURS,
        };
      })
      .sort((a, b) => b.avg - a.avg);
  }, [invoices, partnerByTrn]);

  const overallAvg = useMemo(() => {
    const totalCycles = vendorStats.reduce((s, v) => s + v.avg * v.count, 0);
    const totalCount = vendorStats.reduce((s, v) => s + v.count, 0);
    return totalCount ? totalCycles / totalCount : null;
  }, [vendorStats]);

  const slowCount = vendorStats.filter((v) => v.slow).length;
  const chartData = vendorStats.slice(0, 8).map((v) => ({ name: v.name.length > 18 ? v.name.slice(0, 18) + "…" : v.name, avg: Number(v.avg.toFixed(1)), slow: v.slow }));

  const kpis = [
    { label: "Avg Cycle Time", value: fmtDuration(overallAvg), icon: Gauge, color: "indigo" },
    { label: "Suppliers Tracked", value: vendorStats.length, icon: Building2, color: "slate" },
    { label: "Slow Suppliers", value: slowCount, icon: AlertTriangle, color: "red" },
    { label: "Synced Invoices", value: vendorStats.reduce((s, v) => s + v.count, 0), icon: Clock, color: "emerald" },
  ];

  const colorMap = {
    indigo: "bg-indigo-50 text-indigo-600",
    slate: "bg-slate-100 text-slate-600",
    red: "bg-red-50 text-red-600",
    emerald: "bg-emerald-50 text-emerald-600",
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-5">
      <div className="flex items-center gap-2 mb-1">
        <Building2 className="w-4 h-4 text-slate-700" />
        <h3 className="text-sm font-semibold text-slate-900">Vendor Performance</h3>
      </div>
      <p className="text-xs text-slate-500 mb-4">
        Average time from invoice receipt to final SAP transmission, by supplier. Suppliers exceeding {SLOW_THRESHOLD_HOURS}h are flagged as consistently slow.
      </p>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
        {kpis.map((k) => (
          <div key={k.label} className="border border-slate-200 rounded-lg p-3">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-medium text-slate-500">{k.label}</p>
              <div className={`p-1 rounded ${colorMap[k.color]}`}><k.icon className="w-3.5 h-3.5" /></div>
            </div>
            <p className="text-lg font-bold text-slate-900 mt-1 tabular-nums">{k.value}</p>
          </div>
        ))}
      </div>

      {isLoading ? (
        <div className="h-48 flex items-center justify-center text-sm text-slate-400">Loading vendor metrics…</div>
      ) : vendorStats.length === 0 ? (
        <div className="h-48 flex items-center justify-center text-sm text-slate-400">
          No SAP-synced invoices yet — cycle times will appear here once invoices are transmitted to SAP.
        </div>
      ) : (
        <>
          {/* Chart */}
          <div className="mb-5">
            <p className="text-xs font-medium text-slate-600 mb-2">Top suppliers by average cycle time</p>
            <ResponsiveContainer width="100%" height={Math.max(180, chartData.length * 36)}>
              <BarChart data={chartData} layout="vertical" margin={{ left: 10, right: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} unit="h" />
                <YAxis type="category" dataKey="name" tick={{ fontSize: 11, fill: "#475569" }} axisLine={false} tickLine={false} width={130} />
                <Tooltip
                  contentStyle={{ borderRadius: 8, border: "1px solid #e2e8f0", fontSize: 13 }}
                  formatter={(v) => [`${v}h`, "Avg cycle time"]}
                />
                <Bar dataKey="avg" radius={[0, 4, 4, 0]} barSize={20}>
                  {chartData.map((entry, i) => (
                    <Cell key={i} fill={entry.slow ? "#ef4444" : "#6366f1"} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 text-left border-b border-slate-200">
                  <th className="px-3 py-2.5 text-xs font-semibold text-slate-500 uppercase">Supplier</th>
                  <th className="px-3 py-2.5 text-xs font-semibold text-slate-500 uppercase text-right">Invoices</th>
                  <th className="px-3 py-2.5 text-xs font-semibold text-slate-500 uppercase text-right">Avg</th>
                  <th className="px-3 py-2.5 text-xs font-semibold text-slate-500 uppercase text-right">Fastest</th>
                  <th className="px-3 py-2.5 text-xs font-semibold text-slate-500 uppercase text-right">Slowest</th>
                  <th className="px-3 py-2.5 text-xs font-semibold text-slate-500 uppercase">Status</th>
                </tr>
              </thead>
              <tbody>
                {vendorStats.map((v, i) => (
                  <tr key={i} className={`border-t border-slate-100 ${v.slow ? "bg-red-50/40" : ""}`}>
                    <td className="px-3 py-2.5">
                      <p className="font-medium text-slate-900 truncate max-w-[200px]">{v.name}</p>
                      <p className="text-[11px] text-slate-400 font-mono">{v.trn}</p>
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-slate-700">{v.count}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums font-medium text-slate-900">{fmtDuration(v.avg)}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-slate-500">{fmtDuration(v.min)}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-slate-500">{fmtDuration(v.max)}</td>
                    <td className="px-3 py-2.5">
                      {v.slow ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-50 text-red-700 border border-red-200 text-xs font-medium">
                          <AlertTriangle className="w-3 h-3" /> Slow
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-medium">
                          On track
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}