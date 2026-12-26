import React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Link } from "react-router-dom";
import { StatusBadge } from "@/components/StatusBadge";
import { formatCurrency, formatDate } from "@/lib/format";
import { CheckCircle2, XCircle, Clock, ArrowRight } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";

export default function Approvals() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: pending = [], isLoading } = useQuery({
    queryKey: ["pending-approvals"],
    queryFn: async () => base44.entities.Invoice.filter({ status: "pending_approval" }, "-issue_date", 100),
  });

  const handleApprove = async (id, inv) => {
    try {
      await base44.entities.Invoice.update(id, { status: "approved" });
      const me = await base44.auth.me();
      await base44.entities.LifecycleEvent.create({
        invoice_id: id, event_type: "approved", from_state: "pending_approval", to_state: "approved",
        actor: me.full_name || me.email, notes: "Approved via approvals queue",
      });
      queryClient.invalidateQueries(["pending-approvals"]);
      queryClient.invalidateQueries(["invoices-list"]);
      queryClient.invalidateQueries(["dashboard-invoices"]);
      toast({ title: "Approved", description: `${inv.invoice_number} is ready for ASP transmission.` });
    } catch (e) {
      toast({ title: "Error", description: e.message, variant: "destructive" });
    }
  };

  const handleReject = async (id, inv) => {
    const reason = prompt("Reason for rejection:");
    if (!reason) return;
    try {
      await base44.entities.Invoice.update(id, { status: "rejected" });
      const me = await base44.auth.me();
      await base44.entities.LifecycleEvent.create({
        invoice_id: id, event_type: "rejected", from_state: "pending_approval", to_state: "rejected",
        actor: me.full_name || me.email, notes: reason,
      });
      queryClient.invalidateQueries(["pending-approvals"]);
      queryClient.invalidateQueries(["invoices-list"]);
      toast({ title: "Rejected", description: `${inv.invoice_number} rejected: ${reason}` });
    } catch (e) {
      toast({ title: "Error", description: e.message, variant: "destructive" });
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Approval Queue</h1>
          <p className="text-sm text-slate-500 mt-1">Review and approve invoices submitted for compliance clearance</p>
        </div>
        <div className="flex items-center gap-2 text-sm">
          <div className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-50 text-amber-700 rounded-lg font-medium">
            <Clock className="w-4 h-4" /> {pending.length} pending
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        {isLoading ? (
          <div className="flex items-center justify-center h-64"><div className="w-8 h-8 border-4 border-slate-200 border-t-slate-800 rounded-full animate-spin" /></div>
        ) : pending.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <CheckCircle2 className="w-12 h-12 text-emerald-300 mb-3" />
            <p className="text-sm font-medium text-slate-600">No invoices pending approval</p>
            <p className="text-xs text-slate-400 mt-1">All submitted invoices have been reviewed</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {pending.map((inv) => (
              <div key={inv.id} className="p-5 hover:bg-slate-50 transition-colors">
                <div className="flex items-start justify-between gap-4 flex-wrap">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-3 flex-wrap">
                      <Link to={`/invoices/${inv.id}`} className="text-base font-semibold text-slate-900 hover:text-indigo-600">{inv.invoice_number}</Link>
                      <StatusBadge status={inv.status} />
                      {inv.self_billed && <span className="text-[10px] px-1.5 py-0.5 bg-amber-100 text-amber-700 rounded">Self-billed</span>}
                    </div>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-3 text-sm">
                      <div>
                        <p className="text-[10px] text-slate-400 uppercase">Issue Date</p>
                        <p className="text-slate-700">{formatDate(inv.issue_date)}</p>
                      </div>
                      <div>
                        <p className="text-[10px] text-slate-400 uppercase">Supplier TRN</p>
                        <p className="font-mono text-xs text-slate-700">{inv.supplier_trn || "—"}</p>
                      </div>
                      <div>
                        <p className="text-[10px] text-slate-400 uppercase">Buyer TRN</p>
                        <p className="font-mono text-xs text-slate-700">{inv.buyer_trn || "—"}</p>
                      </div>
                      <div>
                        <p className="text-[10px] text-slate-400 uppercase">VAT Treatment</p>
                        <p className="text-xs text-slate-700 capitalize">{(inv.vat_treatment || "").replace(/_/g, " ")}</p>
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    <p className="text-xl font-bold tabular-nums text-slate-900">{formatCurrency(inv.payable_amount, inv.currency)}</p>
                    <div className="flex items-center gap-2">
                      <button onClick={() => handleReject(inv.id, inv)} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100 transition-colors">
                        <XCircle className="w-3.5 h-3.5" /> Reject
                      </button>
                      <button onClick={() => handleApprove(inv.id, inv)} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 transition-colors">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                      </button>
                      <Link to={`/invoices/${inv.id}`} className="inline-flex items-center gap-1 px-2 py-1.5 text-xs text-slate-400 hover:text-slate-600">
                        Details <ArrowRight className="w-3 h-3" />
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}