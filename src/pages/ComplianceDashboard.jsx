import React, { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Link } from "react-router-dom";
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Legend,
  PieChart, Pie, Cell, LineChart, Line,
} from "recharts";
import { KpiCard } from "@/components/KpiCard";
import { StatusBadge } from "@/components/StatusBadge";
import { formatCurrency, formatDate } from "@/lib/format";
import { ShieldCheck, AlertTriangle, Percent, FileWarning } from "lucide-react";

const PASS_STATUSES = ["pending_approval", "approved", "sent_to_asp", "cleared_by_fta", "archived"];
const FAIL_STATUS = "validation_failed";

function findMissingVat(inv) {
  const missing = [];
  if (!inv.supplier_trn) missing.push("Supplier TRN");
  if (!inv.buyer_trn && inv.transaction_category === "B2B") missing.push("Buyer TRN");
  if (!inv.place_of_supply) missing.push("Place of Supply");
  if (!inv.vat_treatment) missing.push("VAT Treatment");
  if (inv.vat_treatment === "standard" && (inv.tax_amount === null || inv.tax_amount === undefined)) missing.push("Tax Amount");
  if (inv.payable_amount === null || inv.payable_amount === undefined) missing.push("Payable Amount");
  if (!inv.currency) missing.push("Currency");
  if (!inv.issue_date) missing.push("Issue Date");
  return missing;
}

export default function ComplianceDashboard() {
  const { data: invoices = [], isLoading } = useQuery({
    queryKey: ["compliance-invoices"],
    queryFn: async () => base44.entities.Invoice.list("-issue_date", 1000),
  });

  const { data: validations = [] } = useQuery({
    queryKey: ["compliance-validations"],
    queryFn: async () => base44.entities.ValidationResult.list("-created_date", 1000),
  });

  const now = new Date();
  const thisMonth = now.getMonth();
  const thisYear = now.getFullYear();

  // Monthly pass rate over last 6 months
  const monthlyData = useMemo(() => {
    const buckets = [];
    for (let m = 5; m >= 0; m--) {
      const d = new Date(thisYear, thisMonth - m, 1);
      const monthInv = invoices.filter((inv) => {
        if (!inv.issue_date) return false;
        const id = new Date(inv.issue_date);
        return id.getMonth() === d.getMonth() && id.getFullYear() === d.getFullYear();
      });
      const validated = monthInv.filter((i) => i.status !== "draft");
      const pass = monthInv.filter((i) => PASS_STATUSES.includes(i.status)).length;
      const fail = monthInv.filter((i) => i.status === FAIL_STATUS).length;
      const rate = pass + fail > 0 ? Math.round((pass / (pass + fail)) * 100) : 0;
      buckets.push({
        month: d.toLocaleString("en", { month: "short" }),
        pass, fail,
        rate,
        validated: validated.length,
      });
    }
    return buckets;
  }, [invoices, thisMonth, thisYear]);

  // This month KPIs
  const thisMonthData = monthlyData[monthlyData.length - 1] || { pass: 0, fail: 0, rate: 0, validated: 0 };
  const monthPassRate = thisMonthData.rate;

  // Validation results summary (errors vs warnings)
  const errorCount = validations.filter((v) => v.severity === "error").length;
  const warningCount = validations.filter((v) => v.severity === "warning").length;

  // Invoices missing mandatory VAT data
  const missingVatInvoices = useMemo(() => {
    return invoices
      .map((inv) => ({ inv, missing: findMissingVat(inv) }))
      .filter((r) => r.missing.length > 0)
      .sort((a, b) => b.missing.length - a.missing.length);
  }, [invoices]);

  // Pass/fail pie for this month
  const passFailPie = [
    { name: "Passed", value: thisMonthData.pass, color: "#10b981" },
    { name: "Failed", value: thisMonthData.fail, color: "#ef4444" },
  ].filter((v) => v.value > 0);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-96">
        <div className="w-8 h-8 border-4 border-slate-200 border-t-slate-800 rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Compliance Review</h1>
        <p className="text-sm text-slate-500 mt-1">
          Monthly validation pass rates and a quick-review list of invoices missing mandatory VAT data
        </p>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard label="Pass Rate (This Month)" value={`${monthPassRate}%`} icon={Percent} accent="emerald" />
        <KpiCard label="Validated (This Month)" value={thisMonthData.validated} icon={ShieldCheck} accent="blue" />
        <KpiCard label="Validation Failures" value={errorCount} icon={AlertTriangle} accent="red" />
        <KpiCard label="Missing VAT Data" value={missingVatInvoices.length} icon={FileWarning} accent="amber" />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Monthly pass rate trend */}
        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-4">Monthly Validation Pass Rate (6 months)</h3>
          <ResponsiveContainer width="100%" height={280}>
            <LineChart data={monthlyData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
              <XAxis dataKey="month" tick={{ fontSize: 12, fill: "#64748b" }} axisLine={false} tickLine={false} />
              <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: "#64748b" }} axisLine={false} tickLine={false} unit="%" />
              <Tooltip contentStyle={{ borderRadius: 8, border: "1px solid #e2e8f0", fontSize: 13 }} />
              <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
              <Line type="monotone" dataKey="rate" name="Pass Rate %" stroke="#10b981" strokeWidth={2.5} dot={{ r: 4 }} />
              <Line type="monotone" dataKey="pass" name="Passed" stroke="#6366f1" strokeWidth={2} dot={{ r: 3 }} />
              <Line type="monotone" dataKey="fail" name="Failed" stroke="#ef4444" strokeWidth={2} dot={{ r: 3 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>

        {/* This month pass/fail pie */}
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-4">This Month — Pass vs Fail</h3>
          {passFailPie.length > 0 ? (
            <ResponsiveContainer width="100%" height={280}>
              <PieChart>
                <Pie data={passFailPie} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={90} innerRadius={50} paddingAngle={2}>
                  {passFailPie.map((entry, idx) => (
                    <Cell key={idx} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ borderRadius: 8, border: "1px solid #e2e8f0", fontSize: 13 }} />
                <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-[280px] flex items-center justify-center text-sm text-slate-400">No validated invoices this month</div>
          )}
        </div>
      </div>

      {/* Monthly pass/fail bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-5">
        <h3 className="text-sm font-semibold text-slate-900 mb-4">Pass / Fail Volume by Month</h3>
        <ResponsiveContainer width="100%" height={240}>
          <BarChart data={monthlyData}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
            <XAxis dataKey="month" tick={{ fontSize: 12, fill: "#64748b" }} axisLine={false} tickLine={false} />
            <YAxis tick={{ fontSize: 12, fill: "#64748b" }} axisLine={false} tickLine={false} />
            <Tooltip contentStyle={{ borderRadius: 8, border: "1px solid #e2e8f0", fontSize: 13 }} />
            <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
            <Bar dataKey="pass" name="Passed" fill="#10b981" radius={[4, 4, 0, 0]} barSize={20} />
            <Bar dataKey="fail" name="Failed" fill="#ef4444" radius={[4, 4, 0, 0]} barSize={20} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Missing mandatory VAT data */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileWarning className="w-4 h-4 text-amber-600" />
            <h3 className="text-sm font-semibold text-slate-900">Invoices Missing Mandatory VAT Data</h3>
          </div>
          <span className="text-xs font-medium text-slate-500">{missingVatInvoices.length} flagged</span>
        </div>
        <div className="overflow-x-auto max-h-[560px] overflow-y-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0">
              <tr className="bg-slate-50 text-left border-b border-slate-200">
                <th className="px-5 py-2.5 text-xs font-semibold text-slate-500 uppercase">Invoice #</th>
                <th className="px-5 py-2.5 text-xs font-semibold text-slate-500 uppercase">Issue Date</th>
                <th className="px-5 py-2.5 text-xs font-semibold text-slate-500 uppercase text-right">Amount</th>
                <th className="px-5 py-2.5 text-xs font-semibold text-slate-500 uppercase">Status</th>
                <th className="px-5 py-2.5 text-xs font-semibold text-slate-500 uppercase">Missing Fields</th>
                <th className="px-5 py-2.5 text-xs font-semibold text-slate-500 uppercase text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {missingVatInvoices.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-12 text-center text-slate-400">
                    <ShieldCheck className="w-7 h-7 text-emerald-400 mx-auto mb-2" />
                    All invoices have complete mandatory VAT data.
                  </td>
                </tr>
              ) : (
                missingVatInvoices.map(({ inv, missing }) => (
                  <tr key={inv.id} className="border-t border-slate-100 hover:bg-slate-50/50">
                    <td className="px-5 py-3 font-medium text-slate-900">{inv.invoice_number}</td>
                    <td className="px-5 py-3 text-slate-600">{formatDate(inv.issue_date)}</td>
                    <td className="px-5 py-3 text-right tabular-nums text-slate-900">{formatCurrency(inv.payable_amount, inv.currency)}</td>
                    <td className="px-5 py-3"><StatusBadge status={inv.status} /></td>
                    <td className="px-5 py-3">
                      <div className="flex flex-wrap gap-1">
                        {missing.map((m) => (
                          <span key={m} className="inline-flex items-center px-2 py-0.5 text-[11px] font-medium bg-amber-50 text-amber-700 border border-amber-200 rounded-full">
                            {m}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-5 py-3 text-right">
                      <Link
                        to={inv.status === "draft" || inv.status === "validation_failed" ? `/invoices/${inv.id}/edit` : `/invoices/${inv.id}`}
                        className="text-xs font-medium text-indigo-600 hover:text-indigo-700"
                      >
                        Review →
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}