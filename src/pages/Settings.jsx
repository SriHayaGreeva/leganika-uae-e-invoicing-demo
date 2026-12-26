import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useToast } from "@/components/ui/use-toast";
import {
  Building2, Users, Percent, Server, Plus, CheckCircle2,
  Cloud, Download, Upload, RefreshCw, ArrowRightLeft, Loader2,
} from "lucide-react";

const SETTING_TABS = [
  { id: "entities", label: "Legal Entities", icon: Building2 },
  { id: "partners", label: "Business Partners", icon: Users },
  { id: "master", label: "Master Data", icon: Percent },
  { id: "sap", label: "SAP S/4HANA", icon: Cloud },
  { id: "asp", label: "ASP Connection", icon: Server },
];

const EMIRATES = ["Abu Dhabi", "Dubai", "Sharjah", "Ajman", "Umm Al Quwain", "Ras Al Khaimah", "Fujairah"];

export default function Settings() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState("entities");

  const { data: entities = [] } = useQuery({
    queryKey: ["settings-entities"],
    queryFn: async () => base44.entities.LegalEntity.list("-created_date", 100),
  });

  const { data: partners = [] } = useQuery({
    queryKey: ["settings-partners"],
    queryFn: async () => base44.entities.BusinessPartner.list("-created_date", 100),
  });

  const { data: masterData = [] } = useQuery({
    queryKey: ["settings-master"],
    queryFn: async () => base44.entities.MasterData.list("-created_date", 200),
  });

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Settings & Master Data</h1>
        <p className="text-sm text-slate-500 mt-1">Manage entities, partners, tax codes, and ASP connector configuration</p>
      </div>

      <div className="flex gap-2 overflow-x-auto border-b border-slate-200 pb-px">
        {SETTING_TABS.map((t) => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 whitespace-nowrap transition-colors ${tab === t.id ? "border-slate-900 text-slate-900" : "border-transparent text-slate-500 hover:text-slate-700"}`}>
            <t.icon className="w-4 h-4" /> {t.label}
          </button>
        ))}
      </div>

      {tab === "entities" && <EntitiesTab entities={entities} />}
      {tab === "partners" && <PartnersTab partners={partners} />}
      {tab === "master" && <MasterDataTab masterData={masterData} />}
      {tab === "sap" && <SAPConnectionTab />}
      {tab === "asp" && <ASPConnectionTab />}
    </div>
  );
}

function EntitiesTab({ entities }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    legal_name: "", tin: "", trn: "", peppol_id: "", address_line: "", city: "",
    emirate: "Dubai", free_zone_flag: false, mandate_phase: "phase_1_large",
    go_live_date: "", asp_appointment_date: "",
  });

  const handleSave = async () => {
    if (!form.legal_name || !form.trn) {
      toast({ title: "Missing fields", description: "Legal name and TRN are required", variant: "destructive" });
      return;
    }
    try {
      await base44.entities.LegalEntity.create({ ...form, country: "AE", active: true });
      queryClient.invalidateQueries(["settings-entities"]);
      queryClient.invalidateQueries(["legal-entities"]);
      toast({ title: "Entity created", description: form.legal_name });
      setShowForm(false);
      setForm({ legal_name: "", tin: "", trn: "", peppol_id: "", address_line: "", city: "", emirate: "Dubai", free_zone_flag: false, mandate_phase: "phase_1_large", go_live_date: "", asp_appointment_date: "" });
    } catch (e) {
      toast({ title: "Error", description: e.message, variant: "destructive" });
    }
  };

  const inputCls = "w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900";

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <p className="text-sm text-slate-500">{entities.length} legal entities registered</p>
        <button onClick={() => setShowForm(!showForm)} className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800">
          <Plus className="w-4 h-4" /> Add Entity
        </button>
      </div>

      {showForm && (
        <div className="bg-white rounded-xl border border-slate-200 p-5 grid grid-cols-2 md:grid-cols-3 gap-4">
          <div><label className="text-xs font-medium text-slate-600">Legal Name *</label><input value={form.legal_name} onChange={(e) => setForm({ ...form, legal_name: e.target.value })} className={inputCls} /></div>
          <div><label className="text-xs font-medium text-slate-600">TIN</label><input value={form.tin} onChange={(e) => setForm({ ...form, tin: e.target.value })} className={inputCls} /></div>
          <div><label className="text-xs font-medium text-slate-600">TRN (VAT) *</label><input value={form.trn} onChange={(e) => setForm({ ...form, trn: e.target.value })} maxLength={15} className={`${inputCls} font-mono`} /></div>
          <div><label className="text-xs font-medium text-slate-600">Peppol ID</label><input value={form.peppol_id} onChange={(e) => setForm({ ...form, peppol_id: e.target.value })} className={inputCls} /></div>
          <div><label className="text-xs font-medium text-slate-600">Emirate</label><select value={form.emirate} onChange={(e) => setForm({ ...form, emirate: e.target.value })} className={inputCls}>{EMIRATES.map((em) => <option key={em}>{em}</option>)}</select></div>
          <div><label className="text-xs font-medium text-slate-600">City</label><input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} className={inputCls} /></div>
          <div><label className="text-xs font-medium text-slate-600">Address</label><input value={form.address_line} onChange={(e) => setForm({ ...form, address_line: e.target.value })} className={inputCls} /></div>
          <div><label className="text-xs font-medium text-slate-600">Go-Live Date</label><input type="date" value={form.go_live_date} onChange={(e) => setForm({ ...form, go_live_date: e.target.value })} className={inputCls} /></div>
          <div><label className="text-xs font-medium text-slate-600">ASP Appointment Date</label><input type="date" value={form.asp_appointment_date} onChange={(e) => setForm({ ...form, asp_appointment_date: e.target.value })} className={inputCls} /></div>
          <div className="flex items-end gap-4">
            <label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={form.free_zone_flag} onChange={(e) => setForm({ ...form, free_zone_flag: e.target.checked })} className="w-4 h-4" /> Free Zone</label>
          </div>
          <div className="col-span-full flex justify-end gap-2">
            <button onClick={() => setShowForm(false)} className="px-4 py-2 text-sm text-slate-600">Cancel</button>
            <button onClick={handleSave} className="px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg">Save Entity</button>
          </div>
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <table className="w-full text-sm">
          <thead><tr className="bg-slate-50 text-left border-b border-slate-200">
            <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">Legal Name</th>
            <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">TRN</th>
            <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">Peppol ID</th>
            <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">Emirate</th>
            <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">Phase</th>
            <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">Go-Live</th>
          </tr></thead>
          <tbody>
            {entities.length === 0 ? (
              <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-400">No entities yet — add your first legal entity</td></tr>
            ) : entities.map((e) => (
              <tr key={e.id} className="border-t border-slate-100 hover:bg-slate-50">
                <td className="px-4 py-3 font-medium text-slate-900">{e.legal_name}{e.free_zone_flag && <span className="ml-2 text-[10px] px-1.5 py-0.5 bg-amber-100 text-amber-700 rounded">FZ</span>}</td>
                <td className="px-4 py-3 font-mono text-xs">{e.trn}</td>
                <td className="px-4 py-3 text-xs text-slate-600">{e.peppol_id || "—"}</td>
                <td className="px-4 py-3 text-xs">{e.emirate}</td>
                <td className="px-4 py-3 text-xs">{e.mandate_phase?.replace(/_/g, " ")}</td>
                <td className="px-4 py-3 text-xs">{e.go_live_date || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function PartnersTab({ partners }) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ name: "", trn: "", peppol_id: "", partner_type: "buyer", classification: "B2B", country: "AE" });

  const handleSave = async () => {
    if (!form.name) return toast({ title: "Name required", variant: "destructive" });
    try {
      await base44.entities.BusinessPartner.create({ ...form, active: true });
      queryClient.invalidateQueries(["settings-partners"]);
      queryClient.invalidateQueries(["partners"]);
      toast({ title: "Partner created", description: form.name });
      setShowForm(false);
      setForm({ name: "", trn: "", peppol_id: "", partner_type: "buyer", classification: "B2B", country: "AE" });
    } catch (e) { toast({ title: "Error", description: e.message, variant: "destructive" }); }
  };

  const inputCls = "w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900";

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <p className="text-sm text-slate-500">{partners.length} business partners</p>
        <button onClick={() => setShowForm(!showForm)} className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800">
          <Plus className="w-4 h-4" /> Add Partner
        </button>
      </div>

      {showForm && (
        <div className="bg-white rounded-xl border border-slate-200 p-5 grid grid-cols-2 md:grid-cols-3 gap-4">
          <div><label className="text-xs font-medium text-slate-600">Name *</label><input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={inputCls} /></div>
          <div><label className="text-xs font-medium text-slate-600">TRN</label><input value={form.trn} onChange={(e) => setForm({ ...form, trn: e.target.value })} maxLength={15} className={`${inputCls} font-mono`} /></div>
          <div><label className="text-xs font-medium text-slate-600">Peppol ID</label><input value={form.peppol_id} onChange={(e) => setForm({ ...form, peppol_id: e.target.value })} className={inputCls} /></div>
          <div><label className="text-xs font-medium text-slate-600">Type</label><select value={form.partner_type} onChange={(e) => setForm({ ...form, partner_type: e.target.value })} className={inputCls}><option value="buyer">Buyer</option><option value="supplier">Supplier</option><option value="both">Both</option></select></div>
          <div><label className="text-xs font-medium text-slate-600">Classification</label><select value={form.classification} onChange={(e) => setForm({ ...form, classification: e.target.value })} className={inputCls}><option value="B2B">B2B</option><option value="B2G">B2G</option><option value="B2C">B2C</option><option value="export">Export</option></select></div>
          <div className="col-span-full flex justify-end gap-2">
            <button onClick={() => setShowForm(false)} className="px-4 py-2 text-sm text-slate-600">Cancel</button>
            <button onClick={handleSave} className="px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg">Save</button>
          </div>
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <table className="w-full text-sm">
          <thead><tr className="bg-slate-50 text-left border-b border-slate-200">
            <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">Name</th>
            <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">TRN</th>
            <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">Type</th>
            <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">Classification</th>
          </tr></thead>
          <tbody>
            {partners.length === 0 ? (
              <tr><td colSpan={4} className="px-4 py-8 text-center text-slate-400">No partners yet</td></tr>
            ) : partners.map((p) => (
              <tr key={p.id} className="border-t border-slate-100 hover:bg-slate-50">
                <td className="px-4 py-3 font-medium text-slate-900">{p.name}</td>
                <td className="px-4 py-3 font-mono text-xs">{p.trn || "—"}</td>
                <td className="px-4 py-3 text-xs capitalize">{p.partner_type}</td>
                <td className="px-4 py-3 text-xs">{p.classification}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function MasterDataTab({ masterData }) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ data_type: "vat_category", code: "", label: "", value: 0, description: "" });

  const handleSave = async () => {
    if (!form.code || !form.label) return;
    try {
      await base44.entities.MasterData.create({ ...form, active: true });
      queryClient.invalidateQueries(["settings-master"]);
      toast({ title: "Master data added" });
      setShowForm(false);
      setForm({ data_type: "vat_category", code: "", label: "", value: 0, description: "" });
    } catch (e) { toast({ title: "Error", description: e.message, variant: "destructive" }); }
  };

  const inputCls = "w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900";
  const grouped = masterData.reduce((acc, m) => { (acc[m.data_type] = acc[m.data_type] || []).push(m); return acc; }, {});

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <p className="text-sm text-slate-500">{masterData.length} master data records</p>
        <button onClick={() => setShowForm(!showForm)} className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800">
          <Plus className="w-4 h-4" /> Add Record
        </button>
      </div>

      {showForm && (
        <div className="bg-white rounded-xl border border-slate-200 p-5 grid grid-cols-2 md:grid-cols-3 gap-4">
          <div><label className="text-xs font-medium text-slate-600">Type</label><select value={form.data_type} onChange={(e) => setForm({ ...form, data_type: e.target.value })} className={inputCls}><option value="vat_category">VAT Category</option><option value="unit_code">Unit Code</option><option value="currency">Currency</option><option value="tax_rate">Tax Rate</option><option value="doc_type">Document Type</option></select></div>
          <div><label className="text-xs font-medium text-slate-600">Code *</label><input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} className={inputCls} /></div>
          <div><label className="text-xs font-medium text-slate-600">Label *</label><input value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} className={inputCls} /></div>
          <div><label className="text-xs font-medium text-slate-600">Value</label><input type="number" step="0.01" value={form.value} onChange={(e) => setForm({ ...form, value: parseFloat(e.target.value) || 0 })} className={inputCls} /></div>
          <div className="col-span-2"><label className="text-xs font-medium text-slate-600">Description</label><input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className={inputCls} /></div>
          <div className="col-span-full flex justify-end gap-2">
            <button onClick={() => setShowForm(false)} className="px-4 py-2 text-sm text-slate-600">Cancel</button>
            <button onClick={handleSave} className="px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg">Save</button>
          </div>
        </div>
      )}

      {Object.keys(grouped).length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-12 text-center text-slate-400 text-sm">No master data configured yet</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {Object.entries(grouped).map(([type, items]) => (
            <div key={type} className="bg-white rounded-xl border border-slate-200 overflow-hidden">
              <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50"><h4 className="text-xs font-semibold text-slate-700 uppercase">{type.replace(/_/g, " ")}</h4></div>
              <table className="w-full text-sm">
                <tbody>{items.map((m) => (
                  <tr key={m.id} className="border-t border-slate-100">
                    <td className="px-4 py-2 font-mono text-xs font-medium">{m.code}</td>
                    <td className="px-4 py-2 text-slate-600">{m.label}</td>
                    {m.value !== undefined && m.value !== null && m.value !== 0 && <td className="px-4 py-2 text-right text-xs tabular-nums">{m.value}</td>}
                  </tr>
                ))}</tbody>
              </table>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function SAPConnectionTab() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [loading, setLoading] = useState(null);
  const [lastSync, setLastSync] = useState(null);

  const handleAction = async (action, payload = {}, successMsg) => {
    setLoading(action);
    try {
      const res = await base44.functions.invoke("sapAdapter", { action, ...payload });
      if (res.data?.success) {
        toast({ title: successMsg, description: res.data.message });
        setLastSync({ action, result: res.data, time: new Date().toLocaleTimeString() });
        queryClient.invalidateQueries(["invoices"]);
        queryClient.invalidateQueries(["settings-partners"]);
        queryClient.invalidateQueries(["settings-master"]);
        queryClient.invalidateQueries(["settings-entities"]);
      } else {
        toast({ title: "SAP operation failed", description: res.data?.message || "Unknown error", variant: "destructive" });
      }
    } catch (e) {
      toast({ title: "Error", description: e.message, variant: "destructive" });
    } finally {
      setLoading(null);
    }
  };

  return (
    <div className="space-y-5 max-w-3xl">
      <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 flex items-start gap-3">
        <Cloud className="w-5 h-5 text-blue-600 mt-0.5 flex-shrink-0" />
        <div>
          <p className="text-sm font-medium text-blue-900">SAP S/4HANA Cloud — Sandbox Mode</p>
          <p className="text-xs text-blue-700 mt-1">
            The SAP adapter is running in sandbox/mock mode. All data flows are simulated using realistic OData-style responses.
            To go live, set the SAP connection secrets (SAP_BASE_URL, SAP_AUTH_URL, SAP_CLIENT_ID, SAP_CLIENT_SECRET) and the adapter
            will switch to real OAuth 2.0 + OData API calls.
          </p>
        </div>
      </div>

      {/* Integration Flows */}
      <div className="grid grid-cols-1 gap-4">
        {/* Pull Invoices */}
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-lg bg-emerald-50 text-emerald-600">
                <Download className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Pull Invoices from SAP</h3>
                <p className="text-xs text-slate-500 mt-1">
                  Fetches billing documents from SAP S/4HANA Cloud (API_BILLING_DOCUMENT_SRV) and creates draft invoices
                  in the portal with matching line items, ready for PINT AE validation.
                </p>
              </div>
            </div>
            <button
              onClick={() => handleAction("pull_invoices", { count: 3 }, "Invoices pulled from SAP")}
              disabled={loading === "pull_invoices"}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
            >
              {loading === "pull_invoices" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
              Pull Now
            </button>
          </div>
        </div>

        {/* Push Clearance */}
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-lg bg-indigo-50 text-indigo-600">
                <Upload className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Push FTA Clearance to SAP</h3>
                <p className="text-xs text-slate-500 mt-1">
                  Posts the FTA clearance status and reference back to the corresponding SAP billing document after
                  successful Peppol/FTA clearance. Enter an invoice ID below to push.
                </p>
                <div className="mt-3 flex items-center gap-2">
                  <input
                    id="sap-push-invoice-id"
                    placeholder="Invoice ID (from URL or list)"
                    className="flex-1 px-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900 font-mono"
                  />
                  <button
                    onClick={() => {
                      const el = document.getElementById("sap-push-invoice-id");
                      const invId = el?.value?.trim();
                      if (!invId) return toast({ title: "Enter an invoice ID", variant: "destructive" });
                      handleAction("push_clearance", { invoice_id: invId }, "Clearance pushed to SAP");
                    }}
                    disabled={loading === "push_clearance"}
                    className="inline-flex items-center gap-2 px-4 py-1.5 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
                  >
                    {loading === "push_clearance" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                    Push
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Sync Master Data */}
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-lg bg-amber-50 text-amber-600">
                <ArrowRightLeft className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Sync Master Data from SAP</h3>
                <p className="text-xs text-slate-500 mt-1">
                  Synchronizes business partners (customers/suppliers from API_BUSINESS_PARTNER), tax codes, and company
                  codes from SAP S/4HANA Cloud into the portal's master data.
                </p>
              </div>
            </div>
            <button
              onClick={() => handleAction("sync_master_data", { sync_type: "all" }, "Master data synced from SAP")}
              disabled={loading === "sync_master_data"}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
            >
              {loading === "sync_master_data" ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
              Sync All
            </button>
          </div>
        </div>
      </div>

      {/* Last Result */}
      {lastSync && (
        <div className="bg-slate-50 rounded-xl border border-slate-200 p-4">
          <div className="flex items-center gap-2 mb-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <p className="text-xs font-semibold text-slate-700">Last operation: {lastSync.action} at {lastSync.time}</p>
          </div>
          <pre className="text-xs text-slate-600 overflow-x-auto font-mono">{JSON.stringify(lastSync.result, null, 2)}</pre>
        </div>
      )}

      {/* Connection Config */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
        <h3 className="text-sm font-semibold text-slate-900">SAP S/4HANA Cloud Connection</h3>
        <div className="grid grid-cols-2 gap-4">
          <div className="col-span-2"><label className="text-xs font-medium text-slate-600">Tenant Base URL</label><input placeholder="https://my123456.s4hana.ondemand.com" className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900" disabled /></div>
          <div className="col-span-2"><label className="text-xs font-medium text-slate-600">OAuth Token Endpoint</label><input placeholder="https://my123456.authentication.s4hana.ondemand.com/oauth/token" className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900" disabled /></div>
          <div><label className="text-xs font-medium text-slate-600">Client ID</label><input placeholder="sb-..." className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono" disabled /></div>
          <div><label className="text-xs font-medium text-slate-600">Client Secret</label><input type="password" placeholder="••••••••" className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono" disabled /></div>
          <div><label className="text-xs font-medium text-slate-600">Communication Arrangement</label><input placeholder="SAP_COM_ASP_EINVOICING" className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" disabled /></div>
          <div><label className="text-xs font-medium text-slate-600">OData Service</label><input value="API_BILLING_DOCUMENT_SRV" readOnly className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg font-mono" /></div>
        </div>
        <p className="text-xs text-slate-400">SAP OAuth credentials are stored as secure environment secrets — never in client-side code. Contact your administrator to configure production SAP S/4HANA Cloud credentials.</p>
        <button disabled className="px-4 py-2 text-sm font-medium text-white bg-slate-300 rounded-lg cursor-not-allowed">Save Configuration (requires admin setup)</button>
      </div>
    </div>
  );
}

function ASPConnectionTab() {
  return (
    <div className="space-y-5 max-w-2xl">
      <div className="bg-indigo-50 border border-indigo-200 rounded-xl p-4 flex items-start gap-3">
        <CheckCircle2 className="w-5 h-5 text-indigo-600 mt-0.5 flex-shrink-0" />
        <div>
          <p className="text-sm font-medium text-indigo-900">Sandbox ASP Adapter Active</p>
          <p className="text-xs text-indigo-700 mt-1">A mock/sandbox ASP adapter is running. All transmissions are simulated — no real Peppol or FTA connectivity. Configure your accredited ASP's credentials below when ready for production.</p>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
        <h3 className="text-sm font-semibold text-slate-900">ASP Connector Configuration</h3>
        <div className="grid grid-cols-2 gap-4">
          <div className="col-span-2"><label className="text-xs font-medium text-slate-600">ASP Provider Name</label><input placeholder="e.g. accredited ASP name" className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900" disabled /></div>
          <div className="col-span-2"><label className="text-xs font-medium text-slate-600">Base URL</label><input placeholder="https://api.asp-provider.ae/v1" className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900" disabled /></div>
          <div><label className="text-xs font-medium text-slate-600">Auth Type</label><select className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" disabled><option>API Key</option><option>OAuth 2.0 (Client Credentials)</option></select></div>
          <div><label className="text-xs font-medium text-slate-600">Submit Endpoint</label><input placeholder="/invoices/submit" className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" disabled /></div>
          <div><label className="text-xs font-medium text-slate-600">Status Poll Endpoint</label><input placeholder="/invoices/{id}/status" className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" disabled /></div>
          <div><label className="text-xs font-medium text-slate-600">Webhook (Inbound)</label><input placeholder="/webhooks/inbound" className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" disabled /></div>
        </div>
        <p className="text-xs text-slate-400">ASP API keys and OAuth credentials are stored as secure environment secrets — never in client-side code. Contact your administrator to configure production ASP credentials.</p>
        <button disabled className="px-4 py-2 text-sm font-medium text-white bg-slate-300 rounded-lg cursor-not-allowed">Save Configuration (requires admin setup)</button>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-5">
        <h3 className="text-sm font-semibold text-slate-900 mb-3">PINT AE Profile Settings</h3>
        <div className="grid grid-cols-2 gap-4">
          <div><label className="text-xs font-medium text-slate-600">Profile Version</label><input value="1.0" readOnly className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg font-mono" /></div>
          <div><label className="text-xs font-medium text-slate-600">UBL Version</label><input value="2.1" readOnly className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg font-mono" /></div>
          <div><label className="text-xs font-medium text-slate-600">Retention Period (years)</label><input value="7" readOnly className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg" /></div>
          <div><label className="text-xs font-medium text-slate-600">Default VAT Rate (%)</label><input value="5" readOnly className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg" /></div>
        </div>
      </div>
    </div>
  );
}