import React, { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useToast } from "@/components/ui/use-toast";
import { FileSpreadsheet, CheckCircle2, AlertTriangle, X } from "lucide-react";

export default function Import() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [results, setResults] = useState(null);
  const [uploading, setUploading] = useState(false);

  const handleFile = async (file) => {
    if (!file) return;
    setUploading(true);
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      const extractRes = await base44.integrations.Core.ExtractDataFromUploadedFile({
        file_url,
        json_schema: {
          type: "object",
          properties: {
            invoices: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  invoice_number: { type: "string" },
                  invoice_type_code: { type: "string" },
                  issue_date: { type: "string" },
                  currency: { type: "string" },
                  supplier_trn: { type: "string" },
                  buyer_trn: { type: "string" },
                  place_of_supply: { type: "string" },
                  vat_treatment: { type: "string" },
                  transaction_category: { type: "string" },
                  line_extension: { type: "number" },
                  tax_amount: { type: "number" },
                  payable_amount: { type: "number" },
                  payment_terms: { type: "string" },
                },
              },
            },
          },
        },
      });

      const invoices = extractRes.output?.invoices || extractRes.output || [];
      let success = 0;
      let failed = 0;
      const errors = [];

      for (const inv of Array.isArray(invoices) ? invoices : [invoices]) {
        try {
          await base44.entities.Invoice.create({
            ...inv,
            status: "draft",
            pint_ae_version: "1.0",
            currency: inv.currency || "AED",
            invoice_type_code: inv.invoice_type_code || "380",
            vat_treatment: inv.vat_treatment || "standard",
            transaction_category: inv.transaction_category || "B2B",
            place_of_supply: inv.place_of_supply || "Dubai",
          });
          success++;
        } catch (e) {
          failed++;
          errors.push({ invoice: inv.invoice_number || "unknown", error: e.message });
        }
      }

      setResults({ success, failed, errors, total: (Array.isArray(invoices) ? invoices.length : 1) });
      queryClient.invalidateQueries(["invoices-list"]);
      queryClient.invalidateQueries(["dashboard-invoices"]);
      toast({ title: "Import complete", description: `${success} imported, ${failed} failed` });
    } catch (e) {
      toast({ title: "Import error", description: e.message, variant: "destructive" });
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-5 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Import Invoices</h1>
        <p className="text-sm text-slate-500 mt-1">Upload CSV or Excel files from your ERP to bulk-create draft invoices</p>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-8">
        <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 rounded-xl p-12 cursor-pointer hover:border-slate-400 hover:bg-slate-50 transition-colors">
          {uploading ? (
            <div className="flex flex-col items-center gap-3">
              <div className="w-8 h-8 border-4 border-slate-200 border-t-slate-800 rounded-full animate-spin" />
              <p className="text-sm text-slate-500">Processing file...</p>
            </div>
          ) : (
            <>
              <FileSpreadsheet className="w-10 h-10 text-slate-400 mb-3" />
              <p className="text-sm font-medium text-slate-700">Click to upload CSV or Excel</p>
              <p className="text-xs text-slate-400 mt-1">Columns: invoice_number, issue_date, supplier_trn, buyer_trn, line_extension, tax_amount, payable_amount</p>
              <input type="file" accept=".csv,.xlsx,.xls" className="hidden" onChange={(e) => handleFile(e.target.files[0])} />
            </>
          )}
        </label>
      </div>

      {results && (
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">Import Results</h3>
            <button onClick={() => setResults(null)} className="text-slate-400 hover:text-slate-600"><X className="w-4 h-4" /></button>
          </div>
          <div className="grid grid-cols-3 gap-4">
            <div className="text-center p-3 bg-slate-50 rounded-lg">
              <p className="text-2xl font-bold text-slate-900">{results.total}</p>
              <p className="text-xs text-slate-500 uppercase">Total Rows</p>
            </div>
            <div className="text-center p-3 bg-emerald-50 rounded-lg">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 mx-auto mb-1" />
              <p className="text-2xl font-bold text-emerald-600">{results.success}</p>
              <p className="text-xs text-emerald-700 uppercase">Imported</p>
            </div>
            <div className="text-center p-3 bg-red-50 rounded-lg">
              <AlertTriangle className="w-5 h-5 text-red-600 mx-auto mb-1" />
              <p className="text-2xl font-bold text-red-600">{results.failed}</p>
              <p className="text-xs text-red-700 uppercase">Failed</p>
            </div>
          </div>
          {results.errors.length > 0 && (
            <div className="space-y-2 max-h-48 overflow-y-auto">
              {results.errors.map((e, i) => (
                <div key={i} className="flex items-start gap-2 p-2 bg-red-50 rounded-lg text-xs">
                  <AlertTriangle className="w-3.5 h-3.5 text-red-500 mt-0.5 flex-shrink-0" />
                  <span className="text-slate-700"><strong>{e.invoice}:</strong> {e.error}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
        <p className="text-xs text-amber-800">
          <strong>Note:</strong> Imported invoices are created as drafts. Run them through the Validation Center before submitting for approval. Field mapping templates and a REST API webhook endpoint for ERP integration are available for production deployments.
        </p>
      </div>
    </div>
  );
}