import React, { useState, useEffect, useMemo, useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useNavigate, useParams } from "react-router-dom";
import { useToast } from "@/components/ui/use-toast";
import { calculateLine, calculateTotals, runValidation, summaryStats } from "@/lib/validation";
import { formatCurrency, INVOICE_TYPE_LABELS, VAT_TREATMENT_LABELS, TRANSACTION_CATEGORY_LABELS, EMIRATES } from "@/lib/format";
import {
  Plus, Trash2, AlertTriangle, CheckCircle2, Save, Send, ArrowLeft,
  ShieldCheck, X, Info,
} from "lucide-react";

const VAT_CATEGORIES = [
  { code: "S", label: "S — Standard Rated", rate: 5 },
  { code: "Z", label: "Z — Zero Rated", rate: 0 },
  { code: "E", label: "E — Exempt", rate: 0 },
  { code: "O", label: "O — Out of Scope", rate: 0 },
  { code: "K", label: "K — Reverse Charge", rate: 0 },
  { code: "AE", label: "AE — Not Applicable", rate: 0 },
];

const UNIT_CODES = [
  { code: "C62", label: "C62 — Unit (one)" },
  { code: "EA", label: "EA — Each" },
  { code: "KGM", label: "KGM — Kilogram" },
  { code: "LTR", label: "LTR — Litre" },
  { code: "MTR", label: "MTR — Metre" },
  { code: "HUR", label: "HUR — Hour" },
  { code: "DAY", label: "DAY — Day" },
  { code: "MON", label: "MON — Month" },
];

export default function InvoiceCreate() {
  const { id } = useParams();
  const isEdit = !!id;
  const navigate = useNavigate();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: legalEntities = [] } = useQuery({
    queryKey: ["legal-entities"],
    queryFn: async () => base44.entities.LegalEntity.filter({ active: true }),
  });

  const { data: partners = [] } = useQuery({
    queryKey: ["partners"],
    queryFn: async () => base44.entities.BusinessPartner.filter({ active: true }),
  });

  const { data: existing } = useQuery({
    queryKey: ["invoice", id],
    queryFn: async () => base44.entities.Invoice.get(id),
    enabled: isEdit,
  });

  const { data: existingLines = [] } = useQuery({
    queryKey: ["invoice-lines", id],
    queryFn: async () => base44.entities.InvoiceLine.filter({ invoice_id: id }),
    enabled: isEdit,
  });

  const [form, setForm] = useState({
    invoice_number: "",
    invoice_type_code: "380",
    issue_date: new Date().toISOString().split("T")[0],
    supply_date: "",
    due_date: "",
    currency: "AED",
    legal_entity_id: "",
    buyer_id: "",
    supplier_trn: "",
    supplier_peppol_id: "",
    buyer_trn: "",
    buyer_peppol_id: "",
    place_of_supply: "Dubai",
    free_zone_indicator: false,
    vat_treatment: "standard",
    document_reference: "",
    payment_terms: "",
    transaction_category: "B2B",
    self_billed: false,
    third_party_issuance: false,
    notes: "",
  });

  const [lines, setLines] = useState([
    { description: "", quantity: 1, unit: "C62", unit_price: 0, vat_category: "S", vat_rate: 5 },
  ]);

  const [showValidation, setShowValidation] = useState(false);

  useEffect(() => {
    if (existing) {
      setForm((f) => ({ ...f, ...existing }));
    }
  }, [existing]);

  useEffect(() => {
    if (existingLines.length > 0) {
      setLines(existingLines.map((l) => ({
        id: l.id,
        description: l.description || "",
        quantity: l.quantity || 1,
        unit: l.unit || "C62",
        unit_price: l.unit_price || 0,
        vat_category: l.vat_category || "S",
        vat_rate: l.vat_rate ?? 5,
        line_net: l.line_net,
        vat_amount: l.vat_amount,
        line_total: l.line_total,
      })));
    }
  }, [existingLines]);

  // Auto-fill entity TRN
  useEffect(() => {
    if (form.legal_entity_id) {
      const entity = legalEntities.find((e) => e.id === form.legal_entity_id);
      if (entity) {
        setForm((f) => ({
          ...f,
          supplier_trn: entity.trn,
          supplier_peppol_id: entity.peppol_id || "",
        }));
      }
    }
  }, [form.legal_entity_id, legalEntities]);

  // Auto-fill buyer TRN
  useEffect(() => {
    if (form.buyer_id) {
      const partner = partners.find((p) => p.id === form.buyer_id);
      if (partner) {
        setForm((f) => ({
          ...f,
          buyer_trn: partner.trn || "",
          buyer_peppol_id: partner.peppol_id || "",
        }));
      }
    }
  }, [form.buyer_id, partners]);

  const computed = useMemo(() => calculateTotals(lines), [lines]);

  const validationData = useMemo(() => {
    const totals = {
      line_extension: computed.line_extension,
      tax_exclusive_amount: computed.tax_exclusive_amount,
      tax_amount: computed.tax_amount,
      tax_inclusive_amount: computed.tax_inclusive_amount,
      payable_amount: computed.payable_amount,
    };
    return runValidation({ ...form, ...totals }, computed.lines);
  }, [form, computed]);

  const stats = summaryStats(validationData.results);

  const updateLine = useCallback((idx, field, value) => {
    setLines((prev) => {
      const next = [...prev];
      next[idx] = { ...next[idx], [field]: value };
      if (field === "vat_category") {
        const cat = VAT_CATEGORIES.find((c) => c.code === value);
        if (cat) next[idx].vat_rate = cat.rate;
      }
      next[idx] = calculateLine(next[idx]);
      return next;
    });
  }, []);

  const addLine = () => {
    setLines((prev) => [...prev, { description: "", quantity: 1, unit: "C62", unit_price: 0, vat_category: "S", vat_rate: 5 }]);
  };

  const removeLine = (idx) => {
    setLines((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSave = async (submitForApproval = false) => {
    if (submitForApproval && stats.errors > 0) {
      setShowValidation(true);
      toast({ title: "Cannot submit", description: `${stats.errors} validation error(s) must be fixed first.`, variant: "destructive" });
      return;
    }

    const totals = {
      line_extension: computed.line_extension,
      tax_exclusive_amount: computed.tax_exclusive_amount,
      tax_amount: computed.tax_amount,
      tax_inclusive_amount: computed.tax_inclusive_amount,
      payable_amount: computed.payable_amount,
    };

    const payload = { ...form, ...totals, pint_ae_version: "1.0" };
    const newStatus = submitForApproval ? "pending_approval" : (stats.errors > 0 ? "validation_failed" : "draft");

    try {
      let invoiceId = id;
      if (isEdit) {
        await base44.entities.Invoice.update(id, { ...payload, status: newStatus });
      } else {
        const created = await base44.entities.Invoice.create({ ...payload, status: "draft" });
        invoiceId = created.id;
      }

      // Save lines
      for (const line of lines) {
        const lineData = { ...line, invoice_id: invoiceId, line_number: lines.indexOf(line) + 1 };
        if (line.id) {
          await base44.entities.InvoiceLine.update(line.id, lineData);
        } else {
          await base44.entities.InvoiceLine.create(lineData);
        }
      }

      // Log lifecycle event
      const me = await base44.auth.me();
      await base44.entities.LifecycleEvent.create({
        invoice_id: invoiceId,
        event_type: submitForApproval ? "submitted_for_approval" : "edited",
        from_state: existing?.status || "draft",
        to_state: newStatus,
        actor: me.full_name || me.email,
        notes: submitForApproval ? "Submitted for approval" : "Saved as draft",
      });

      // Save validation results
      await base44.entities.ValidationResult.deleteMany({ invoice_id: invoiceId });
      for (const r of validationData.results) {
        await base44.entities.ValidationResult.create({
          invoice_id: invoiceId,
          rule_id: r.rule_id,
          severity: r.severity,
          message: r.message,
          field_reference: r.field_reference,
          version: r.version,
          timestamp: new Date().toISOString(),
        });
      }

      queryClient.invalidateQueries(["invoices-list"]);
      queryClient.invalidateQueries(["dashboard-invoices"]);
      queryClient.invalidateQueries(["invoice", id]);

      toast({
        title: submitForApproval ? "Submitted for approval" : "Invoice saved",
        description: submitForApproval ? `${form.invoice_number} is pending approval.` : `${form.invoice_number} saved as draft.`,
      });

      navigate(`/invoices/${invoiceId}`);
    } catch (e) {
      toast({ title: "Error saving invoice", description: e.message, variant: "destructive" });
    }
  };

  const inputCls = "w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900 transition-colors";
  const labelCls = "block text-xs font-medium text-slate-600 mb-1.5";

  return (
    <div className="space-y-5 max-w-[1400px]">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate(-1)} className="p-2 rounded-lg hover:bg-slate-100 text-slate-500">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-2xl font-bold text-slate-900">{isEdit ? "Edit Invoice" : "New Invoice"}</h1>
            <p className="text-sm text-slate-500 mt-0.5">PINT AE compliant invoice with live validation</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => handleSave(false)}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
          >
            <Save className="w-4 h-4" /> Save Draft
          </button>
          <button
            onClick={() => handleSave(true)}
            disabled={stats.errors > 0}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Send className="w-4 h-4" /> Submit for Approval
          </button>
        </div>
      </div>

      {/* Validation summary bar */}
      <div className={`rounded-xl border p-4 flex items-center gap-3 ${
        stats.errors > 0 ? "bg-red-50 border-red-200" : stats.warnings > 0 ? "bg-amber-50 border-amber-200" : "bg-emerald-50 border-emerald-200"
      }`}>
        {stats.errors > 0 ? <AlertTriangle className="w-5 h-5 text-red-600" /> : stats.warnings > 0 ? <Info className="w-5 h-5 text-amber-600" /> : <CheckCircle2 className="w-5 h-5 text-emerald-600" />}
        <div className="flex-1">
          <p className={`text-sm font-medium ${stats.errors > 0 ? "text-red-800" : stats.warnings > 0 ? "text-amber-800" : "text-emerald-800"}`}>
            {stats.errors > 0 ? `${stats.errors} error(s) — must fix before submission` : stats.warnings > 0 ? `${stats.warnings} warning(s) — review recommended` : "All validation checks passed"}
          </p>
        </div>
        <button
          onClick={() => setShowValidation(!showValidation)}
          className="text-xs font-medium underline hover:no-underline"
        >
          {showValidation ? "Hide details" : "View details"}
        </button>
      </div>

      {/* Validation details panel */}
      {showValidation && (
        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-indigo-600" /> Validation Results
            </h3>
            <button onClick={() => setShowValidation(false)} className="text-slate-400 hover:text-slate-600">
              <X className="w-4 h-4" />
            </button>
          </div>
          {validationData.results.length === 0 ? (
            <div className="flex items-center gap-2 py-4 text-sm text-emerald-600">
              <CheckCircle2 className="w-4 h-4" /> No issues found — invoice passes all PINT AE checks.
            </div>
          ) : (
            <div className="space-y-1.5 max-h-64 overflow-y-auto">
              {validationData.results.map((r, i) => (
                <div key={i} className={`flex items-start gap-2.5 p-2.5 rounded-lg text-sm ${
                  r.severity === "error" ? "bg-red-50" : "bg-amber-50"
                }`}>
                  <AlertTriangle className={`w-4 h-4 mt-0.5 flex-shrink-0 ${r.severity === "error" ? "text-red-500" : "text-amber-500"}`} />
                  <div className="flex-1">
                    <p className="text-slate-800">{r.message}</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Rule <span className="font-mono">{r.rule_id}</span> · Field: <span className="font-mono">{r.field_reference}</span> · {r.severity}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Left: form fields */}
        <div className="lg:col-span-2 space-y-5">
          {/* Invoice header */}
          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <h3 className="text-sm font-semibold text-slate-900 mb-4">Invoice Header</h3>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
              <div className="col-span-1">
                <label className={labelCls}>Invoice Number *</label>
                <input value={form.invoice_number} onChange={(e) => setForm({ ...form, invoice_number: e.target.value })}
                  placeholder="INV-2026-0001" className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Document Type *</label>
                <select value={form.invoice_type_code} onChange={(e) => setForm({ ...form, invoice_type_code: e.target.value })} className={inputCls}>
                  {Object.entries(INVOICE_TYPE_LABELS).map(([code, label]) => (
                    <option key={code} value={code}>{code} — {label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelCls}>Issue Date *</label>
                <input type="date" value={form.issue_date} onChange={(e) => setForm({ ...form, issue_date: e.target.value })} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Supply Date</label>
                <input type="date" value={form.supply_date} onChange={(e) => setForm({ ...form, supply_date: e.target.value })} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Due Date</label>
                <input type="date" value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Currency *</label>
                <select value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value })} className={inputCls}>
                  <option value="AED">AED — UAE Dirham</option>
                  <option value="USD">USD — US Dollar</option>
                  <option value="EUR">EUR — Euro</option>
                  <option value="GBP">GBP — British Pound</option>
                  <option value="SAR">SAR — Saudi Riyal</option>
                </select>
              </div>
              <div>
                <label className={labelCls}>Transaction Category *</label>
                <select value={form.transaction_category} onChange={(e) => setForm({ ...form, transaction_category: e.target.value })} className={inputCls}>
                  {Object.entries(TRANSACTION_CATEGORY_LABELS).map(([code, label]) => (
                    <option key={code} value={code}>{label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelCls}>VAT Treatment *</label>
                <select value={form.vat_treatment} onChange={(e) => setForm({ ...form, vat_treatment: e.target.value })} className={inputCls}>
                  {Object.entries(VAT_TREATMENT_LABELS).map(([code, label]) => (
                    <option key={code} value={code}>{label}</option>
                  ))}
                </select>
              </div>
              {form.transaction_category === "B2C_excluded" && (
                <p className="col-span-full text-xs text-amber-600 bg-amber-50 p-2 rounded-lg">
                  B2C invoices are excluded from Peppol transmission — reported only.
                </p>
              )}
            </div>
          </div>

          {/* Parties */}
          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <h3 className="text-sm font-semibold text-slate-900 mb-4">Supplier & Buyer</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="space-y-3">
                <div>
                  <label className={labelCls}>Supplier Entity (Your company)</label>
                  <select value={form.legal_entity_id} onChange={(e) => setForm({ ...form, legal_entity_id: e.target.value })} className={inputCls}>
                    <option value="">Select entity...</option>
                    {legalEntities.map((e) => (
                      <option key={e.id} value={e.id}>{e.legal_name} — {e.trn}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelCls}>Supplier TRN *</label>
                  <input value={form.supplier_trn} onChange={(e) => setForm({ ...form, supplier_trn: e.target.value })}
                    placeholder="100000000000003" maxLength={15} className={`${inputCls} font-mono`} />
                </div>
                <div>
                  <label className={labelCls}>Supplier Peppol ID</label>
                  <input value={form.supplier_peppol_id} onChange={(e) => setForm({ ...form, supplier_peppol_id: e.target.value })} className={inputCls} />
                </div>
              </div>
              <div className="space-y-3">
                <div>
                  <label className={labelCls}>Buyer / Customer</label>
                  <select value={form.buyer_id} onChange={(e) => setForm({ ...form, buyer_id: e.target.value })} className={inputCls}>
                    <option value="">Select partner...</option>
                    {partners.map((p) => (
                      <option key={p.id} value={p.id}>{p.name} — {p.trn || "no TRN"}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelCls}>Buyer TRN *</label>
                  <input value={form.buyer_trn} onChange={(e) => setForm({ ...form, buyer_trn: e.target.value })}
                    placeholder="100000000000003" maxLength={15} className={`${inputCls} font-mono`} />
                </div>
                <div>
                  <label className={labelCls}>Buyer Peppol ID</label>
                  <input value={form.buyer_peppol_id} onChange={(e) => setForm({ ...form, buyer_peppol_id: e.target.value })} className={inputCls} />
                </div>
              </div>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mt-4 pt-4 border-t border-slate-100">
              <div>
                <label className={labelCls}>Place of Supply *</label>
                <select value={form.place_of_supply} onChange={(e) => setForm({ ...form, place_of_supply: e.target.value })} className={inputCls}>
                  {EMIRATES.map((em) => <option key={em} value={em}>{em}</option>)}
                  <option value="Outside UAE">Outside UAE</option>
                </select>
              </div>
              <div className="flex items-end">
                <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                  <input type="checkbox" checked={form.free_zone_indicator} onChange={(e) => setForm({ ...form, free_zone_indicator: e.target.checked })}
                    className="w-4 h-4 rounded border-slate-300" />
                  Free Zone Transaction
                </label>
              </div>
              <div className="flex items-end">
                <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                  <input type="checkbox" checked={form.self_billed} onChange={(e) => setForm({ ...form, self_billed: e.target.checked })}
                    className="w-4 h-4 rounded border-slate-300" />
                  Self-billed Invoice
                </label>
              </div>
            </div>
            {(form.invoice_type_code === "381" || form.invoice_type_code === "383") && (
              <div className="mt-3">
                <label className={labelCls}>Original Invoice Reference *</label>
                <input value={form.document_reference} onChange={(e) => setForm({ ...form, document_reference: e.target.value })}
                  placeholder="Original invoice number being credited/debited" className={inputCls} />
              </div>
            )}
          </div>

          {/* Line items */}
          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-slate-900">Line Items</h3>
              <button onClick={addLine} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors">
                <Plus className="w-3.5 h-3.5" /> Add Line
              </button>
            </div>
            <div className="overflow-x-auto -mx-5">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left bg-slate-50">
                    <th className="px-3 py-2 text-xs font-medium text-slate-500">Description</th>
                    <th className="px-3 py-2 text-xs font-medium text-slate-500 w-20">Qty</th>
                    <th className="px-3 py-2 text-xs font-medium text-slate-500 w-24">Unit</th>
                    <th className="px-3 py-2 text-xs font-medium text-slate-500 w-28">Unit Price</th>
                    <th className="px-3 py-2 text-xs font-medium text-slate-500 w-32">VAT Cat</th>
                    <th className="px-3 py-2 text-xs font-medium text-slate-500 text-right w-28">Net</th>
                    <th className="px-3 py-2 text-xs font-medium text-slate-500 text-right w-28">Total</th>
                    <th className="w-10"></th>
                  </tr>
                </thead>
                <tbody>
                  {lines.map((line, idx) => {
                    const cl = calculateLine(line);
                    return (
                      <tr key={idx} className="border-t border-slate-100">
                        <td className="px-3 py-2">
                          <input value={line.description} onChange={(e) => updateLine(idx, "description", e.target.value)}
                            placeholder="Item or service description" className="w-full px-2 py-1.5 text-sm border border-slate-200 rounded focus:outline-none focus:border-slate-400" />
                        </td>
                        <td className="px-3 py-2">
                          <input type="number" value={line.quantity} onChange={(e) => updateLine(idx, "quantity", parseFloat(e.target.value) || 0)}
                            className="w-full px-2 py-1.5 text-sm border border-slate-200 rounded focus:outline-none focus:border-slate-400 tabular-nums" />
                        </td>
                        <td className="px-3 py-2">
                          <select value={line.unit} onChange={(e) => updateLine(idx, "unit", e.target.value)}
                            className="w-full px-1 py-1.5 text-xs border border-slate-200 rounded focus:outline-none focus:border-slate-400">
                            {UNIT_CODES.map((u) => <option key={u.code} value={u.code}>{u.code}</option>)}
                          </select>
                        </td>
                        <td className="px-3 py-2">
                          <input type="number" step="0.01" value={line.unit_price} onChange={(e) => updateLine(idx, "unit_price", parseFloat(e.target.value) || 0)}
                            className="w-full px-2 py-1.5 text-sm border border-slate-200 rounded focus:outline-none focus:border-slate-400 tabular-nums" />
                        </td>
                        <td className="px-3 py-2">
                          <select value={line.vat_category} onChange={(e) => updateLine(idx, "vat_category", e.target.value)}
                            className="w-full px-1 py-1.5 text-xs border border-slate-200 rounded focus:outline-none focus:border-slate-400">
                            {VAT_CATEGORIES.map((c) => <option key={c.code} value={c.code}>{c.code}</option>)}
                          </select>
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums text-slate-700">{formatCurrency(cl.line_net, form.currency)}</td>
                        <td className="px-3 py-2 text-right tabular-nums font-medium text-slate-900">{formatCurrency(cl.line_total, form.currency)}</td>
                        <td className="px-3 py-2">
                          {lines.length > 1 && (
                            <button onClick={() => removeLine(idx)} className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded">
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Payment & notes */}
          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <h3 className="text-sm font-semibold text-slate-900 mb-4">Payment & Notes</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className={labelCls}>Payment Terms</label>
                <input value={form.payment_terms} onChange={(e) => setForm({ ...form, payment_terms: e.target.value })}
                  placeholder="Net 30 days" className={inputCls} />
              </div>
              <div className="md:col-span-2">
                <label className={labelCls}>Notes</label>
                <textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} rows={2}
                  className={inputCls} placeholder="Internal notes (not transmitted)" />
              </div>
            </div>
          </div>
        </div>

        {/* Right: totals sidebar */}
        <div className="space-y-5">
          <div className="bg-white rounded-xl border border-slate-200 p-5 sticky top-20">
            <h3 className="text-sm font-semibold text-slate-900 mb-4">Summary</h3>
            <div className="space-y-2.5">
              <div className="flex justify-between text-sm">
                <span className="text-slate-500">Subtotal (excl. VAT)</span>
                <span className="tabular-nums font-medium text-slate-900">{formatCurrency(computed.line_extension, form.currency)}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-slate-500">VAT Amount</span>
                <span className="tabular-nums font-medium text-slate-900">{formatCurrency(computed.tax_amount, form.currency)}</span>
              </div>
              <div className="border-t border-slate-200 pt-2.5 flex justify-between">
                <span className="text-sm font-semibold text-slate-900">Total Payable</span>
                <span className="text-lg font-bold tabular-nums text-slate-900">{formatCurrency(computed.payable_amount, form.currency)}</span>
              </div>
            </div>

            <div className="mt-5 pt-4 border-t border-slate-100 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-500">Line items</span>
                <span className="font-medium text-slate-700">{lines.length}</span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-500">Validation status</span>
                <span className={`font-medium ${stats.errors > 0 ? "text-red-600" : "text-emerald-600"}`}>
                  {stats.errors > 0 ? `${stats.errors} error(s)` : "Passed"}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-500">PINT AE version</span>
                <span className="font-medium text-slate-700 font-mono">1.0</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}