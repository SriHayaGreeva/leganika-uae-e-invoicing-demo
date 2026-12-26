// PINT AE Validation Engine — data-driven business rule checks
// Each rule returns { id, severity, message, field_reference } | null
// Errors block progression; warnings inform.

const TRN_REGEX = /^\d{15}$/;
const TIN_REGEX = /^[A-Z0-9]{6,20}$/;

export const VAT_RATES = {
  S: 5,      // standard
  Z: 0,      // zero-rated
  E: 0,      // exempt
  O: 0,      // out of scope
  K: 0,      // reverse charge
  AE: 0,     // outside tax scope
};

export const VAT_CATEGORY_LABELS = {
  S: "Standard rated",
  Z: "Zero rated",
  E: "Exempt",
  O: "Out of scope",
  K: "Reverse charge (VAT)",
  AE: "VAT not applicable (AE)",
};

function round2(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

export function calculateLine(line) {
  const qty = Number(line.quantity) || 0;
  const price = Number(line.unit_price) || 0;
  const lineNet = round2(qty * price);
  const rate = line.vat_category ? (VAT_RATES[line.vat_category] ?? 0) : (Number(line.vat_rate) || 0);
  const vatAmount = round2(lineNet * (rate / 100));
  const lineTotal = round2(lineNet + vatAmount);
  return { ...line, line_net: lineNet, vat_rate: rate, vat_amount: vatAmount, line_total: lineTotal };
}

export function calculateTotals(lines) {
  const computed = lines.map(calculateLine);
  const lineExtension = round2(computed.reduce((s, l) => s + (l.line_net || 0), 0));
  const taxAmount = round2(computed.reduce((s, l) => s + (l.vat_amount || 0), 0));
  const taxInclusive = round2(lineExtension + taxAmount);
  return {
    lines: computed,
    line_extension: lineExtension,
    tax_exclusive_amount: lineExtension,
    tax_amount: taxAmount,
    tax_inclusive_amount: taxInclusive,
    payable_amount: taxInclusive,
  };
}

const RULES = [
  {
    id: "MAND-001",
    severity: "error",
    check: (inv) => {
      // Official mandatory fields per UAE MoF doc §4.1 and §4.2
      const missing = ["invoice_number", "invoice_type_code", "issue_date", "currency", "place_of_supply", "due_date"]
        .filter((f) => !inv[f] || String(inv[f]).trim() === "");
      return missing.length ? `Mandatory fields missing: ${missing.join(", ")}` : null;
    },
    field: "header",
  },
  {
    id: "MAND-003",
    severity: "error",
    check: (inv) => {
      // Seller name is mandatory (field 10)
      return (!inv._legalEntityName && !inv.supplier_trn)
        ? "Seller name (legal entity) is required — configure a Legal Entity in Settings"
        : null;
    },
    field: "supplier_name",
  },
  {
    id: "MAND-002",
    severity: "error",
    check: (inv, lines) => (!lines || lines.length === 0 ? "Invoice must have at least one line item" : null),
    field: "lines",
  },
  {
    id: "TRN-001",
    severity: "error",
    check: (inv) => {
      // Seller tax identifier (IBT-031): TRN = 15 digits, starts with 1, ends with 03 (doc §4.1)
      // or Seller tax registration identifier (IBT-032): TIN = 10 digits, starts with 1
      if (!inv.supplier_trn) return "Seller TRN/TIN is required";
      if (/^1\d{12}03$/.test(inv.supplier_trn)) return null;
      if (/^1\d{9}$/.test(inv.supplier_trn)) return null;
      return "Seller TRN must be 15 digits (starts with 1, ends with 03) or TIN: 10 digits (starts with 1)";
    },
    field: "supplier_trn",
  },
  {
    id: "TRN-002",
    severity: "error",
    check: (inv) => {
      // Buyer TRN mandatory for B2B/B2G (doc §4.1 field 24); same format rules as seller
      if (inv.transaction_category === "B2C_excluded") return null;
      if (!inv.buyer_trn) return "Buyer TRN is required for B2B/B2G invoices";
      if (/^1\d{12}03$/.test(inv.buyer_trn)) return null;
      if (/^1\d{9}$/.test(inv.buyer_trn)) return null;
      return "Buyer TRN must be 15 digits (starts with 1, ends with 03) or TIN: 10 digits (starts with 1)";
    },
    field: "buyer_trn",
  },
  {
    id: "TRN-003",
    severity: "warning",
    check: (inv) => {
      // Per doc §12.2 constraint 1: TRN not mandatory for exempt/out-of-scope Commercial Invoices
      if (["exempt", "out_of_scope"].includes(inv.vat_treatment) && inv.invoice_type_code === "380") {
        if (!inv.buyer_trn) return "TRN omitted — acceptable for exempt/out-of-scope Commercial Invoices but include if buyer is VAT-registered";
      }
      return null;
    },
    field: "buyer_trn",
  },
  {
    id: "MATH-001",
    severity: "error",
    check: (inv, lines, totals) => {
      if (!lines.length) return null;
      const recalc = calculateTotals(lines);
      return Math.abs(recalc.line_extension - (totals.line_extension || inv.line_extension || 0)) > 0.02
        ? `Line totals do not reconcile: calculated ${recalc.line_extension} vs declared ${inv.line_extension || 0}`
        : null;
    },
    field: "line_extension",
  },
  {
    id: "MATH-002",
    severity: "error",
    check: (inv, lines, totals) => {
      if (!lines.length) return null;
      const recalc = calculateTotals(lines);
      return Math.abs(recalc.tax_amount - (totals.tax_amount || inv.tax_amount || 0)) > 0.02
        ? `Tax amount does not reconcile: calculated ${recalc.tax_amount} vs declared ${inv.tax_amount || 0}`
        : null;
    },
    field: "tax_amount",
  },
  {
    id: "MATH-003",
    severity: "error",
    check: (inv, lines, totals) => {
      if (!lines.length) return null;
      const recalc = calculateTotals(lines);
      const declared = totals.payable_amount || inv.payable_amount || 0;
      return Math.abs(recalc.payable_amount - declared) > 0.02
        ? `Payable amount does not reconcile: calculated ${recalc.payable_amount} vs declared ${declared}`
        : null;
    },
    field: "payable_amount",
  },
  {
    id: "VAT-001",
    severity: "error",
    check: (inv, lines) => {
      const bad = (lines || []).filter((l) => l.vat_category && !(l.vat_category in VAT_RATES));
      return bad.length ? `Invalid VAT category code: ${bad.map((l) => l.vat_category).join(", ")}` : null;
    },
    field: "lines.vat_category",
  },
  {
    id: "VAT-002",
    severity: "warning",
    check: (inv) => {
      if (inv.vat_treatment === "exempt") {
        const stdLines = (inv._lines || []).filter((l) => l.vat_category === "S");
        return stdLines.length ? "Invoice marked exempt but contains standard-rated lines — verify treatment" : null;
      }
      return null;
    },
    field: "vat_treatment",
  },
  {
    id: "DOC-001",
    severity: "error",
    check: (inv) => {
      if (inv.invoice_type_code === "381" || inv.invoice_type_code === "383") {
        return inv.document_reference ? null : "Credit/debit notes must reference the original invoice number";
      }
      return null;
    },
    field: "document_reference",
  },
  {
    id: "DOC-002",
    severity: "error",
    check: (inv) => {
      if (inv.invoice_type_code === "389" && !inv.self_billed) {
        return "Self-billed document type requires the self_billed flag to be true";
      }
      return null;
    },
    field: "self_billed",
  },
  {
    id: "B2C-001",
    severity: "warning",
    check: (inv) =>
      inv.transaction_category === "B2C_excluded" ? "B2C invoices are excluded from Peppol transmission — report only" : null,
    field: "transaction_category",
  },
  {
    id: "EXP-001",
    severity: "warning",
    check: (inv) =>
      inv.transaction_category === "export_report_only" ? "Export invoices are reported but not transmitted via Peppol" : null,
    field: "transaction_category",
  },
  {
    id: "FZ-001",
    severity: "warning",
    check: (inv) => {
      if (inv.free_zone_indicator && inv.vat_treatment === "standard") {
        return "Free zone invoice with standard VAT treatment — verify place of supply rules";
      }
      return null;
    },
    field: "free_zone_indicator",
  },
  {
    id: "DATE-001",
    severity: "error",
    check: (inv) => {
      if (inv.supply_date && inv.issue_date && new Date(inv.supply_date) > new Date(inv.issue_date)) {
        return "Supply date cannot be after issue date";
      }
      return null;
    },
    field: "supply_date",
  },
  {
    id: "CUR-001",
    severity: "warning",
    check: (inv, lines) => {
      if (!inv.currency) return null;
      return inv.currency !== "AED" ? "Non-AED currency — ensure exchange rate documentation is maintained" : null;
    },
    field: "currency",
  },
  {
    id: "LINE-001",
    severity: "error",
    check: (inv, lines) => {
      // Each invoice line must have item name (IBT-153), description (IBT-154),
      // invoiced quantity (IBT-129) and item net price (IBT-146) per doc §4.2
      if (!lines || lines.length === 0) return null;
      const bad = [];
      lines.forEach((l, i) => {
        if (!l.description || !String(l.description).trim()) bad.push(`line ${i + 1}: item name/description missing`);
        if (Number(l.quantity) <= 0) bad.push(`line ${i + 1}: quantity must be > 0`);
        if (l.unit_price === undefined || l.unit_price === null || Number(l.unit_price) < 0) bad.push(`line ${i + 1}: unit price missing`);
      });
      return bad.length ? bad.join("; ") : null;
    },
    field: "lines",
  },
  {
    id: "VAT-003",
    severity: "error",
    check: (inv, lines) => {
      // Doc: "When Invoiced item tax category code (ibt-151) is Standard rated then
      // Invoiced item tax rate (ibt-152) must be 5.00"
      if (!lines || lines.length === 0) return null;
      const bad = (lines || []).filter((l) => l.vat_category === "S" && Number(l.vat_rate) !== 5);
      return bad.length ? `Standard-rated lines must have VAT rate 5.00 (found ${bad.map((l) => l.vat_rate).join(", ")})` : null;
    },
    field: "lines.vat_rate",
  },
  {
    id: "DOC-003",
    severity: "error",
    check: (inv) => {
      // Credit note reason code (BTUAE-03) mandatory when invoice type is 381 (doc use case 12)
      if (inv.invoice_type_code === "381") {
        return inv.credit_note_reason_code ? null : "Credit note reason code (BTUAE-03) is mandatory for credit notes (type 381)";
      }
      return null;
    },
    field: "credit_note_reason_code",
  },
];

export function runValidation(invoice, lines = []) {
  const computed = lines.map(calculateLine);
  const totals = calculateTotals(computed);
  const invWithLines = { ...invoice, _lines: computed };
  const results = [];
  for (const rule of RULES) {
    try {
      const msg = rule.check(invWithLines, computed, totals);
      if (msg) {
        results.push({
          rule_id: rule.id,
          severity: rule.severity,
          message: msg,
          field_reference: rule.field,
          version: invoice.pint_ae_version || "1.0",
        });
      }
    } catch (e) {
      results.push({
        rule_id: rule.id,
        severity: "error",
        message: `Rule execution error: ${e.message}`,
        field_reference: rule.field,
        version: invoice.pint_ae_version || "1.0",
      });
    }
  }
  return { results, totals, lines: computed };
}

export function hasBlockingErrors(results) {
  return results.some((r) => r.severity === "error");
}

export function summaryStats(results) {
  const errors = results.filter((r) => r.severity === "error").length;
  const warnings = results.filter((r) => r.severity === "warning").length;
  return { errors, warnings, total: results.length, passed: results.length === 0 };
}