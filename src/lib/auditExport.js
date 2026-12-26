import * as XLSX from "xlsx";
import { base44 } from "@/api/base44Client";

const EVENT_LABELS = {
  created: "Created", edited: "Edited", validated: "Validated", validation_failed: "Validation Failed",
  submitted_for_approval: "Submitted for Approval", approved: "Approved", rejected: "Rejected",
  sent_to_asp: "Sent to ASP", asp_accepted: "ASP Accepted", fta_cleared: "FTA Cleared",
  fta_rejected: "FTA Rejected", resubmitted: "Resubmitted", archived: "Archived", inbound_received: "Inbound Received",
};

const SYSTEM_ACTOR_RE = /import|adapter|system|bot|connector|cron|workflow|scheduler|service|automation/i;

const fmt = (d) =>
  d ? new Date(d).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit" }) : "";

const autoWidth = (rows) => {
  if (!rows.length) return [];
  const keys = Object.keys(rows[0]);
  return keys.map((k) => {
    const maxLen = Math.max(k.length, ...rows.map((r) => String(r[k] ?? "").length));
    return { wch: Math.min(Math.max(maxLen + 2, 10), 50) };
  });
};

const sheetFromJson = (rows) => {
  const ws = XLSX.utils.json_to_sheet(rows);
  ws["!cols"] = autoWidth(rows);
  return ws;
};

export async function exportAuditLogToExcel() {
  const [events, transmissions, invoices] = await Promise.all([
    base44.entities.LifecycleEvent.list("-created_date", 1000),
    base44.entities.ASPTransmission.list("-submitted_at", 1000),
    base44.entities.Invoice.list("-created_date", 1000),
  ]);

  const invMap = {};
  invoices.forEach((i) => { invMap[i.id] = i.invoice_number; });

  // Sheet 1: Invoice Lifecycle (all events)
  const lifecycleRows = events.map((e) => ({
    Timestamp: fmt(e.created_date),
    Invoice: invMap[e.invoice_id] || e.invoice_number || e.invoice_id || "",
    Event: EVENT_LABELS[e.event_type] || e.event_type || "",
    "From State": (e.from_state || "").replace(/_/g, " "),
    "To State": (e.to_state || "").replace(/_/g, " "),
    Actor: e.actor || "",
    Notes: e.notes || "",
  }));

  // Sheet 2: User Activity (human actors only)
  const userRows = events
    .filter((e) => e.actor && !SYSTEM_ACTOR_RE.test(e.actor))
    .map((e) => ({
      Timestamp: fmt(e.created_date),
      Invoice: invMap[e.invoice_id] || e.invoice_number || "",
      Action: EVENT_LABELS[e.event_type] || e.event_type || "",
      "State Change": e.from_state ? `${e.from_state.replace(/_/g, " ")} → ${e.to_state?.replace(/_/g, " ")}` : (e.to_state || "").replace(/_/g, " "),
      User: e.actor,
      Notes: e.notes || "",
    }));

  // Sheet 3: Transaction Trail (ASP transmissions + SAP postings)
  const txRows = transmissions.map((t) => ({
    Timestamp: fmt(t.submitted_at || t.last_updated || t.created_date),
    Invoice: invMap[t.invoice_id] || t.invoice_number || "",
    Direction: t.direction || "",
    Status: (t.status || "").replace(/_/g, " "),
    "ASP Reference": t.asp_reference_id || "",
    "Peppol Message ID": t.peppol_message_id || "",
    "FTA Status": t.fta_status || "",
    Retries: t.retry_count || 0,
  }));
  const sapRows = invoices
    .filter((i) => i.sap_sync_status && i.sap_sync_status !== "not_synced")
    .map((i) => ({
      Timestamp: fmt(i.sap_synced_at || i.updated_date),
      Invoice: i.invoice_number || "",
      Direction: "SAP Finance Posting",
      Status: i.sap_sync_status === "synced" ? "Synced" : "Failed",
      "ASP Reference": i.sap_finance_document || "",
      "Peppol Message ID": "",
      "FTA Status": i.status === "cleared_by_fta" ? "Cleared" : "",
      Retries: "",
      "SAP Error": i.sap_sync_error || "",
    }));

  // Sheet 4: Invoice Lifecycle History (per-invoice summary)
  const historyRows = invoices.map((i) => {
    const invEvents = events.filter((e) => e.invoice_id === i.id);
    const lastEvent = invEvents[0];
    return {
      "Invoice Number": i.invoice_number || "",
      Type: i.invoice_type_code || "",
      "Issue Date": i.issue_date ? new Date(i.issue_date).toLocaleDateString("en-GB") : "",
      Currency: i.currency || "",
      "Payable Amount": i.payable_amount || 0,
      "Supplier TRN": i.supplier_trn || "",
      "Current Status": (i.status || "").replace(/_/g, " "),
      "SAP Sync": (i.sap_sync_status || "").replace(/_/g, " "),
      "SAP Finance Doc": i.sap_finance_document || "",
      Created: fmt(i.created_date),
      "Last Event": lastEvent ? (EVENT_LABELS[lastEvent.event_type] || lastEvent.event_type) : "",
      "Last Event At": lastEvent ? fmt(lastEvent.created_date) : "",
      "Lifecycle Events": invEvents.length,
    };
  });

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, sheetFromJson(lifecycleRows), "Invoice Lifecycle");
  XLSX.utils.book_append_sheet(wb, sheetFromJson(userRows), "User Activity");
  XLSX.utils.book_append_sheet(wb, sheetFromJson([...txRows, ...sapRows]), "Transaction Trail");
  XLSX.utils.book_append_sheet(wb, sheetFromJson(historyRows), "Invoice Lifecycle History");

  const date = new Date().toISOString().split("T")[0];
  XLSX.writeFile(wb, `audit-log-export-${date}.xlsx`);
}