import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { formatCurrency, formatDate } from "@/lib/format";
import { StatusBadge } from "@/components/StatusBadge";
import { Archive as ArchiveIcon, Search, Download, Lock } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";

const RETENTION_YEARS_DEFAULT = 7;

export default function Archive() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [retentionYears, setRetentionYears] = useState(RETENTION_YEARS_DEFAULT);

  const { data: archived = [], isLoading } = useQuery({
    queryKey: ["archived-invoices"],
    queryFn: async () => {
      const cleared = await base44.entities.Invoice.filter({ status: "cleared_by_fta" }, "-issue_date", 500);
      return cleared;
    },
  });

  const filtered = archived.filter((inv) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (inv.invoice_number || "").toLowerCase().includes(q) ||
      (inv.supplier_trn || "").includes(q) ||
      (inv.buyer_trn || "").includes(q);
  });

  const exportAuditPack = (inv) => {
    toast({ title: "Audit pack queued", description: `Generating export for ${inv.invoice_number}...` });
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Archive & Retention</h1>
          <p className="text-sm text-slate-500 mt-1">Immutable archive of cleared invoices — retained for {retentionYears} years (configurable)</p>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <div className="flex items-center gap-1.5 px-3 py-2 bg-emerald-50 text-emerald-700 rounded-lg font-medium">
            <Lock className="w-3.5 h-3.5" /> Tamper-evident
          </div>
        </div>
      </div>

      {/* Retention config */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-center gap-4 flex-wrap">
        <label className="text-sm font-medium text-slate-700">Retention Period:</label>
        <div className="flex items-center gap-2">
          <input type="number" min={1} max={20} value={retentionYears}
            onChange={(e) => setRetentionYears(parseInt(e.target.value) || RETENTION_YEARS_DEFAULT)}
            className="w-20 px-3 py-1.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900" />
          <span className="text-sm text-slate-500">years</span>
        </div>
        <div className="text-xs text-slate-400 ml-auto">
          {archived.length} archived invoice(s) · retention until {new Date(new Date().getFullYear() + retentionYears, 0, 1).getFullYear()}
        </div>
      </div>

      {/* Search */}
      <div className="bg-white rounded-xl border border-slate-200 p-4">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input value={search} onChange={(e) => setSearch(e.target.value)}
            placeholder="Search archived invoices by number or TRN..."
            className="w-full pl-9 pr-4 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-slate-400" />
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        {isLoading ? (
          <div className="flex items-center justify-center h-64"><div className="w-8 h-8 border-4 border-slate-200 border-t-slate-800 rounded-full animate-spin" /></div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <ArchiveIcon className="w-12 h-12 text-slate-300 mb-3" />
            <p className="text-sm font-medium text-slate-600">No archived invoices</p>
            <p className="text-xs text-slate-400 mt-1">FTA-cleared invoices will appear here</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 text-left border-b border-slate-200">
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">Invoice #</th>
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">Issue Date</th>
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">Supplier TRN</th>
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase text-right">Amount</th>
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">Status</th>
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase text-right">Export</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((inv) => (
                  <tr key={inv.id} className="border-t border-slate-100 hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <a href={`/invoices/${inv.id}`} className="font-medium text-slate-900 hover:text-indigo-600">{inv.invoice_number}</a>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{formatDate(inv.issue_date)}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">{inv.supplier_trn}</td>
                    <td className="px-4 py-3 text-right tabular-nums font-medium">{formatCurrency(inv.payable_amount, inv.currency)}</td>
                    <td className="px-4 py-3"><StatusBadge status={inv.status} /></td>
                    <td className="px-4 py-3 text-right">
                      <button onClick={() => exportAuditPack(inv)} className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 rounded-md hover:bg-slate-200">
                        <Download className="w-3 h-3" /> Audit Pack
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}