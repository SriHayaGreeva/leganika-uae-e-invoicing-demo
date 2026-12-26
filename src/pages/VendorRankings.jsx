import React, { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import {
  Trophy, AlertTriangle, CheckCircle2, XCircle, Download, Building2, Gauge, Search,
} from "lucide-react";

function fmtDuration(hours) {
  if (hours == null) return "—";
  if (hours < 24) return `${hours.toFixed(1)}h`;
  const days = Math.floor(hours / 24);
  const rem = Math.round(hours % 24);
  return `${days}d ${rem}h`;
}

function consistencyTier(meetRate) {
  if (meetRate >= 0.8) return { label: "Consistently meets", badge: "bg-emerald-50 text-emerald-700 border-emerald-200", icon: CheckCircle2 };
  if (meetRate >= 0.5) return { label: "Mostly meets", badge: "bg-blue-50 text-blue-700 border-blue-200", icon: CheckCircle2 };
  if (meetRate >= 0.2) return { label: "Inconsistent", badge: "bg-amber-50 text-amber-700 border-amber-200", icon: AlertTriangle };
  return { label: "Consistently misses", badge: "bg-red-50 text-red-700 border-red-200", icon: XCircle };
}

export default function VendorRankings() {
  const [benchmark, setBenchmark] = useState(48);
  const [search, setSearch] = useState("");

  const { data: invoices = [], isLoading } = useQuery({
    queryKey: ["vendor-rankings-invoices"],
    queryFn: async () => base44.entities.Invoice.list("-issue_date", 500),
  });

  const { data: partners = [] } = useQuery({
    queryKey: ["vendor-rankings-partners"],
    queryFn: async () => base44.entities.BusinessPartner.list("-created_date", 500),
  });

  const partnerByTrn = useMemo(() => {
    const m = {};
    partners.forEach((p) => { if (p.trn) m[p.trn] = p.name; });
    return m;
  }, [partners]);

  const rankings = useMemo(() => {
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

    const rows = Object.values(byVendor).map((v) => {
      const avg = v.cycles.reduce((s, c) => s + c, 0) / v.cycles.length;
      const meets = v.cycles.filter((c) => c <= benchmark).length;
      const meetRate = meets / v.cycles.length;
      return {
        trn: v.trn,
        name: v.name,
        count: v.cycles.length,
        avg,
        min: Math.min(...v.cycles),
        max: Math.max(...v.cycles),
        meets,
        meetRate,
      };
    });
    return rows.sort((a, b) => a.avg - b.avg); // fastest first
  }, [invoices, partnerByTrn, benchmark]);

  const filtered = rankings.filter((v) =>
    !search || v.name.toLowerCase().includes(search.toLowerCase()) || v.trn.toLowerCase().includes(search.toLowerCase())
  );

  const overallAvg = useMemo(() => {
    const total = rankings.reduce((s, v) => s + v.avg * v.count, 0);
    const count = rankings.reduce((s, v) => s + v.count, 0);
    return count ? total / count : null;
  }, [rankings]);

  const meetsCount = rankings.filter((v) => v.meetRate >= 0.8).length;
  const missesCount = rankings.filter((v) => v.meetRate < 0.2).length;

  const exportCsv = () => {
    const headers = ["Rank", "Supplier", "TRN", "Invoices", "Avg (h)", "Fastest (h)", "Slowest (h)", "Met Benchmark", "Meet Rate %", "Consistency"];
    const rows = rankings.map((v, i) => [
      i + 1, v.name, v.trn, v.count, v.avg.toFixed(2), v.min.toFixed(2), v.max.toFixed(2),
      v.meets, (v.meetRate * 100).toFixed(0), consistencyTier(v.meetRate).label,
    ]);
    const csv = [headers, ...rows].map((r) => r.map((c) => `"${String(c)}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `vendor-rankings-${new Date().toISOString().split("T")[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const kpis = [
    { label: "Vendors Ranked", value: rankings.length, icon: Building2, color: "slate" },
    { label: "Overall Avg Cycle", value: fmtDuration(overallAvg), icon: Gauge, color: "indigo" },
    { label: "Consistently Meets", value: meetsCount, icon: CheckCircle2, color: "emerald" },
    { label: "Consistently Misses", value: missesCount, icon: XCircle, color: "red" },
  ];

  const colorMap = {
    slate: "bg-slate-100 text-slate-600",
    indigo: "bg-indigo-50 text-indigo-600",
    emerald: "bg-emerald-50 text-emerald-600",
    red: "bg-red-50 text-red-600",
  };

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Vendor Rankings</h1>
          <p className="text-sm text-slate-500 mt-1">
            Suppliers ranked by average invoice-to-transmission time, with consistency against your internal efficiency benchmark
          </p>
        </div>
        <button
          onClick={exportCsv}
          disabled={rankings.length === 0}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50"
        >
          <Download className="w-4 h-4" /> Export CSV
        </button>
      </div>

      {/* Benchmark control */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-end gap-4">
        <div>
          <label className="block text-xs font-medium text-slate-500 mb-1">Internal efficiency benchmark (hours)</label>
          <div className="flex items-center gap-2">
            <input
              type="number"
              min="1"
              value={benchmark}
              onChange={(e) => setBenchmark(Math.max(1, Number(e.target.value) || 0))}
              className="w-24 px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
            />
            <span className="text-sm text-slate-500">hours from receipt to SAP transmission</span>
          </div>
        </div>
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search supplier…"
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
          />
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((k) => (
          <div key={k.label} className="bg-white rounded-xl border border-slate-200 p-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-slate-500">{k.label}</p>
              <div className={`p-1.5 rounded-lg ${colorMap[k.color]}`}><k.icon className="w-4 h-4" /></div>
            </div>
            <p className="text-2xl font-bold text-slate-900 mt-2 tabular-nums">{k.value}</p>
          </div>
        ))}
      </div>

      {/* Rankings table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        {isLoading ? (
          <div className="px-4 py-12 text-center text-slate-400 text-sm">Loading vendor rankings…</div>
        ) : filtered.length === 0 ? (
          <div className="px-4 py-12 text-center">
            <Trophy className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            <p className="text-sm text-slate-400">
              {rankings.length === 0
                ? "No SAP-synced invoices yet — rankings will appear here once invoices are transmitted to SAP."
                : "No suppliers match your search."}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 text-left border-b border-slate-200">
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">Rank</th>
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">Supplier</th>
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase text-right">Invoices</th>
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase text-right">Avg Time</th>
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase text-right">Fastest</th>
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase text-right">Slowest</th>
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase text-right">Met Benchmark</th>
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">Meet Rate</th>
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">Consistency</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((v, i) => {
                  const rank = rankings.indexOf(v) + 1;
                  const tier = consistencyTier(v.meetRate);
                  const pct = Math.round(v.meetRate * 100);
                  const isTop3 = rank <= 3;
                  return (
                    <tr key={v.trn} className={`border-t border-slate-100 ${tier.label === "Consistently misses" ? "bg-red-50/30" : ""}`}>
                      <td className="px-4 py-3">
                        <span className={`inline-flex items-center justify-center w-7 h-7 rounded-full text-xs font-bold ${
                          rank === 1 ? "bg-amber-100 text-amber-700" : rank === 2 ? "bg-slate-200 text-slate-600" : rank === 3 ? "bg-orange-100 text-orange-700" : "bg-slate-50 text-slate-400"
                        }`}>
                          {isTop3 ? <Trophy className="w-3.5 h-3.5" /> : rank}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900 truncate max-w-[220px]">{v.name}</p>
                        <p className="text-[11px] text-slate-400 font-mono">{v.trn}</p>
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-slate-700">{v.count}</td>
                      <td className="px-4 py-3 text-right tabular-nums font-medium text-slate-900">{fmtDuration(v.avg)}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-slate-500">{fmtDuration(v.min)}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-slate-500">{fmtDuration(v.max)}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-slate-700">{v.meets}/{v.count}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <div className="w-16 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${pct >= 80 ? "bg-emerald-500" : pct >= 50 ? "bg-blue-500" : pct >= 20 ? "bg-amber-500" : "bg-red-500"}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className="text-xs text-slate-600 tabular-nums">{pct}%</span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-xs font-medium ${tier.badge}`}>
                          <tier.icon className="w-3 h-3" /> {tier.label}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <p className="text-xs text-slate-400">
        Rankings are based on the average time from invoice receipt (created date) to final SAP transmission (sync timestamp).
        Meet rate is the percentage of a vendor's invoices that closed within the {benchmark}h benchmark. Consistency tiers:
        <span className="text-emerald-600 font-medium"> Consistently meets</span> (≥80%),
        <span className="text-blue-600 font-medium"> Mostly meets</span> (50–79%),
        <span className="text-amber-600 font-medium"> Inconsistent</span> (20–49%),
        <span className="text-red-600 font-medium"> Consistently misses</span> (&lt;20%).
      </p>
    </div>
  );
}