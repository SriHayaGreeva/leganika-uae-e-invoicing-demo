import { format, parseISO } from "date-fns";

export function formatCurrency(amount, currency = "AED") {
  const num = Number(amount) || 0;
  return new Intl.NumberFormat("en-AE", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
}

export function formatNumber(amount, decimals = 2) {
  const num = Number(amount) || 0;
  return new Intl.NumberFormat("en-AE", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(num);
}

export function formatDate(dateStr, fmt = "dd MMM yyyy") {
  if (!dateStr) return "—";
  try {
    return format(parseISO(dateStr), fmt);
  } catch {
    return dateStr;
  }
}

export function formatDateTime(dateStr) {
  if (!dateStr) return "—";
  try {
    return format(parseISO(dateStr), "dd MMM yyyy, HH:mm");
  } catch {
    return dateStr;
  }
}

export const STATUS_CONFIG = {
  draft: { label: "Draft", color: "bg-slate-100 text-slate-700 border-slate-200" },
  validation_failed: { label: "Validation Failed", color: "bg-red-50 text-red-700 border-red-200" },
  pending_approval: { label: "Pending Approval", color: "bg-amber-50 text-amber-700 border-amber-200" },
  approved: { label: "Approved", color: "bg-blue-50 text-blue-700 border-blue-200" },
  sent_to_asp: { label: "Sent to ASP", color: "bg-indigo-50 text-indigo-700 border-indigo-200" },
  cleared_by_fta: { label: "Cleared by FTA", color: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  rejected: { label: "Rejected", color: "bg-red-50 text-red-700 border-red-200" },
  archived: { label: "Archived", color: "bg-slate-100 text-slate-500 border-slate-200" },
};

export const INVOICE_TYPE_LABELS = {
  "380": "Commercial Invoice",
  "381": "Credit Note",
  "383": "Debit Note",
  "389": "Self-billed Invoice",
};

export const VAT_TREATMENT_LABELS = {
  standard: "Standard Rated (5%)",
  zero_rated: "Zero Rated",
  exempt: "Exempt",
  out_of_scope: "Out of Scope",
  reverse_charge: "Reverse Charge",
};

export const TRANSACTION_CATEGORY_LABELS = {
  B2B: "B2B",
  B2G: "B2G",
  B2C_excluded: "B2C (Excluded)",
  export_report_only: "Export (Report Only)",
};

export const EMIRATES = [
  "Abu Dhabi", "Dubai", "Sharjah", "Ajman", "Umm Al Quwain", "Ras Al Khaimah", "Fujairah",
];