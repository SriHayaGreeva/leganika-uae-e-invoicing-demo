import React, { useState, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { StatusBadge } from "@/components/StatusBadge";
import { formatCurrency, formatDate } from "@/lib/format";
import { runValidation, summaryStats } from "@/lib/validation";
import { Link } from "react-router-dom";
import { ShieldCheck, AlertTriangle, CheckCircle2, RefreshCw, ChevronRight, Filter, Loader2, Layers, ListChecks } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";

export default function Validation() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState("all");
  const [selected, setSelected] = useState(new Set());
  const [bulkRunning, setBulkRunning] = useState(false);
  const [bulkProgress, setBulkProgress] = useState({ done: 0, total: 0, errors: 0, passed: 0 });

  const { data: invoices = [], isLoading } = useQuery({
    queryKey: ["val-invoices"],
    queryFn: async () => base44.entities.Invoice.list("-issue_date", 200),
  });

  const { data: allLines = [] } = useQuery({
    queryKey: ["val-lines"],
    queryFn: async () => {
      const lines = [];
      for (const inv of invoices.slice(0, 200)) {
        const l = await base44.entities.InvoiceLine.filter({ invoice_id: inv.id });
        lines.push(...l);
      }
      return lines;
    },
    enabled: invoices.length > 0,
  });

  const validationMap = useMemo(() => {
    const map = {};
    for (const inv of invoices) {
      const invLines = allLines.filter((l) => l.invoice_id === inv.id);
      const result = runValidation(inv, invLines);
      map[inv.id] = { results: result.results, stats: summaryStats(result.results) };
    }
    return map;
  }, [invoices, allLines]);

  const filtered = useMemo(() => {
    if (filter === "all") return invoices;
    if (filter === "errors") return invoices.filter((i) => (validationMap[i.id]?.stats.errors || 0) > 0);
    if (filter === "warnings") return invoices.filter((i) => (validationMap[i.id]?.stats.warnings || 0) > 0 && (validationMap[i.id]?.stats.errors || 0) === 0);
    if (filter === "passed") return invoices.filter((i) => (validationMap[i.id]?.stats.total || 0) === 0);
    return invoices;
  }, [invoices, validationMap, filter]);

  const stats = useMemo(() => {
    const withErrors = invoices.filter((i) => (validationMap[i.id]?.stats.errors || 0) > 0).length;
    const withWarnings = invoices.filter((i) => (validationMap[i.id]?.stats.warnings || 0) > 0 && (validationMap[i.id]?.stats.errors || 0) === 0).length;
    const passed = invoices.filter((i) => (validationMap[i.id]?.stats.total || 0) === 0).length;
    return { withErrors, withWarnings, passed, total: invoices.length };
  }, [invoices, validationMap]);

  // Persist validation results for a single invoice and update its status.
  // Shared by single revalidate and bulk validation.
  const persistValidation = async (inv, invLines) => {
    const result = runValidation(inv, invLines);
    await base44.entities.ValidationResult.deleteMany({ invoice_id: inv.id });
    if (result.results.length > 0) {
      await base44.entities.ValidationResult.bulkCreate(
        result.results.map((r) => ({
          invoice_id: inv.id,
          rule_id: r.rule_id,
          severity: r.severity,
          message: r.message,
          field_reference: r.field_reference,
          version: r.version,
          timestamp: new Date().toISOString(),
        }))
      );
    }
    const newStatus = result.results.some((r) => r.severity === "error") ? "validation_failed" : "draft";
    if (inv.status === "draft" || inv.status === "validation_failed") {
      await base44.entities.Invoice.update(inv.id, { status: newStatus });
    }
    await base44.entities.LifecycleEvent.create({
      invoice_id: inv.id,
      event_type: "validated",
      from_state: inv.status,
      to_state: newStatus,
      actor: "current_user",
      notes: `Revalidated: ${result.results.length} issue(s) found`,
    });
    return { result, newStatus };
  };

  const handleRevalidate = async (invoiceId) => {
    const inv = invoices.find((i) => i.id === invoiceId);
    if (!inv) return;
    const invLines = allLines.filter((l) => l.invoice_id === invoiceId);
    try {
      const { result } = await persistValidation(inv, invLines);
      queryClient.invalidateQueries(["val-invoices"]);
      queryClient.invalidateQueries(["invoices-list"]);
      toast({ title: "Validation complete", description: `${result.results.length} issue(s) found for ${inv.invoice_number}` });
    } catch (e) {
      toast({ title: "Error", description: e.message, variant: "destructive" });
    }
  };

  const toggleSelect = (id) => {
    setSelected((s) => {
      const next = new Set(s);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    const visibleIds = filtered.slice(0, 50).map((i) => i.id);
    const allSelected = visibleIds.every((id) => selected.has(id));
    setSelected((s) => {
      const next = new Set(s);
      if (allSelected) visibleIds.forEach((id) => next.delete(id));
      else visibleIds.forEach((id) => next.add(id));
      return next;
    });
  };

  const handleBulkValidate = async (scope = "selected") => {
    const targets =
      scope === "all" ? invoices : invoices.filter((i) => selected.has(i.id));
    if (targets.length === 0) {
      toast({ title: "No invoices selected", description: "Select invoices or use Validate All", variant: "destructive" });
      return;
    }
    setBulkRunning(true);
    setBulkProgress({ done: 0, total: targets.length, errors: 0, passed: 0 });
    let errors = 0, passed = 0, failedOps = 0;
    for (let i = 0; i < targets.length; i++) {
      const inv = targets[i];
      const invLines = allLines.filter((l) => l.invoice_id === inv.id);
      try {
        const { result } = await persistValidation(inv, invLines);
        if (result.results.some((r) => r.severity === "error")) errors++;
        else passed++;
      } catch (e) {
        failedOps++;
      }
      setBulkProgress({ done: i + 1, total: targets.length, errors, passed });
    }
    setBulkRunning(false);
    setSelected(new Set());
    queryClient.invalidateQueries(["val-invoices"]);
    queryClient.invalidateQueries(["invoices-list"]);
    queryClient.invalidateQueries(["dashboard-invoices"]);
    toast({
      title: "Bulk validation complete",
      description: `${targets.length} processed · ${passed} passed · ${errors} with errors${failedOps ? ` · ${failedOps} failed` : ""}`,
    });
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Validation Center</h1>
        <p className="text-sm text-slate-500 mt-1">Run PINT AE compliance checks across all invoices and review issues by field</p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center gap-2 text-slate-500"><ShieldCheck className="w-4 h-4" /><span className="text-xs font-medium uppercase">Total</span></div>
          <p className="text-2xl font-bold text-slate-900 mt-1">{stats.total}</p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center gap-2 text-red-500"><AlertTriangle className="w-4 h-4" /><span className="text-xs font-medium uppercase">With Errors</span></div>
          <p className="text-2xl font-bold text-red-600 mt-1">{stats.withErrors}</p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center gap-2 text-amber-500"><AlertTriangle className="w-4 h-4" /><span className="text-xs font-medium uppercase">Warnings Only</span></div>
          <p className="text-2xl font-bold text-amber-600 mt-1">{stats.withWarnings}</p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="flex items-center gap-2 text-emerald-500"><CheckCircle2 className="w-4 h-4" /><span className="text-xs font-medium uppercase">Passed</span></div>
          <p className="text-2xl font-bold text-emerald-600 mt-1">{stats.passed}</p>
        </div>
      </div>

      {/* Filter */}
      <div className="flex items-center gap-2 flex-wrap">
        <Filter className="w-4 h-4 text-slate-400" />
        {[
          { v: "all", l: "All" },
          { v: "errors", l: "With Errors" },
          { v: "warnings", l: "Warnings Only" },
          { v: "passed", l: "Passed" },
        ].map((f) => (
          <button key={f.v} onClick={() => setFilter(f.v)}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${filter === f.v ? "bg-slate-900 text-white" : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"}`}>
            {f.l}
          </button>
        ))}
      </div>

      {/* Bulk action bar */}
      <div className="flex items-center justify-between flex-wrap gap-3 bg-white border border-slate-200 rounded-xl px-4 py-3">
        <div className="flex items-center gap-3 text-sm">
          <Layers className="w-4 h-4 text-slate-400" />
          <span className="text-slate-700">
            <span className="font-semibold">{selected.size}</span> selected
            {bulkRunning && (
              <span className="ml-3 text-slate-500">
                <Loader2 className="w-3.5 h-3.5 animate-spin inline mr-1" />
                Validating {bulkProgress.done}/{bulkProgress.total}
                {bulkProgress.done > 0 && (
                  <span className="ml-2 text-xs">
                    · <span className="text-emerald-600">{bulkProgress.passed} passed</span>
                    {bulkProgress.errors > 0 && <span className="text-red-600"> · {bulkProgress.errors} with errors</span>}
                  </span>
                )}
              </span>
            )}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => handleBulkValidate("all")}
            disabled={bulkRunning || invoices.length === 0}
            className="inline-flex items-center gap-2 px-3 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className="w-4 h-4" /> Validate All
          </button>
          <button
            onClick={() => handleBulkValidate("selected")}
            disabled={bulkRunning || selected.size === 0}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50"
          >
            {bulkRunning ? <Loader2 className="w-4 h-4 animate-spin" /> : <ListChecks className="w-4 h-4" />}
            Validate Selected
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        {isLoading ? (
          <div className="flex items-center justify-center h-64"><div className="w-8 h-8 border-4 border-slate-200 border-t-slate-800 rounded-full animate-spin" /></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 text-left border-b border-slate-200">
                  <th className="px-4 py-3 w-10">
                    <input
                      type="checkbox"
                      checked={filtered.slice(0, 50).length > 0 && filtered.slice(0, 50).every((i) => selected.has(i.id))}
                      onChange={toggleSelectAll}
                      disabled={bulkRunning}
                      className="w-4 h-4 rounded border-slate-300"
                    />
                  </th>
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">Invoice</th>
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">Issue Date</th>
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase text-right">Amount</th>
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">Status</th>
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase text-center">Validation</th>
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 ? (
                  <tr><td colSpan={7} className="px-4 py-12 text-center text-slate-400">No invoices match this filter</td></tr>
                ) : (
                  filtered.slice(0, 50).map((inv) => {
                    const v = validationMap[inv.id] || { results: [], stats: { errors: 0, warnings: 0, total: 0, passed: true } };
                    return (
                      <tr key={inv.id} className={`border-t border-slate-100 hover:bg-slate-50 ${selected.has(inv.id) ? "bg-indigo-50/40" : ""}`}>
                        <td className="px-4 py-3">
                          <input
                            type="checkbox"
                            checked={selected.has(inv.id)}
                            onChange={() => toggleSelect(inv.id)}
                            disabled={bulkRunning}
                            className="w-4 h-4 rounded border-slate-300"
                          />
                        </td>
                        <td className="px-4 py-3">
                          <Link to={`/invoices/${inv.id}`} className="font-medium text-slate-900 hover:text-indigo-600">{inv.invoice_number}</Link>
                        </td>
                        <td className="px-4 py-3 text-slate-600">{formatDate(inv.issue_date)}</td>
                        <td className="px-4 py-3 text-right tabular-nums">{formatCurrency(inv.payable_amount, inv.currency)}</td>
                        <td className="px-4 py-3"><StatusBadge status={inv.status} /></td>
                        <td className="px-4 py-3 text-center">
                          {v.stats.errors > 0 ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium bg-red-50 text-red-700 rounded-full">
                              <AlertTriangle className="w-3 h-3" /> {v.stats.errors} error(s)
                            </span>
                          ) : v.stats.warnings > 0 ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium bg-amber-50 text-amber-700 rounded-full">
                              <AlertTriangle className="w-3 h-3" /> {v.stats.warnings} warning(s)
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium bg-emerald-50 text-emerald-700 rounded-full">
                              <CheckCircle2 className="w-3 h-3" /> Passed
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <button onClick={() => handleRevalidate(inv.id)} className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-md" title="Revalidate">
                              <RefreshCw className="w-4 h-4" />
                            </button>
                            <Link to={`/invoices/${inv.id}`} className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-md">
                              <ChevronRight className="w-4 h-4" />
                            </Link>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}