import React, { useState, useMemo } from "react";
import { Search, BookOpen, ChevronRight } from "lucide-react";

const SECTIONS = [
  {
    id: "dashboard", title: "Compliance Dashboard", icon: BookOpen,
    summary: "Your command center for invoice lifecycle health.",
    content: [
      { h: "Overview", p: "The Dashboard gives a real-time snapshot of your e-invoicing compliance posture: monthly invoice volume, pending approvals, validation failures, FTA clearance counts, and failed transmissions." },
      { h: "Key widgets", p: "KPI cards surface month-to-date counts. The Invoice Volume chart tracks 6-month trends. The Value by VAT Treatment pie breaks down your tax mix. The Status Funnel shows how invoices move through the lifecycle. Compliance Deadlines flag upcoming UAE MoF phase dates." },
      { h: "Vendor Performance", p: "The Vendor Performance panel ranks suppliers by average time from invoice receipt to SAP transmission, flagging any supplier exceeding the 48h benchmark as consistently slow." },
      { h: "Tip", p: "Use the Recent Invoices table to jump straight into a record — click any invoice number to open its detail page." },
    ],
  },
  {
    id: "invoices", title: "Invoice Workspace", icon: BookOpen,
    summary: "Create, edit, import, and manage PINT AE-compliant invoices.",
    content: [
      { h: "Creating an invoice", p: "Click New Invoice to open the form. Fill in the header (invoice number, type, dates, currency, parties), add line items, and the system auto-calculates line nets, VAT, and totals. Validation runs live as you type." },
      { h: "Invoice types", p: "380 (Invoice), 381 (Credit Note), 383 (Debit Note), 389 (Self-billed). Credit notes require a credit note reason code and a reference to the original invoice." },
      { h: "Importing", p: "Use Import to bulk-load invoices from CSV/Excel. The file is parsed, mapped to the PINT AE schema, and created as drafts for validation." },
      { h: "Editing", p: "Drafts and validation-failed invoices can be edited. Once submitted for approval, an invoice is locked until approved or rejected." },
    ],
  },
  {
    id: "validation", title: "Validation Center", icon: BookOpen,
    summary: "Run and review PINT AE compliance checks.",
    content: [
      { h: "How validation works", p: "Every invoice is checked against the PINT AE business rule set: mandatory fields, TRN formats, mathematical reconciliation of totals, VAT category consistency, and document-type-specific constraints." },
      { h: "Severity", p: "Errors block transmission; warnings are advisory. An invoice with blocking errors moves to validation_failed and must be corrected before re-submission." },
      { h: "Bulk revalidation", p: "Select multiple invoices and re-run validation to clear issues in batches. Results are persisted per invoice and visible on the detail page's Validations tab." },
    ],
  },
  {
    id: "approvals", title: "Approvals", icon: BookOpen,
    summary: "Review and decide on invoices pending sign-off.",
    content: [
      { h: "The approval queue", p: "Invoices submitted for approval appear here. Review the totals, parties, and validation status, then Approve or Reject." },
      { h: "Rejection", p: "Rejecting requires a reason, which is recorded in the audit trail and returned to the originator for correction." },
      { h: "After approval", p: "Approved invoices become eligible for ASP transmission and SAP finance posting." },
    ],
  },
  {
    id: "transmissions", title: "ASP Transmission", icon: BookOpen,
    summary: "Send invoices to the FTA via your Access Point.",
    content: [
      { h: "Outbound flow", p: "From an approved invoice, click Transmit to ASP. The system generates the PINT AE XML, submits it to your accredited ASP, and records an ASPTransmission with a reference ID." },
      { h: "Status polling", p: "Transmissions move through pending → accepted_by_asp → transmitted_over_peppol → fta_cleared (or fta_rejected). Use Poll Status to refresh the latest state from the ASP." },
      { h: "Retries", p: "Failed transmissions are retried automatically. The retry count and last error are shown per transmission." },
      { h: "Inbound", p: "Inbound invoices received via Peppol appear in the Inbound tab for matching and processing." },
    ],
  },
  {
    id: "sap-sync", title: "SAP Sync & Reconciliation", icon: BookOpen,
    summary: "Post finance entries to SAP S/4HANA and reconcile.",
    content: [
      { h: "SAP Sync Status", p: "This dashboard shows which invoices have been posted to SAP as finance entries, which are pending, and which failed. Failed syncs can be retried from here." },
      { h: "Reconciliation", p: "The SAP Reconciliation report compares portal invoice statuses against SAP S/4HANA records to identify mismatches (missing in SAP, amount mismatches, or extra SAP records)." },
      { h: "Clearance push-back", p: "Once an invoice is FTA-cleared, the clearance status and FTA reference can be pushed back to the originating SAP billing document." },
    ],
  },
  {
    id: "reports", title: "Reports", icon: BookOpen,
    summary: "Financial, compliance, and operational analytics.",
    content: [
      { h: "Available reports", p: "VAT summary, transmission success rates, invoice aging analysis, and the full audit trail export. Use tabs to switch between views." },
      { h: "Vendor Rankings", p: "A dedicated report ranks suppliers by average invoice-to-transmission time against your internal efficiency benchmark, tagging each as consistently meeting or missing targets." },
    ],
  },
  {
    id: "audit", title: "Audit Log", icon: BookOpen,
    summary: "Immutable user, transaction, and lifecycle trails.",
    content: [
      { h: "Three trails", p: "Invoice Lifecycle (every status transition), User Activity (human actions only, grouped by user), and Transaction Trail (ASP transmissions + SAP postings, including failures)." },
      { h: "Filtering & export", p: "Each trail supports search, date, and type filters, plus CSV export for compliance evidence." },
      { h: "Immutability", p: "Audit entries are append-only — they cannot be edited or deleted, ensuring a defensible compliance record." },
    ],
  },
  {
    id: "settings", title: "Settings & Master Data", icon: BookOpen,
    summary: "Manage legal entities, partners, and reference data.",
    content: [
      { h: "Legal entities", p: "Register your taxable entities with TIN, TRN, Peppol ID, emirate, and mandate phase. These drive invoice headers and SAP company codes." },
      { h: "Business partners", p: "Maintain buyers and suppliers with their TRNs and Peppol IDs. Partners can be synced from SAP or imported in bulk via Vendor Import." },
      { h: "Master data", p: "VAT categories, tax rates, unit codes, and currencies are managed here and used across validation and generation." },
    ],
  },
];

export default function UserManual() {
  const [active, setActive] = useState(SECTIONS[0].id);
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    if (!query) return SECTIONS;
    const q = query.toLowerCase();
    return SECTIONS.filter((s) =>
      s.title.toLowerCase().includes(q) ||
      s.summary.toLowerCase().includes(q) ||
      s.content.some((c) => c.h.toLowerCase().includes(q) || c.p.toLowerCase().includes(q))
    );
  }, [query]);

  const section = SECTIONS.find((s) => s.id === active) || filtered[0];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[260px_1fr] gap-5">
      {/* Sidebar */}
      <div className="space-y-3">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search the manual…"
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
          />
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-2 max-h-[560px] overflow-y-auto">
          {filtered.map((s) => (
            <button
              key={s.id}
              onClick={() => setActive(s.id)}
              className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-left transition-colors ${
                active === s.id ? "bg-slate-900 text-white" : "text-slate-700 hover:bg-slate-100"
              }`}
            >
              <ChevronRight className={`w-3.5 h-3.5 ${active === s.id ? "text-white" : "text-slate-400"}`} />
              <span className="truncate">{s.title}</span>
            </button>
          ))}
          {filtered.length === 0 && <p className="px-3 py-4 text-xs text-slate-400">No matching sections.</p>}
        </div>
      </div>

      {/* Content */}
      <div className="bg-white rounded-xl border border-slate-200 p-6">
        <h2 className="text-xl font-bold text-slate-900">{section.title}</h2>
        <p className="text-sm text-slate-500 mt-1 mb-5">{section.summary}</p>
        <div className="space-y-5">
          {section.content.map((c, i) => (
            <div key={i} className="border-l-2 border-slate-100 pl-4">
              <h3 className="text-sm font-semibold text-slate-900">{c.h}</h3>
              <p className="text-sm text-slate-600 mt-1 leading-relaxed">{c.p}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}