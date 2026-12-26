import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useParams, useNavigate, Link } from "react-router-dom";
import { StatusBadge } from "@/components/StatusBadge";
import { formatCurrency, formatDate, formatDateTime, INVOICE_TYPE_LABELS, VAT_TREATMENT_LABELS } from "@/lib/format";
import { generatePINTAEXml, generateInvoiceHTML } from "@/lib/pintAeGenerator";
import { useToast } from "@/components/ui/use-toast";
import {
  ArrowLeft, FileText, Code2, Eye, History, Send, CheckCircle2, XCircle, Download, RefreshCw,
} from "lucide-react";

export default function InvoiceDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState("overview");

  const { data: invoice } = useQuery({
    queryKey: ["invoice", id],
    queryFn: async () => base44.entities.Invoice.get(id),
  });

  const { data: lines = [] } = useQuery({
    queryKey: ["invoice-lines", id],
    queryFn: async () => base44.entities.InvoiceLine.filter({ invoice_id: id }),
  });

  const { data: events = [] } = useQuery({
    queryKey: ["invoice-events", id],
    queryFn: async () => base44.entities.LifecycleEvent.filter({ invoice_id: id }, "-created_date", 50),
  });

  const { data: validations = [] } = useQuery({
    queryKey: ["invoice-validations", id],
    queryFn: async () => base44.entities.ValidationResult.filter({ invoice_id: id }, "-created_date", 50),
  });

  const { data: transmissions = [] } = useQuery({
    queryKey: ["invoice-transmissions", id],
    queryFn: async () => base44.entities.ASPTransmission.filter({ invoice_id: id }, "-submitted_at", 20),
  });

  const { data: legalEntity } = useQuery({
    queryKey: ["legal-entity", invoice?.legal_entity_id],
    queryFn: async () => invoice?.legal_entity_id ? base44.entities.LegalEntity.get(invoice.legal_entity_id) : null,
    enabled: !!invoice?.legal_entity_id,
  });

  const { data: buyer } = useQuery({
    queryKey: ["invoice-buyer", invoice?.buyer_id],
    queryFn: async () => invoice?.buyer_id ? base44.entities.BusinessPartner.get(invoice.buyer_id) : null,
    enabled: !!invoice?.buyer_id,
  });

  const handleApprove = async () => {
    try {
      await base44.entities.Invoice.update(id, { status: "approved" });
      const me = await base44.auth.me();
      await base44.entities.LifecycleEvent.create({
        invoice_id: id,
        event_type: "approved",
        from_state: invoice.status,
        to_state: "approved",
        actor: me.full_name || me.email,
        notes: "Invoice approved",
      });
      queryClient.invalidateQueries(["invoice", id]);
      queryClient.invalidateQueries(["invoices-list"]);
      queryClient.invalidateQueries(["dashboard-invoices"]);
      toast({ title: "Invoice approved", description: "Ready for ASP transmission." });
    } catch (e) {
      toast({ title: "Error", description: e.message, variant: "destructive" });
    }
  };

  const handleReject = async () => {
    const reason = prompt("Reason for rejection:");
    if (!reason) return;
    try {
      await base44.entities.Invoice.update(id, { status: "rejected" });
      const me = await base44.auth.me();
      await base44.entities.LifecycleEvent.create({
        invoice_id: id,
        event_type: "rejected",
        from_state: invoice.status,
        to_state: "rejected",
        actor: me.full_name || me.email,
        notes: reason,
      });
      queryClient.invalidateQueries(["invoice", id]);
      queryClient.invalidateQueries(["invoices-list"]);
      toast({ title: "Invoice rejected", description: reason });
    } catch (e) {
      toast({ title: "Error", description: e.message, variant: "destructive" });
    }
  };

  const handleTransmit = async () => {
    try {
      const res = await base44.functions.invoke("aspAdapter", {
        action: "submit",
        invoice_id: id,
        invoice_number: invoice.invoice_number,
        idempotency_key: `inv-${id}-${Date.now()}`,
      });
      const data = res.data || res;
      if (data.success) {
        await base44.entities.Invoice.update(id, { status: "sent_to_asp" });
        const me = await base44.auth.me();
        await base44.entities.LifecycleEvent.create({
          invoice_id: id,
          event_type: "sent_to_asp",
          from_state: "approved",
          to_state: "sent_to_asp",
          actor: me.full_name || me.email,
          notes: `Submitted to ASP: ${data.asp_reference_id}`,
        });
        queryClient.invalidateQueries(["invoice", id]);
        queryClient.invalidateQueries(["invoice-transmissions", id]);
        queryClient.invalidateQueries(["dashboard-transmissions"]);
        toast({ title: "Transmitted to ASP", description: `Reference: ${data.asp_reference_id}` });
      } else {
        toast({ title: "Transmission failed", description: data.message, variant: "destructive" });
      }
    } catch (e) {
      toast({ title: "Error", description: e.message, variant: "destructive" });
    }
  };

  const handlePollStatus = async () => {
    try {
      const latest = transmissions[0];
      if (!latest) return;
      const res = await base44.functions.invoke("aspAdapter", {
        action: "poll_status",
        transmission_id: latest.id,
      });
      const data = res.data || res;
      queryClient.invalidateQueries(["invoice-transmissions", id]);
      queryClient.invalidateQueries(["invoice", id]);
      toast({ title: "Status updated", description: `Current: ${data.status}` });
    } catch (e) {
      toast({ title: "Error", description: e.message, variant: "destructive" });
    }
  };

  const xml = invoice ? generatePINTAEXml(invoice, lines, legalEntity, buyer) : "";
  const html = invoice ? generateInvoiceHTML(invoice, lines, legalEntity) : "";

  const downloadXml = () => {
    const blob = new Blob([xml], { type: "application/xml" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${invoice.invoice_number}.xml`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const openHtml = () => {
    const w = window.open("", "_blank");
    if (w) {
      w.document.write(html);
      w.document.close();
    }
  };

  if (!invoice) {
    return (
      <div className="flex items-center justify-center h-96">
        <div className="w-8 h-8 border-4 border-slate-200 border-t-slate-800 rounded-full animate-spin" />
      </div>
    );
  }

  const tabs = [
    { id: "overview", label: "Overview", icon: FileText },
    { id: "xml", label: "PINT AE XML", icon: Code2 },
    { id: "render", label: "Rendered", icon: Eye },
    { id: "validations", label: "Validations", icon: CheckCircle2 },
    { id: "lifecycle", label: "Audit Trail", icon: History },
    { id: "transmissions", label: "Transmissions", icon: Send },
  ];

  return (
    <div className="space-y-5 max-w-[1200px]">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate(-1)} className="p-2 rounded-lg hover:bg-slate-100 text-slate-500">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-bold text-slate-900">{invoice.invoice_number}</h1>
              <StatusBadge status={invoice.status} />
            </div>
            <p className="text-sm text-slate-500 mt-0.5">{INVOICE_TYPE_LABELS[invoice.invoice_type_code]} · {formatDate(invoice.issue_date)}</p>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {invoice.status === "draft" || invoice.status === "validation_failed" ? (
            <Link to={`/invoices/${id}/edit`} className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50">
              Edit
            </Link>
          ) : null}
          {invoice.status === "pending_approval" && (
            <>
              <button onClick={handleReject} className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100">
                <XCircle className="w-4 h-4" /> Reject
              </button>
              <button onClick={handleApprove} className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-700">
                <CheckCircle2 className="w-4 h-4" /> Approve
              </button>
            </>
          )}
          {invoice.status === "approved" && (
            <button onClick={handleTransmit} className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700">
              <Send className="w-4 h-4" /> Transmit to ASP
            </button>
          )}
          {invoice.status === "sent_to_asp" && (
            <button onClick={handlePollStatus} className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50">
              <RefreshCw className="w-4 h-4" /> Poll Status
            </button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="border-b border-slate-200 flex gap-1 overflow-x-auto">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
              tab === t.id ? "border-slate-900 text-slate-900" : "border-transparent text-slate-500 hover:text-slate-700"
            }`}
          >
            <t.icon className="w-4 h-4" /> {t.label}
            {t.id === "validations" && validations.length > 0 && (
              <span className="ml-1 px-1.5 py-0.5 text-[10px] bg-red-100 text-red-700 rounded-full">{validations.length}</span>
            )}
            {t.id === "transmissions" && transmissions.length > 0 && (
              <span className="ml-1 px-1.5 py-0.5 text-[10px] bg-indigo-100 text-indigo-700 rounded-full">{transmissions.length}</span>
            )}
          </button>
        ))}
      </div>

      {/* Tab content */}
      {tab === "overview" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 space-y-5">
            <div className="bg-white rounded-xl border border-slate-200 p-5">
              <h3 className="text-sm font-semibold text-slate-900 mb-4">Line Items</h3>
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left border-b border-slate-200">
                    <th className="py-2 text-xs font-medium text-slate-500">Description</th>
                    <th className="py-2 text-xs font-medium text-slate-500 text-right">Qty</th>
                    <th className="py-2 text-xs font-medium text-slate-500 text-right">Unit Price</th>
                    <th className="py-2 text-xs font-medium text-slate-500 text-right">Net</th>
                    <th className="py-2 text-xs font-medium text-slate-500 text-right">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {lines.map((l, i) => (
                    <tr key={i} className="border-b border-slate-50">
                      <td className="py-2.5 text-slate-800">{l.description}</td>
                      <td className="py-2.5 text-right tabular-nums">{l.quantity}</td>
                      <td className="py-2.5 text-right tabular-nums">{formatCurrency(l.unit_price, invoice.currency)}</td>
                      <td className="py-2.5 text-right tabular-nums">{formatCurrency(l.line_net, invoice.currency)}</td>
                      <td className="py-2.5 text-right tabular-nums font-medium">{formatCurrency(l.line_total, invoice.currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <div className="space-y-5">
            <div className="bg-white rounded-xl border border-slate-200 p-5">
              <h3 className="text-sm font-semibold text-slate-900 mb-3">Totals</h3>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between"><span className="text-slate-500">Subtotal</span><span className="tabular-nums">{formatCurrency(invoice.line_extension, invoice.currency)}</span></div>
                <div className="flex justify-between"><span className="text-slate-500">VAT</span><span className="tabular-nums">{formatCurrency(invoice.tax_amount, invoice.currency)}</span></div>
                <div className="flex justify-between border-t border-slate-200 pt-2 font-semibold"><span>Total Payable</span><span className="tabular-nums">{formatCurrency(invoice.payable_amount, invoice.currency)}</span></div>
              </div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-2 text-sm">
              <h3 className="text-sm font-semibold text-slate-900 mb-2">Details</h3>
              <div className="flex justify-between"><span className="text-slate-500">Supplier TRN</span><span className="font-mono text-xs">{invoice.supplier_trn || "—"}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Buyer TRN</span><span className="font-mono text-xs">{invoice.buyer_trn || "—"}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">VAT Treatment</span><span className="text-xs">{VAT_TREATMENT_LABELS[invoice.vat_treatment] || invoice.vat_treatment}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Place of Supply</span><span className="text-xs">{invoice.place_of_supply}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Category</span><span className="text-xs">{invoice.transaction_category}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Free Zone</span><span className="text-xs">{invoice.free_zone_indicator ? "Yes" : "No"}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">PINT AE Version</span><span className="font-mono text-xs">{invoice.pint_ae_version || "1.0"}</span></div>
            </div>
          </div>
        </div>
      )}

      {tab === "xml" && (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">PINT AE XML (UBL 2.1)</h3>
            <button onClick={downloadXml} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200">
              <Download className="w-3.5 h-3.5" /> Download XML
            </button>
          </div>
          <pre className="p-5 text-xs font-mono text-slate-700 overflow-x-auto max-h-[600px] overflow-y-auto bg-slate-50">{xml}</pre>
        </div>
      )}

      {tab === "render" && (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">Human-Readable Rendering</h3>
            <button onClick={openHtml} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200">
              <Eye className="w-3.5 h-3.5" /> Open Full View
            </button>
          </div>
          <div className="p-5 overflow-x-auto">
            <div dangerouslySetInnerHTML={{ __html: html.replace("<!DOCTYPE html>", "").replace(/<\/?html>|<\/?head>|<\/?body>|<meta[^>]*>|<title>[^<]*<\/title>|<style>[\s\S]*?<\/style>/g, "") }} />
          </div>
        </div>
      )}

      {tab === "validations" && (
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          {validations.length === 0 ? (
            <div className="flex items-center gap-2 py-8 text-sm text-emerald-600">
              <CheckCircle2 className="w-5 h-5" /> No validation issues — this invoice passes all PINT AE checks.
            </div>
          ) : (
            <div className="space-y-2">
              {validations.map((v, i) => (
                <div key={i} className={`flex items-start gap-3 p-3 rounded-lg ${v.severity === "error" ? "bg-red-50" : "bg-amber-50"}`}>
                  <div className={`w-2 h-2 rounded-full mt-1.5 ${v.severity === "error" ? "bg-red-500" : "bg-amber-500"}`} />
                  <div className="flex-1">
                    <p className="text-sm text-slate-800">{v.message}</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">Rule {v.rule_id} · Field: {v.field_reference} · {v.severity} · {formatDateTime(v.timestamp)}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === "lifecycle" && (
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-4">Audit Trail (Immutable)</h3>
          {events.length === 0 ? (
            <p className="text-sm text-slate-400 py-4">No lifecycle events recorded.</p>
          ) : (
            <div className="relative space-y-4 before:absolute before:left-[7px] before:top-2 before:bottom-2 before:w-px before:bg-slate-200">
              {events.map((ev, i) => (
                <div key={i} className="relative pl-8">
                  <div className="absolute left-0 top-1.5 w-3.5 h-3.5 rounded-full bg-slate-900 ring-4 ring-white" />
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-medium text-slate-900 capitalize">{ev.event_type.replace(/_/g, " ")}</span>
                    <span className="text-[11px] text-slate-400">· {formatDateTime(ev.created_date)}</span>
                  </div>
                  <div className="flex items-center gap-2 mt-0.5 text-xs text-slate-500">
                    {ev.from_state && <span className="capitalize">{ev.from_state.replace(/_/g, " ")}</span>}
                    {ev.from_state && <span>→</span>}
                    <span className="font-medium capitalize">{ev.to_state?.replace(/_/g, " ")}</span>
                    {ev.actor && <span>· by {ev.actor}</span>}
                  </div>
                  {ev.notes && <p className="text-xs text-slate-400 mt-1 italic">"{ev.notes}"</p>}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === "transmissions" && (
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-slate-900">ASP Transmission Records</h3>
            {invoice.status === "sent_to_asp" && (
              <button onClick={handlePollStatus} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200">
                <RefreshCw className="w-3.5 h-3.5" /> Poll Status
              </button>
            )}
          </div>
          {transmissions.length === 0 ? (
            <p className="text-sm text-slate-400 py-4">No transmissions yet. Approve and transmit this invoice to the ASP.</p>
          ) : (
            <div className="space-y-3">
              {transmissions.map((t, i) => (
                <div key={i} className="border border-slate-200 rounded-lg p-4">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <span className={`px-2 py-0.5 text-xs font-medium rounded ${t.direction === "outbound" ? "bg-indigo-100 text-indigo-700" : "bg-purple-100 text-purple-700"}`}>
                        {t.direction}
                      </span>
                      <span className="text-sm font-medium text-slate-900">{t.status?.replace(/_/g, " ")}</span>
                    </div>
                    <span className="text-xs text-slate-400">{formatDateTime(t.submitted_at)}</span>
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs">
                    <div><span className="text-slate-400">ASP Ref:</span> <span className="font-mono">{t.asp_reference_id || "—"}</span></div>
                    <div><span className="text-slate-400">Peppol Msg ID:</span> <span className="font-mono">{t.peppol_message_id || "—"}</span></div>
                    <div><span className="text-slate-400">FTA Status:</span> {t.fta_status || "—"}</div>
                    <div><span className="text-slate-400">Retries:</span> {t.retry_count || 0}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}