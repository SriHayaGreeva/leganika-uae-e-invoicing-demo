import React, { useState } from "react";
import { ArrowRight, CheckCircle2, FileText, ShieldCheck, CheckSquare, Send, Cloud, Archive, XCircle, RefreshCw } from "lucide-react";

const FLOWS = [
  {
    id: "lifecycle", title: "Invoice Lifecycle", description: "The end-to-end journey of an invoice from creation to archive.",
    steps: [
      { label: "Draft", icon: FileText, color: "bg-slate-100 text-slate-700", detail: "Invoice created or imported" },
      { label: "Validation", icon: ShieldCheck, color: "bg-blue-100 text-blue-700", detail: "PINT AE rules checked" },
      { label: "Pending Approval", icon: CheckSquare, color: "bg-amber-100 text-amber-700", detail: "Routed for sign-off" },
      { label: "Approved", icon: CheckCircle2, color: "bg-emerald-100 text-emerald-700", detail: "Cleared for transmission" },
      { label: "Sent to ASP", icon: Send, color: "bg-violet-100 text-violet-700", detail: "Transmitted over Peppol" },
      { label: "Cleared by FTA", icon: CheckCircle2, color: "bg-emerald-100 text-emerald-700", detail: "FTA clearance received" },
      { label: "Archived", icon: Archive, color: "bg-slate-100 text-slate-700", detail: "Immutable retention" },
    ],
  },
  {
    id: "approval", title: "Approval Flow", description: "How an invoice moves through review and decision.",
    steps: [
      { label: "Submitted", icon: FileText, color: "bg-indigo-100 text-indigo-700", detail: "Originator submits for approval" },
      { label: "Validation Check", icon: ShieldCheck, color: "bg-blue-100 text-blue-700", detail: "System confirms no blocking errors" },
      { label: "Reviewer Queue", icon: CheckSquare, color: "bg-amber-100 text-amber-700", detail: "Appears in Approvals page" },
      { label: "Decision", icon: CheckCircle2, color: "bg-emerald-100 text-emerald-700", detail: "Approve or Reject (with reason)" },
      { label: "Approved → Transmit", icon: Send, color: "bg-violet-100 text-violet-700", detail: "Eligible for ASP transmission" },
      { label: "Rejected → Fix", icon: XCircle, color: "bg-red-100 text-red-700", detail: "Returned to originator for correction" },
    ],
  },
  {
    id: "sap", title: "SAP Sync Flow", description: "Posting finance entries to SAP S/4HANA and reconciling.",
    steps: [
      { label: "Invoice Approved/Cleared", icon: CheckCircle2, color: "bg-emerald-100 text-emerald-700", detail: "Eligible for finance posting" },
      { label: "Data Mapping", icon: FileText, color: "bg-blue-100 text-blue-700", detail: "PINT AE → SAP OData fields" },
      { label: "Post to SAP", icon: Cloud, color: "bg-violet-100 text-violet-700", detail: "FI/CO document created" },
      { label: "Synced", icon: CheckCircle2, color: "bg-emerald-100 text-emerald-700", detail: "SAP finance doc stored" },
      { label: "Failed?", icon: RefreshCw, color: "bg-red-100 text-red-700", detail: "Auto-retry from SAP Sync dashboard" },
      { label: "Reconcile", icon: CheckSquare, color: "bg-indigo-100 text-indigo-700", detail: "Portal vs SAP comparison" },
    ],
  },
];

export default function ProcessFlows() {
  const [active, setActive] = useState(FLOWS[0].id);
  const flow = FLOWS.find((f) => f.id === active);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        {FLOWS.map((f) => (
          <button
            key={f.id}
            onClick={() => setActive(f.id)}
            className={`px-4 py-2 rounded-lg text-sm font-medium border transition-colors ${
              active === f.id ? "bg-slate-900 text-white border-slate-900" : "bg-white text-slate-700 border-slate-200 hover:border-slate-300"
            }`}
          >
            {f.title}
          </button>
        ))}
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-6">
        <h2 className="text-xl font-bold text-slate-900">{flow.title}</h2>
        <p className="text-sm text-slate-500 mt-1 mb-6">{flow.description}</p>

        <div className="flex flex-col lg:flex-row lg:items-stretch gap-2 overflow-x-auto pb-2">
          {flow.steps.map((step, i) => {
            const Icon = step.icon;
            return (
              <div key={i} className="flex items-center gap-2 lg:flex-col lg:items-center lg:flex-1">
                <div className="flex flex-col items-center lg:w-full">
                  <div className={`w-16 h-16 rounded-2xl flex items-center justify-center ${step.color}`}>
                    <Icon className="w-7 h-7" />
                  </div>
                  <p className="text-sm font-semibold text-slate-900 mt-3 text-center">{step.label}</p>
                  <p className="text-[11px] text-slate-500 text-center mt-1 leading-tight max-w-[140px]">{step.detail}</p>
                </div>
                {i < flow.steps.length - 1 && (
                  <ArrowRight className="w-5 h-5 text-slate-300 flex-shrink-0 lg:rotate-90 lg:my-1" />
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
        <p className="text-xs text-amber-800 leading-relaxed">
          <span className="font-semibold">Compliance note:</span> Final transmission to the FTA requires an accredited ASP connection.
          This portal prepares and validates invoices to the PINT AE standard; the ASP handles the Peppol delivery and FTA clearance exchange.
        </p>
      </div>
    </div>
  );
}