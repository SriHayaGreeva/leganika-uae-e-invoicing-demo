import React, { useState, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { StatusBadge } from "@/components/StatusBadge";
import { formatCurrency, formatDate, INVOICE_TYPE_LABELS } from "@/lib/format";
import { Link } from "react-router-dom";
import { Plus, Upload, Search, FileText, ArrowUpRight, Trash2 } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";

const STATUS_FILTERS = [
  { value: "all", label: "All" },
  { value: "draft", label: "Draft" },
  { value: "validation_failed", label: "Validation Failed" },
  { value: "pending_approval", label: "Pending Approval" },
  { value: "approved", label: "Approved" },
  { value: "sent_to_asp", label: "Sent to ASP" },
  { value: "cleared_by_fta", label: "Cleared" },
  { value: "rejected", label: "Rejected" },
];

export default function Invoices() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sortBy, setSortBy] = useState("issue_date");
  const [page, setPage] = useState(0);
  const pageSize = 20;

  const { data: invoices = [], isLoading } = useQuery({
    queryKey: ["invoices-list"],
    queryFn: async () => {
      const res = await base44.entities.Invoice.list("-issue_date", 500);
      return res;
    },
  });

  const filtered = useMemo(() => {
    let result = [...invoices];
    if (statusFilter !== "all") result = result.filter((i) => i.status === statusFilter);
    if (search.trim()) {
      const q = search.toLowerCase();
      result = result.filter((i) =>
        (i.invoice_number || "").toLowerCase().includes(q) ||
        (i.buyer_trn || "").includes(q) ||
        (i.supplier_trn || "").includes(q) ||
        (i.vat_treatment || "").toLowerCase().includes(q)
      );
    }
    if (sortBy === "issue_date") result.sort((a, b) => new Date(b.issue_date || 0) - new Date(a.issue_date || 0));
    if (sortBy === "amount") result.sort((a, b) => (b.payable_amount || 0) - (a.payable_amount || 0));
    if (sortBy === "number") result.sort((a, b) => (b.invoice_number || "").localeCompare(a.invoice_number || ""));
    return result;
  }, [invoices, search, statusFilter, sortBy]);

  const paged = filtered.slice(page * pageSize, (page + 1) * pageSize);

  const handleDelete = async (id) => {
    if (!confirm("Delete this draft invoice? This action is logged.")) return;
    try {
      await base44.entities.Invoice.delete(id);
      await base44.entities.LifecycleEvent.create({
        invoice_id: id,
        event_type: "archived",
        to_state: "archived",
        actor: "current_user",
        notes: "Draft invoice deleted by user",
      });
      queryClient.invalidateQueries(["invoices-list"]);
      queryClient.invalidateQueries(["dashboard-invoices"]);
      toast({ title: "Invoice deleted", description: "The draft has been removed." });
    } catch (e) {
      toast({ title: "Error", description: e.message, variant: "destructive" });
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Invoice Workspace</h1>
          <p className="text-sm text-slate-500 mt-1">Create, manage, and track invoices through the PINT AE compliance lifecycle</p>
        </div>
        <div className="flex items-center gap-2">
          <Link to="/invoices/import" className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors">
            <Upload className="w-4 h-4" /> Import
          </Link>
          <Link to="/invoices/new" className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors shadow-sm">
            <Plus className="w-4 h-4" /> New Invoice
          </Link>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(0); }}
            placeholder="Search invoice #, TRN, treatment..."
            className="w-full pl-9 pr-4 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-slate-400 transition-colors"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => { setStatusFilter(e.target.value); setPage(0); }}
          className="px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-slate-400"
        >
          {STATUS_FILTERS.map((s) => (
            <option key={s.value} value={s.value}>{s.label}</option>
          ))}
        </select>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value)}
          className="px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-slate-400"
        >
          <option value="issue_date">Sort: Issue Date</option>
          <option value="amount">Sort: Amount</option>
          <option value="number">Sort: Invoice #</option>
        </select>
        <div className="text-xs text-slate-400 ml-auto">
          {filtered.length} of {invoices.length} invoices
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        {isLoading ? (
          <div className="flex items-center justify-center h-64">
            <div className="w-8 h-8 border-4 border-slate-200 border-t-slate-800 rounded-full animate-spin" />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 text-left border-b border-slate-200">
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wide">Invoice #</th>
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wide">Type</th>
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wide">Issue Date</th>
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wide">Category</th>
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wide">VAT Treatment</th>
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wide text-right">Payable</th>
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wide">Status</th>
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wide text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {paged.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-16 text-center">
                      <FileText className="w-10 h-10 text-slate-300 mx-auto mb-3" />
                      <p className="text-sm text-slate-400">No invoices match your filters</p>
                    </td>
                  </tr>
                ) : (
                  paged.map((inv) => (
                    <tr key={inv.id} className="border-t border-slate-100 hover:bg-slate-50 group">
                      <td className="px-4 py-3">
                        <Link to={`/invoices/${inv.id}`} className="font-medium text-slate-900 hover:text-indigo-600 flex items-center gap-1">
                          {inv.invoice_number}
                          <ArrowUpRight className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity" />
                        </Link>
                        {inv.self_billed && <span className="text-[10px] text-amber-600 font-medium">Self-billed</span>}
                      </td>
                      <td className="px-4 py-3 text-slate-600 text-xs">{INVOICE_TYPE_LABELS[inv.invoice_type_code] || inv.invoice_type_code}</td>
                      <td className="px-4 py-3 text-slate-600">{formatDate(inv.issue_date)}</td>
                      <td className="px-4 py-3 text-slate-600 text-xs">{inv.transaction_category || "B2B"}</td>
                      <td className="px-4 py-3 text-slate-600 text-xs capitalize">{(inv.vat_treatment || "standard").replace(/_/g, " ")}</td>
                      <td className="px-4 py-3 text-right tabular-nums font-medium text-slate-900">{formatCurrency(inv.payable_amount, inv.currency)}</td>
                      <td className="px-4 py-3"><StatusBadge status={inv.status} /></td>
                      <td className="px-4 py-3 text-right">
                        {inv.status === "draft" && (
                          <button onClick={() => handleDelete(inv.id)} className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors">
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {filtered.length > pageSize && (
          <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between">
            <p className="text-xs text-slate-500">
              Showing {page * pageSize + 1}–{Math.min((page + 1) * pageSize, filtered.length)} of {filtered.length}
            </p>
            <div className="flex gap-1">
              <button
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                disabled={page === 0}
                className="px-3 py-1.5 text-xs font-medium text-slate-600 border border-slate-200 rounded-md disabled:opacity-40 hover:bg-slate-50"
              >
                Previous
              </button>
              <button
                onClick={() => setPage((p) => Math.min(Math.ceil(filtered.length / pageSize) - 1, p + 1))}
                disabled={(page + 1) * pageSize >= filtered.length}
                className="px-3 py-1.5 text-xs font-medium text-slate-600 border border-slate-200 rounded-md disabled:opacity-40 hover:bg-slate-50"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}