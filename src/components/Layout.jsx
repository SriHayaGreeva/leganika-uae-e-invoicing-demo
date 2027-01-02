import React, { useState } from "react";
import { Outlet, NavLink, useLocation } from "react-router-dom";
import { cn } from "@/lib/utils";
import {
  LayoutDashboard, FileText, ShieldCheck, CheckSquare, Send, Archive, BarChart3,
  Settings, Bell, Search, Menu, X, ChevronDown, HelpCircle, Cloud, UploadCloud, GitCompare, History, Trophy
} from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useQuery } from "@tanstack/react-query";

const NAV_SECTIONS = [
  {
    label: "Operations",
    items: [
      { to: "/", label: "Dashboard", icon: LayoutDashboard, end: true },
      { to: "/invoices", label: "Invoice Workspace", icon: FileText },
      { to: "/validation", label: "Validation Center", icon: ShieldCheck },
      { to: "/approvals", label: "Approvals", icon: CheckSquare },
      { to: "/transmissions", label: "ASP Transmission", icon: Send },
      { to: "/sap-sync", label: "SAP Sync Status", icon: Cloud },
      { to: "/sap-reconciliation", label: "SAP Reconciliation", icon: GitCompare },
      { to: "/vendor-import", label: "Vendor Import", icon: UploadCloud },
    ],
  },
  {
    label: "Compliance",
    items: [
      { to: "/compliance", label: "Compliance Review", icon: ShieldCheck },
      { to: "/archive", label: "Archive & Retention", icon: Archive },
      { to: "/reports", label: "Reports", icon: BarChart3 },
      { to: "/activity-log", label: "Activity Log", icon: History },
      { to: "/vendor-rankings", label: "Vendor Rankings", icon: Trophy },
    ],
  },
  {
    label: "Administration",
    items: [
      { to: "/settings", label: "Settings & Master Data", icon: Settings },
      { to: "/help", label: "Help Center", icon: HelpCircle },
    ],
  },
];

function NavItem({ to, label, icon: Icon, end }) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        cn(
          "flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-all duration-150",
          isActive
            ? "bg-slate-900 text-white shadow-sm"
            : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
        )
      }
    >
      <Icon className="w-4 h-4 flex-shrink-0" />
      <span className="truncate">{label}</span>
    </NavLink>
  );
}

export default function Layout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();

  const { data: notifCount } = useQuery({
    queryKey: ["unread-notifs"],
    queryFn: async () => {
      const res = await base44.entities.Notification.filter({ read: false }, "-created_date", 50);
      return res.length;
    },
    refetchInterval: 30000,
  });

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Sidebar */}
      <aside
        className={cn(
          "fixed lg:sticky top-0 left-0 z-40 h-screen w-64 bg-white border-r border-slate-200 flex flex-col transition-transform duration-200",
          mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        )}
      >
        <div className="h-16 flex items-center gap-2.5 px-5 border-b border-slate-200">
          <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-slate-800 to-slate-600 flex items-center justify-center text-white font-bold text-sm">
            LG
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-slate-900 truncate">Le GANIKA</p>
            <p className="text-[10px] text-slate-500 uppercase tracking-wider">UAE E-Invoicing</p>
          </div>
          <button className="lg:hidden p-1 text-slate-400" onClick={() => setMobileOpen(false)}>
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
          {NAV_SECTIONS.map((section) => (
            <div key={section.label}>
              <p className="px-3 mb-2 text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                {section.label}
              </p>
              <div className="space-y-0.5">
                {section.items.map((item) => (
                  <NavItem key={item.to} {...item} />
                ))}
              </div>
            </div>
          ))}
        </nav>

        <div className="p-3 border-t border-slate-200">
          <div className="rounded-lg bg-amber-50 border border-amber-200 p-3">
            <div className="flex items-center gap-2 mb-1">
              <HelpCircle className="w-3.5 h-3.5 text-amber-600" />
              <p className="text-xs font-semibold text-amber-800">Compliance Note</p>
            </div>
            <p className="text-[11px] text-amber-700 leading-relaxed">
              This portal prepares invoices for PINT AE compliance. Final transmission requires an accredited ASP connection.
            </p>
          </div>
        </div>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-30 bg-black/30 lg:hidden" onClick={() => setMobileOpen(false)} />
      )}

      {/* Main */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 h-16 bg-white/80 backdrop-blur-md border-b border-slate-200 flex items-center gap-4 px-4 lg:px-6">
          <button className="lg:hidden p-2 text-slate-500" onClick={() => setMobileOpen(true)}>
            <Menu className="w-5 h-5" />
          </button>
          <div className="flex-1 max-w-md hidden sm:block">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search invoices, partners, TRNs..."
                className="w-full pl-9 pr-4 py-2 text-sm bg-slate-100 border border-transparent rounded-lg focus:outline-none focus:bg-white focus:border-slate-300 transition-colors"
              />
            </div>
          </div>
          <div className="flex items-center gap-2 ml-auto">
            <button className="relative p-2 rounded-lg hover:bg-slate-100 text-slate-500 transition-colors">
              <Bell className="w-5 h-5" />
              {notifCount > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-red-500 rounded-full" />
              )}
            </button>
            <div className="flex items-center gap-2.5 pl-3 border-l border-slate-200">
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white text-xs font-semibold">
                FM
              </div>
              <div className="hidden sm:block">
                <p className="text-xs font-semibold text-slate-900">Finance Manager</p>
                <p className="text-[10px] text-slate-500">admin@example.test</p>
              </div>
              <ChevronDown className="w-4 h-4 text-slate-400 hidden sm:block" />
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6 max-w-[1600px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}