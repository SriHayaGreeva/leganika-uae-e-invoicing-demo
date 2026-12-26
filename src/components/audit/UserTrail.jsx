import React, { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Link } from "react-router-dom";
import { User, Clock, Search, Activity, ChevronRight } from "lucide-react";

const SYSTEM_ACTOR = /connector|system|^asp_|^sap_|current_user|bot|scheduler/i;

const EVENT_LABELS = {
  created: "Created", edited: "Edited", validated: "Validated", validation_failed: "Validation Failed",
  submitted_for_approval: "Submitted for Approval", approved: "Approved", rejected: "Rejected",
  sent_to_asp: "Sent to ASP", resubmitted: "Resubmitted", archived: "Archived", inbound_received: "Inbound Received",
};

const fmtDateTime = (d) =>
  d ? new Date(d).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";

function timeAgo(d) {
  if (!d) return "—";
  const diff = Date.now() - new Date(d).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

export default function UserTrail() {
  const [selectedUser, setSelectedUser] = useState(null);
  const [search, setSearch] = useState("");

  const { data: events = [], isLoading } = useQuery({
    queryKey: ["user-trail-events"],
    queryFn: async () => base44.entities.LifecycleEvent.list("-created_date", 500),
  });
  const { data: invoices = [] } = useQuery({
    queryKey: ["user-trail-invoices"],
    queryFn: async () => base44.entities.Invoice.list("-created_date", 500),
  });

  const invoiceMap = useMemo(() => {
    const m = {};
    invoices.forEach((i) => { m[i.id] = i.invoice_number; });
    return m;
  }, [invoices]);

  const userEvents = useMemo(
    () => events.filter((e) => e.actor && !SYSTEM_ACTOR.test(e.actor)),
    [events]
  );

  const userStats = useMemo(() => {
    const m = {};
    userEvents.forEach((e) => {
      if (!m[e.actor]) m[e.actor] = { name: e.actor, count: 0, lastActive: null, events: {} };
      m[e.actor].count++;
      m[e.actor].events[e.event_type] = (m[e.actor].events[e.event_type] || 0) + 1;
      if (!m[e.actor].lastActive || new Date(e.created_date) > new Date(m[e.actor].lastActive)) {
        m[e.actor].lastActive = e.created_date;
      }
    });
    return Object.values(m).sort((a, b) => b.count - a.count);
  }, [userEvents]);

  const filteredEvents = useMemo(() => {
    return userEvents.filter((e) => {
      if (selectedUser && e.actor !== selectedUser) return false;
      if (search) {
        const q = search.toLowerCase();
        const inv = (invoiceMap[e.invoice_id] || "").toLowerCase();
        const ev = (e.event_type || "").toLowerCase();
        const notes = (e.notes || "").toLowerCase();
        if (!inv.includes(q) && !ev.includes(q) && !notes.includes(q)) return false;
      }
      return true;
    });
  }, [userEvents, selectedUser, search, invoiceMap]);

  if (isLoading) {
    return <div className="px-4 py-12 text-center text-slate-400 text-sm">Loading user activity…</div>;
  }

  if (userEvents.length === 0) {
    return (
      <div className="px-4 py-12 text-center">
        <User className="w-8 h-8 text-slate-300 mx-auto mb-2" />
        <p className="text-sm text-slate-400">No user-initiated activity recorded yet.</p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* User cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {userStats.map((u) => (
          <button
            key={u.name}
            onClick={() => setSelectedUser(selectedUser === u.name ? null : u.name)}
            className={`text-left bg-white rounded-xl border p-4 transition-colors ${
              selectedUser === u.name ? "border-slate-900 ring-1 ring-slate-900" : "border-slate-200 hover:border-slate-300"
            }`}
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white text-xs font-semibold">
                {u.name.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-slate-900 truncate">{u.name}</p>
                <p className="text-[11px] text-slate-400">Last active {timeAgo(u.lastActive)}</p>
              </div>
              <ChevronRight className={`w-4 h-4 text-slate-300 transition-transform ${selectedUser === u.name ? "rotate-90" : ""}`} />
            </div>
            <div className="flex items-center justify-between mt-3 pt-3 border-t border-slate-100">
              <span className="text-xs text-slate-500">Total actions</span>
              <span className="text-sm font-bold text-slate-900 tabular-nums">{u.count}</span>
            </div>
            <div className="flex flex-wrap gap-1 mt-2">
              {Object.entries(u.events).slice(0, 4).map(([ev, c]) => (
                <span key={ev} className="px-1.5 py-0.5 text-[10px] bg-slate-100 text-slate-600 rounded">
                  {EVENT_LABELS[ev] || ev} · {c}
                </span>
              ))}
            </div>
          </button>
        ))}
      </div>

      {/* Search */}
      <div className="relative max-w-md">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={selectedUser ? `Search ${selectedUser}'s activity…` : "Search all user activity…"}
          className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
        />
      </div>

      {selectedUser && (
        <button
          onClick={() => setSelectedUser(null)}
          className="text-xs font-medium text-indigo-600 hover:text-indigo-700"
        >
          ← Show all users
        </button>
      )}

      {/* Activity table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto max-h-[520px] overflow-y-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0">
              <tr className="bg-slate-50 text-left border-b border-slate-200">
                <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">
                  <span className="inline-flex items-center gap-1"><Clock className="w-3 h-3" /> Timestamp</span>
                </th>
                <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">
                  <span className="inline-flex items-center gap-1"><User className="w-3 h-3" /> User</span>
                </th>
                <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">Action</th>
                <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">Invoice</th>
                <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">Details</th>
              </tr>
            </thead>
            <tbody>
              {filteredEvents.map((e, i) => (
                <tr key={i} className="border-t border-slate-100 hover:bg-slate-50/50">
                  <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap tabular-nums">{fmtDateTime(e.created_date)}</td>
                  <td className="px-4 py-3 text-xs font-medium text-slate-700">{e.actor}</td>
                  <td className="px-4 py-3">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-800">
                      <Activity className="w-3 h-3 text-slate-400" />
                      {EVENT_LABELS[e.event_type] || e.event_type?.replace(/_/g, " ")}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    {invoiceMap[e.invoice_id] ? (
                      <Link to={`/invoices/${e.invoice_id}`} className="font-medium text-slate-900 hover:underline">
                        {invoiceMap[e.invoice_id]}
                      </Link>
                    ) : (
                      <span className="text-xs text-slate-400 font-mono">{e.invoice_id?.slice(-8) || "—"}</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500 max-w-xs truncate" title={e.notes || ""}>
                    {e.notes || "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <p className="text-xs text-slate-400">
        Showing {filteredEvents.length} user-initiated actions across {userStats.length} user{userStats.length !== 1 ? "s" : ""}.
        System/connector activity is excluded — see the Transaction Trail.
      </p>
    </div>
  );
}