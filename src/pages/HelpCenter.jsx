import React, { useState } from "react";
import { BookOpen, Workflow, GraduationCap, Download, FileSpreadsheet } from "lucide-react";
import UserManual from "@/components/help/UserManual";
import ProcessFlows from "@/components/help/ProcessFlows";
import LearningPath from "@/components/help/LearningPath";

const TABS = [
  { id: "manual", label: "User Manual", icon: BookOpen },
  { id: "flows", label: "Process Flows", icon: Workflow },
  { id: "learn", label: "Learning Path", icon: GraduationCap },
];

export default function HelpCenter() {
  const [tab, setTab] = useState("manual");

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Help Center</h1>
        <p className="text-sm text-slate-500 mt-1">
          Everything you need to master the Le GANIKA e-invoicing portal — full documentation, process flows, and a gamified learning path
        </p>
        <div className="flex flex-wrap gap-2 mt-4">
          <a
            href="/UAE-E-Invoicing-User-Manual.html"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800"
          >
            <Download className="w-4 h-4" /> Download User Manual
          </a>
          <a
            href="/UAE-E-Invoicing-Test-Cases.csv"
            download
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
          >
            <FileSpreadsheet className="w-4 h-4" /> Download Test Cases (CSV)
          </a>
        </div>
      </div>

      <div className="border-b border-slate-200 flex gap-1 overflow-x-auto">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
              tab === t.id ? "border-slate-900 text-slate-900" : "border-transparent text-slate-500 hover:text-slate-700"
            }`}
          >
            <t.icon className="w-4 h-4" /> {t.label}
          </button>
        ))}
      </div>

      {tab === "manual" && <UserManual />}
      {tab === "flows" && <ProcessFlows />}
      {tab === "learn" && <LearningPath />}
    </div>
  );
}