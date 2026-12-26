// PINT AE / Peppol / UBL 2.1 XML generator
// Produces PINT AE-compliant XML per the UAE Peppol specification
// (CustomizationID: urn:peppol:pint:billing-1@ae-1).
// Reference: https://docs.peppol.eu/poac/ae/2025-Q2/pint-ae/
// Also produces a human-readable HTML rendering from the same source data.

function esc(str) {
  if (str === null || str === undefined) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

// UAE emirate subdivision codes per PINT AE data dictionary (doc §4.1 IBT-039/IBT-054):
// "When Country code is AE, country subdivision should be one among (AUH, DXB, SHJ, UAQ, FUJ, AJM, RAK)"
const EMIRATE_CODE = {
  "Abu Dhabi": "AUH",
  "Dubai": "DXB",
  "Sharjah": "SHJ",
  "Ajman": "AJM",
  "Umm Al Quwain": "UAQ",
  "Ras Al Khaimah": "RAK",
  "Fujairah": "FUJ",
};

// PINT AE VAT category codes (AETaxCat): S, E, O, AE, Z, Ν
// Internal "K" (EN 16931 reverse charge) maps to PINT AE "AE".
function normalizeTaxCategory(cat) {
  const c = String(cat || "S").toUpperCase();
  if (c === "K") return "AE";
  if (["S", "E", "O", "AE", "Z"].includes(c)) return c;
  return "S";
}

// Deterministic UUID (BTAE-07) derived from the invoice id so it is stable per invoice.
function deterministicUuid(seed) {
  const hex = (seed || "").replace(/[^0-9a-fA-F]/g, "").padEnd(32, "0").slice(0, 32);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

// BTAE-02 — 8-position AE transaction type string (ProfileExecutionID).
// Positions: 1 Free zone, 2 Deemed supply, 3 Profit margin, 4 Summary invoice,
// 5 Continuous supply, 6 Agent billing, 7 E-commerce, 8 Exports.
function buildTransactionType(invoice) {
  const p = ["0", "0", "0", "0", "0", "0", "0", "0"];
  if (invoice.free_zone_indicator) p[0] = "1";
  if (invoice.place_of_supply === "Outside UAE" || invoice.transaction_category === "export_report_only") p[7] = "1";
  return p.join("");
}

export function generatePINTAEXml(invoice, lines = [], legalEntity = null, buyer = null) {
  const curr = invoice.currency || "AED";
  const customizationId = invoice.self_billed
    ? "urn:peppol:pint:selfbilling-1@ae-1"
    : "urn:peppol:pint:billing-1@ae-1";
  const profileId = "urn:fdc:peppol:pint:billing:1.0";
  const profileExecutionId = buildTransactionType(invoice);
  const uuid = deterministicUuid(invoice.id);
  const supplierTrn = invoice.supplier_trn || legalEntity?.trn || "";
  const supplierName = legalEntity?.legal_name || "Supplier";
  const buyerTrn = invoice.buyer_trn || "";
  const buyerName = buyer?.name || "Buyer";
  const supplierEmirate = legalEntity?.emirate || invoice.place_of_supply || "";
  const buyerEmirate = invoice.place_of_supply || "";

  let xml = `<?xml version="1.0" encoding="UTF-8"?>\n`;
  xml += `<Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2"`;
  xml += ` xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2"`;
  xml += ` xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">\n`;

  // --- Header (mandatory element order per PINT AE syntax binding) ---
  xml += `  <cbc:CustomizationID>${esc(customizationId)}</cbc:CustomizationID>\n`;
  xml += `  <cbc:ProfileID>${esc(profileId)}</cbc:ProfileID>\n`;
  xml += `  <cbc:ProfileExecutionID>${esc(profileExecutionId)}</cbc:ProfileExecutionID>\n`;
  xml += `  <cbc:ID>${esc(invoice.invoice_number)}</cbc:ID>\n`;
  xml += `  <cbc:UUID>${esc(uuid)}</cbc:UUID>\n`;
  xml += `  <cbc:IssueDate>${esc(invoice.issue_date)}</cbc:IssueDate>\n`;
  if (invoice.due_date) xml += `  <cbc:DueDate>${esc(invoice.due_date)}</cbc:DueDate>\n`;
  xml += `  <cbc:InvoiceTypeCode>${esc(invoice.invoice_type_code || "380")}</cbc:InvoiceTypeCode>\n`;
  if (invoice.notes) xml += `  <cbc:Note>${esc(invoice.notes)}</cbc:Note>\n`;
  // Credit note reason code (BTUAE-03) — mandatory for credit notes per doc use case 12
  if (invoice.invoice_type_code === "381" && invoice.credit_note_reason_code) {
    xml += `  <cbc:Note>Credit note reason code: ${esc(invoice.credit_note_reason_code)}</cbc:Note>\n`;
  }
  if (invoice.supply_date) xml += `  <cbc:TaxPointDate>${esc(invoice.supply_date)}</cbc:TaxPointDate>\n`;
  xml += `  <cbc:DocumentCurrencyCode>${esc(curr)}</cbc:DocumentCurrencyCode>\n`;

  // Preceding invoice reference (for credit / debit notes)
  if (invoice.document_reference) {
    xml += `  <cac:BillingReference>\n`;
    xml += `    <cac:InvoiceDocumentReference>\n`;
    xml += `      <cbc:ID>${esc(invoice.document_reference)}</cbc:ID>\n`;
    xml += `    </cac:InvoiceDocumentReference>\n`;
    xml += `  </cac:BillingReference>\n`;
  }

  // --- Supplier (AccountingSupplierParty) ---
  // Doc mandates: seller name, electronic address (TIN schemeID=0235), legal reg identifier,
  // legal reg identifier type (TL/EID/PAS/CD), tax identifier (TRN), tax scheme VAT,
  // address line 1, city, country subdivision, country code AE.
  const supplierTin = legalEntity?.tin || supplierTrn.slice(0, 10) || "";
  xml += `  <cac:AccountingSupplierParty>\n`;
  xml += `    <cac:Party>\n`;
  // Seller electronic address = TIN (10-digit), identifier = 0235
  xml += `      <cbc:EndpointID schemeID="0235">${esc(supplierTin)}</cbc:EndpointID>\n`;
  xml += `      <cac:PartyName><cbc:Name>${esc(supplierName)}</cbc:Name></cac:PartyName>\n`;
  xml += `      <cac:PostalAddress>\n`;
  xml += `        <cbc:StreetName>${esc(legalEntity?.address_line || "")}</cbc:StreetName>\n`;
  xml += `        <cbc:CityName>${esc(legalEntity?.city || "")}</cbc:CityName>\n`;
  if (supplierEmirate) xml += `        <cbc:CountrySubentity>${esc(EMIRATE_CODE[supplierEmirate] || supplierEmirate)}</cbc:CountrySubentity>\n`;
  xml += `        <cac:Country><cbc:IdentificationCode>AE</cbc:IdentificationCode></cac:Country>\n`;
  xml += `      </cac:PostalAddress>\n`;
  xml += `      <cac:PartyTaxScheme>\n`;
  // Seller tax identifier = TRN (15-digit); TIN used above as endpoint
  xml += `        <cbc:CompanyID>${esc(supplierTrn)}</cbc:CompanyID>\n`;
  xml += `        <cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme>\n`;
  xml += `      </cac:PartyTaxScheme>\n`;
  xml += `      <cac:PartyLegalEntity>\n`;
  xml += `        <cbc:RegistrationName>${esc(supplierName)}</cbc:RegistrationName>\n`;
  // Seller legal registration identifier + type (TL = Trade License, mandatory)
  xml += `        <cbc:CompanyID schemeID="TL">${esc(legalEntity?.tin || supplierTrn)}</cbc:CompanyID>\n`;
  xml += `      </cac:PartyLegalEntity>\n`;
  xml += `    </cac:Party>\n`;
  xml += `  </cac:AccountingSupplierParty>\n`;

  // --- Buyer (AccountingCustomerParty) ---
  // Doc mandates: buyer name, electronic address (TIN schemeID=0235), legal reg identifier + type,
  // tax identifier (TRN), tax scheme VAT, address, city, country subdivision, country code.
  // If buyer has no Peppol ID yet (not onboarded), use predefined endpoint 9900000098.
  const buyerEndpoint = buyerTrn ? buyerTrn.slice(0, 10) : "9900000098";
  xml += `  <cac:AccountingCustomerParty>\n`;
  xml += `    <cac:Party>\n`;
  xml += `      <cbc:EndpointID schemeID="0235">${esc(buyerEndpoint)}</cbc:EndpointID>\n`;
  xml += `      <cac:PartyName><cbc:Name>${esc(buyerName)}</cbc:Name></cac:PartyName>\n`;
  xml += `      <cac:PostalAddress>\n`;
  xml += `        <cbc:StreetName>${esc(buyer?.address_line || "")}</cbc:StreetName>\n`;
  xml += `        <cbc:CityName>${esc(buyer?.city || "")}</cbc:CityName>\n`;
  if (buyerEmirate) xml += `        <cbc:CountrySubentity>${esc(EMIRATE_CODE[buyerEmirate] || buyerEmirate)}</cbc:CountrySubentity>\n`;
  xml += `        <cac:Country><cbc:IdentificationCode>AE</cbc:IdentificationCode></cac:Country>\n`;
  xml += `      </cac:PostalAddress>\n`;
  xml += `      <cac:PartyTaxScheme>\n`;
  xml += `        <cbc:CompanyID>${esc(buyerTrn)}</cbc:CompanyID>\n`;
  xml += `        <cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme>\n`;
  xml += `      </cac:PartyTaxScheme>\n`;
  xml += `      <cac:PartyLegalEntity>\n`;
  xml += `        <cbc:RegistrationName>${esc(buyerName)}</cbc:RegistrationName>\n`;
  xml += `        <cbc:CompanyID schemeID="TL">${esc(buyerTrn || buyerEndpoint)}</cbc:CompanyID>\n`;
  xml += `      </cac:PartyLegalEntity>\n`;
  xml += `    </cac:Party>\n`;
  xml += `  </cac:AccountingCustomerParty>\n`;

  // --- Payment means (mandatory per doc §4.1 field 9: payment means type code) ---
  // Default to bank transfer (30) if not specified
  xml += `  <cac:PaymentMeans>\n`;
  xml += `    <cbc:PaymentMeansCode>30</cbc:PaymentMeansCode>\n`;
  xml += `  </cac:PaymentMeans>\n`;

  // --- Payment terms ---
  if (invoice.payment_terms) {
    xml += `  <cac:PaymentTerms>\n    <cbc:Note>${esc(invoice.payment_terms)}</cbc:Note>\n  </cac:PaymentTerms>\n`;
  }

  // --- Tax total with per-category subtotal breakdown (cac:TaxTotal) ---
  const taxByCat = {};
  lines.forEach((line) => {
    const cat = normalizeTaxCategory(line.vat_category);
    if (!taxByCat[cat]) taxByCat[cat] = { taxable: 0, tax: 0, rate: line.vat_rate ?? 5 };
    taxByCat[cat].taxable += Number(line.line_net) || 0;
    taxByCat[cat].tax += Number(line.vat_amount) || 0;
    taxByCat[cat].rate = line.vat_rate ?? 5;
  });
  const round2 = (n) => Math.round(n * 100) / 100;

  xml += `  <cac:TaxTotal>\n`;
  xml += `    <cbc:TaxAmount currencyID="${esc(curr)}">${esc(round2(invoice.tax_amount || 0))}</cbc:TaxAmount>\n`;
  Object.entries(taxByCat).forEach(([cat, v]) => {
    xml += `    <cac:TaxSubtotal>\n`;
    xml += `      <cbc:TaxableAmount currencyID="${esc(curr)}">${esc(round2(v.taxable))}</cbc:TaxableAmount>\n`;
    xml += `      <cbc:TaxAmount currencyID="${esc(curr)}">${esc(round2(v.tax))}</cbc:TaxAmount>\n`;
    xml += `      <cac:TaxCategory>\n`;
    xml += `        <cbc:ID>${esc(cat)}</cbc:ID>\n`;
    xml += `        <cbc:Percent>${esc(v.rate)}</cbc:Percent>\n`;
    xml += `        <cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme>\n`;
    xml += `      </cac:TaxCategory>\n`;
    xml += `    </cac:TaxSubtotal>\n`;
  });
  xml += `  </cac:TaxTotal>\n`;

  // --- Document totals (LegalMonetaryTotal — TaxAmount lives in TaxTotal, not here) ---
  xml += `  <cac:LegalMonetaryTotal>\n`;
  xml += `    <cbc:LineExtensionAmount currencyID="${esc(curr)}">${esc(round2(invoice.line_extension || 0))}</cbc:LineExtensionAmount>\n`;
  xml += `    <cbc:TaxExclusiveAmount currencyID="${esc(curr)}">${esc(round2(invoice.tax_exclusive_amount || 0))}</cbc:TaxExclusiveAmount>\n`;
  xml += `    <cbc:TaxInclusiveAmount currencyID="${esc(curr)}">${esc(round2(invoice.tax_inclusive_amount || 0))}</cbc:TaxInclusiveAmount>\n`;
  xml += `    <cbc:PayableAmount currencyID="${esc(curr)}">${esc(round2(invoice.payable_amount || 0))}</cbc:PayableAmount>\n`;
  xml += `  </cac:LegalMonetaryTotal>\n`;

  // --- Invoice lines ---
  lines.forEach((line, idx) => {
    const num = idx + 1;
    const cat = normalizeTaxCategory(line.vat_category);
    xml += `  <cac:InvoiceLine>\n`;
    xml += `    <cbc:ID>${num}</cbc:ID>\n`;
    xml += `    <cbc:InvoicedQuantity unitCode="${esc(line.unit || "C62")}">${esc(line.quantity)}</cbc:InvoicedQuantity>\n`;
    xml += `    <cbc:LineExtensionAmount currencyID="${esc(curr)}">${esc(round2(line.line_net))}</cbc:LineExtensionAmount>\n`;
    // VAT line amount in AED and invoice line amount in AED are mandatory (doc §4.2 fields 48-49)
    xml += `    <cbc:TaxAmount currencyID="AED">${esc(round2(line.vat_amount || 0))}</cbc:TaxAmount>\n`;
    xml += `    <cbc:LineAmount currencyID="AED">${esc(round2(line.line_total || 0))}</cbc:LineAmount>\n`;
    xml += `    <cac:Item>\n`;
    xml += `      <cbc:Name>${esc(line.description)}</cbc:Name>\n`;
    xml += `      <cbc:Description>${esc(line.description)}</cbc:Description>\n`;
    if (line.item_classification_code) {
      xml += `      <cac:CommodityClassification><cbc:ItemClassificationCode>${esc(line.item_classification_code)}</cbc:ItemClassificationCode></cac:CommodityClassification>\n`;
    }
    xml += `      <cac:ClassifiedTaxCategory>\n`;
    xml += `        <cbc:ID>${esc(cat)}</cbc:ID>\n`;
    xml += `        <cbc:Percent>${esc(line.vat_rate ?? 5)}</cbc:Percent>\n`;
    xml += `        <cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme>\n`;
    xml += `      </cac:ClassifiedTaxCategory>\n`;
    xml += `    </cac:Item>\n`;
    // Item net price (mandatory, doc §4.2 field 43) + gross price (field 44) + base qty (field 45)
    xml += `    <cbc:Price>\n`;
    xml += `      <cbc:PriceAmount currencyID="${esc(curr)}">${esc(round2(line.unit_price))}</cbc:PriceAmount>\n`;
    xml += `      <cbc:BaseQuantity unitCode="${esc(line.unit || "C62")}">1</cbc:BaseQuantity>\n`;
    xml += `    </cbc:Price>\n`;
    xml += `    <cbc:GrossPriceAmount currencyID="${esc(curr)}">${esc(round2(line.unit_price))}</cbc:GrossPriceAmount>\n`;
    xml += `  </cac:InvoiceLine>\n`;
  });

  xml += `</Invoice>\n`;
  return xml;
}

export function generateInvoiceHTML(invoice, lines = [], legalEntity = null) {
  const typeLabels = { "380": "Tax Invoice", "381": "Credit Note", "383": "Debit Note", "389": "Self-billed Invoice" };
  const curr = invoice.currency || "AED";
  const fmt = (n) => new Intl.NumberFormat("en-AE", { style: "currency", currency: curr, minimumFractionDigits: 2 }).format(Number(n) || 0);

  return `<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>Invoice ${invoice.invoice_number}</title>
<style>
  body { font-family: 'Segoe UI', system-ui, sans-serif; color: #1e293b; max-width: 800px; margin: 0 auto; padding: 40px; }
  .header { display: flex; justify-content: space-between; border-bottom: 2px solid #1e293b; padding-bottom: 16px; margin-bottom: 24px; }
  .supplier h1 { font-size: 22px; margin: 0 0 4px; } .supplier p { margin: 2px 0; font-size: 13px; color: #64748b; }
  .doc-title { text-align: right; } .doc-title h2 { margin: 0; font-size: 20px; text-transform: uppercase; }
  .doc-title .num { font-size: 28px; font-weight: 700; color: #0f172a; margin-top: 4px; }
  .meta { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; margin-bottom: 24px; }
  .meta-box { background: #f8fafc; border-radius: 8px; padding: 16px; } .meta-box h3 { margin: 0 0 8px; font-size: 11px; text-transform: uppercase; color: #64748b; }
  .meta-box p { margin: 2px 0; font-size: 13px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 24px; }
  th { text-align: left; background: #1e293b; color: white; padding: 8px 12px; font-size: 11px; text-transform: uppercase; }
  td { padding: 10px 12px; border-bottom: 1px solid #e2e8f0; font-size: 13px; }
  td.num, th.num { text-align: right; }
  .totals { margin-left: auto; width: 300px; }
  .totals .row { display: flex; justify-content: space-between; padding: 6px 0; font-size: 14px; }
  .totals .row.total { border-top: 2px solid #1e293b; margin-top: 8px; padding-top: 12px; font-weight: 700; font-size: 18px; }
  .badge { display: inline-block; padding: 2px 8px; border-radius: 4px; font-size: 11px; font-weight: 600; }
  .uae-ext { background: #fef3c7; border: 1px solid #fde68a; border-radius: 8px; padding: 12px 16px; margin-top: 24px; font-size: 12px; }
  .uae-ext strong { color: #92400e; }
</style></head><body>
  <div class="header">
    <div class="supplier">
      <h1>${esc(legalEntity?.legal_name || "Supplier Entity")}</h1>
      <p>TRN: ${esc(invoice.supplier_trn || legalEntity?.trn || "—")}</p>
      <p>${esc(legalEntity?.address_line || "")} ${esc(legalEntity?.city || "")} ${esc(legalEntity?.emirate || "")}</p>
      <p>${esc(legalEntity?.country || "United Arab Emirates")}</p>
    </div>
    <div class="doc-title">
      <h2>${esc(typeLabels[invoice.invoice_type_code] || "Invoice")}</h2>
      <div class="num">${esc(invoice.invoice_number)}</div>
      <p style="margin-top:8px;color:#64748b">Issue Date: ${esc(invoice.issue_date)}</p>
    </div>
  </div>
  <div class="meta">
    <div class="meta-box">
      <h3>Bill To</h3>
      <p><strong>TRN:</strong> ${esc(invoice.buyer_trn || "—")}</p>
      <p><strong>Peppol ID:</strong> ${esc(invoice.buyer_peppol_id || "—")}</p>
    </div>
    <div class="meta-box">
      <h3>Invoice Details</h3>
      <p><strong>Currency:</strong> ${esc(curr)}</p>
      <p><strong>VAT Treatment:</strong> ${esc(invoice.vat_treatment || "standard")}</p>
      <p><strong>Place of Supply:</strong> ${esc(invoice.place_of_supply || "—")}</p>
      ${invoice.free_zone_indicator ? '<p><strong>Free Zone:</strong> Yes</p>' : ""}
      ${invoice.payment_terms ? `<p><strong>Payment Terms:</strong> ${esc(invoice.payment_terms)}</p>` : ""}
    </div>
  </div>
  <table>
    <thead><tr>
      <th>#</th><th>Description</th><th class="num">Qty</th><th class="num">Unit Price</th>
      <th class="num">Net</th><th class="num">VAT</th><th class="num">Total</th>
    </tr></thead>
    <tbody>
      ${lines.map((l, i) => `<tr>
        <td>${i + 1}</td><td>${esc(l.description)}</td>
        <td class="num">${esc(l.quantity)}</td><td class="num">${fmt(l.unit_price)}</td>
        <td class="num">${fmt(l.line_net)}</td><td class="num">${esc(l.vat_category)} (${esc(l.vat_rate)}%)</td>
        <td class="num">${fmt(l.line_total)}</td>
      </tr>`).join("")}
    </tbody>
  </table>
  <div class="totals">
    <div class="row"><span>Subtotal (excl. VAT)</span><span>${fmt(invoice.line_extension)}</span></div>
    <div class="row"><span>VAT Amount</span><span>${fmt(invoice.tax_amount)}</span></div>
    <div class="row total"><span>Total Payable</span><span>${fmt(invoice.payable_amount)}</span></div>
  </div>
  <div class="uae-ext">
    <strong>PINT AE:</strong>
    Transaction Category: ${esc(invoice.transaction_category)} ·
    Profile Version: ${esc(invoice.pint_ae_version || "1.0")} ·
    Free Zone: ${invoice.free_zone_indicator ? "Yes" : "No"}
  </div>
</body></html>`;
}