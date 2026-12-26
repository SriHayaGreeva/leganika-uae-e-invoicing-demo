import React, { useState, useEffect, useMemo } from "react";
import {
  Rocket, FileText, ShieldCheck, CheckSquare, Send, Cloud, BarChart3, History,
  Trophy, Lock, CheckCircle2, Zap, Award, Target,
} from "lucide-react";

const STORAGE_KEY = "leganika_learning_progress";

const MODULES = [
  { id: "start", title: "Getting Started", icon: Rocket, xp: 50, description: "Understand the portal layout and the UAE e-invoicing mandate.",
    steps: ["Read the Compliance Dashboard overview", "Locate the Invoice Workspace in the sidebar", "Review the Compliance Deadlines panel"],
    quiz: { q: "Which standard does this portal enforce?", options: ["PINT AE", "PDF/A", "EDI FACT", "CSV"], answer: "PINT AE" } },
  { id: "create", title: "Create Your First Invoice", icon: FileText, xp: 100, description: "Build a PINT AE-compliant invoice with line items and VAT.",
    steps: ["Open New Invoice", "Fill header fields (number, type, dates, parties)", "Add at least one line item", "Confirm auto-calculated totals"],
    quiz: { q: "What does invoice type code 380 mean?", options: ["Credit Note", "Invoice", "Debit Note", "Self-billed"], answer: "Invoice" } },
  { id: "validate", title: "Validate an Invoice", icon: ShieldCheck, xp: 100, description: "Run PINT AE validation and resolve blocking errors.",
    steps: ["Open the Validation Center", "Run validation on a draft invoice", "Review any errors or warnings", "Correct a blocking error and revalidate"],
    quiz: { q: "Which severity blocks transmission?", options: ["Warning", "Info", "Error", "Notice"], answer: "Error" } },
  { id: "approve", title: "Approve an Invoice", icon: CheckSquare, xp: 100, description: "Review and approve an invoice pending sign-off.",
    steps: ["Open the Approvals page", "Review a pending invoice's details", "Approve or reject with a reason"],
    quiz: { q: "What is required when rejecting an invoice?", options: ["A reason", "A new invoice number", "Nothing", "A signature"], answer: "A reason" } },
  { id: "transmit", title: "Transmit to ASP", icon: Send, xp: 150, description: "Send an approved invoice to the FTA via your ASP.",
    steps: ["Open an approved invoice", "Click Transmit to ASP", "Note the ASP reference ID", "Poll the transmission status"],
    quiz: { q: "What network carries the invoice to the FTA?", options: ["Peppol", "SMTP", "FTP", "SFTP"], answer: "Peppol" } },
  { id: "sap", title: "Sync to SAP", icon: Cloud, xp: 150, description: "Post a finance entry to SAP S/4HANA and reconcile.",
    steps: ["Open the SAP Sync Status dashboard", "Trigger a sync on a cleared invoice", "Confirm the SAP finance document number", "Run a reconciliation report"],
    quiz: { q: "What does the SAP Reconciliation report compare?", options: ["Portal vs SAP records", "VAT rates", "User logins", "Invoice colors"], answer: "Portal vs SAP records" } },
  { id: "report", title: "Run a Report", icon: BarChart3, xp: 100, description: "Generate compliance and financial reports.",
    steps: ["Open the Reports page", "Switch between VAT, transmission, and aging tabs", "Open Vendor Rankings and set a benchmark"],
    quiz: { q: "What does Vendor Rankings measure?", options: ["Invoice-to-transmission time", "Invoice color", "Number of users", "Currency rates"], answer: "Invoice-to-transmission time" } },
  { id: "audit", title: "Review the Audit Log", icon: History, xp: 100, description: "Trace user, transaction, and lifecycle activity.",
    steps: ["Open the Audit Log", "Switch to the User Activity tab", "Switch to the Transaction Trail tab", "Export a trail as CSV"],
    quiz: { q: "Which trail records ASP and SAP transactions?", options: ["Transaction Trail", "User Activity", "Dashboard", "Settings"], answer: "Transaction Trail" } },
];

const BADGES = [
  { id: "first_steps", label: "First Steps", icon: Rocket, desc: "Complete your first module", check: (p) => p.completed.length >= 1 },
  { id: "invoice_pro", label: "Invoice Pro", icon: FileText, desc: "Complete the invoice creation module", check: (p) => p.completed.includes("create") },
  { id: "compliance_champion", label: "Compliance Champion", icon: ShieldCheck, desc: "Complete validation & approval modules", check: (p) => p.completed.includes("validate") && p.completed.includes("approve") },
  { id: "transmission_master", label: "Transmission Master", icon: Send, desc: "Complete the ASP transmission module", check: (p) => p.completed.includes("transmit") },
  { id: "sap_specialist", label: "SAP Specialist", icon: Cloud, desc: "Complete the SAP sync module", check: (p) => p.completed.includes("sap") },
  { id: "audit_master", label: "Audit Master", icon: History, desc: "Complete the audit log module", check: (p) => p.completed.includes("audit") },
  { id: "graduate", label: "Graduate", icon: Trophy, desc: "Complete all modules", check: (p) => p.completed.length >= MODULES.length },
];

function loadProgress() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || { completed: [], xp: 0 }; }
  catch { return { completed: [], xp: 0 }; }
}

export default function LearningPath() {
  const [progress, setProgress] = useState(loadProgress);
  const [openModule, setOpenModule] = useState(null);
  const [checked, setChecked] = useState({});
  const [quizAnswer, setQuizAnswer] = useState({});
  const [quizResult, setQuizResult] = useState({});

  useEffect(() => { localStorage.setItem(STORAGE_KEY, JSON.stringify(progress)); }, [progress]);

  const level = Math.floor(progress.xp / 200) + 1;
  const levelProgress = ((progress.xp % 200) / 200) * 100;
  const unlockedBadges = useMemo(() => BADGES.filter((b) => b.check(progress)), [progress]);

  const completeModule = (mod) => {
    if (progress.completed.includes(mod.id)) {
      setOpenModule(null);
      return;
    }
    const newCompleted = [...progress.completed, mod.id];
    const newXp = progress.xp + mod.xp;
    const newBadges = BADGES.filter((b) => !progress.completed.includes(b.id) && b.check({ completed: newCompleted, xp: newXp }));
    setProgress({ completed: newCompleted, xp: newXp });
    setOpenModule(null);
    setChecked({});
    setQuizAnswer({});
    setQuizResult({});
    return newBadges;
  };

  const allStepsChecked = (mod) => mod.steps.every((_, i) => checked[mod.id + "-" + i]);
  const quizCorrect = (mod) => quizAnswer[mod.id] === mod.quiz.answer;

  const canComplete = (mod) => allStepsChecked(mod) && quizCorrect(mod);

  const submitQuiz = (mod) => {
    setQuizResult({ ...quizResult, [mod.id]: quizAnswer[mod.id] === mod.quiz.answer });
  };

  return (
    <div className="space-y-5">
      {/* Gamification header */}
      <div className="bg-gradient-to-br from-slate-900 to-slate-700 rounded-xl p-6 text-white">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-white/10 flex items-center justify-center">
              <Trophy className="w-7 h-7 text-amber-300" />
            </div>
            <div>
              <p className="text-xs text-slate-300 uppercase tracking-wider">Level {level}</p>
              <p className="text-2xl font-bold">{progress.xp} XP</p>
              <p className="text-xs text-slate-300">{progress.completed.length}/{MODULES.length} modules completed</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Award className="w-5 h-5 text-amber-300" />
            <span className="text-sm font-medium">{unlockedBadges.length} badges unlocked</span>
          </div>
        </div>
        <div className="mt-4">
          <div className="flex justify-between text-xs text-slate-300 mb-1">
            <span>Level {level}</span>
            <span>Level {level + 1}</span>
          </div>
          <div className="h-2 bg-white/10 rounded-full overflow-hidden">
            <div className="h-full bg-gradient-to-r from-amber-400 to-amber-300 rounded-full transition-all" style={{ width: `${levelProgress}%` }} />
          </div>
        </div>
      </div>

      {/* Badges */}
      <div className="bg-white rounded-xl border border-slate-200 p-5">
        <h3 className="text-sm font-semibold text-slate-900 mb-3 flex items-center gap-2"><Award className="w-4 h-4 text-amber-500" /> Achievements</h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
          {BADGES.map((b) => {
            const unlocked = b.check(progress);
            const Icon = b.icon;
            return (
              <div key={b.id} className={`flex flex-col items-center text-center p-3 rounded-lg border ${unlocked ? "border-amber-200 bg-amber-50" : "border-slate-200 bg-slate-50 opacity-60"}`}>
                <div className={`w-10 h-10 rounded-full flex items-center justify-center ${unlocked ? "bg-amber-100 text-amber-600" : "bg-slate-200 text-slate-400"}`}>
                  {unlocked ? <Icon className="w-5 h-5" /> : <Lock className="w-4 h-4" />}
                </div>
                <p className="text-[11px] font-semibold text-slate-700 mt-2">{b.label}</p>
                <p className="text-[10px] text-slate-400 leading-tight mt-0.5">{b.desc}</p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Modules */}
      <div className="space-y-3">
        {MODULES.map((mod) => {
          const isComplete = progress.completed.includes(mod.id);
          const Icon = mod.icon;
          const isOpen = openModule === mod.id;
          return (
            <div key={mod.id} className={`bg-white rounded-xl border overflow-hidden transition-colors ${isComplete ? "border-emerald-200" : "border-slate-200"}`}>
              <button
                onClick={() => setOpenModule(isOpen ? null : mod.id)}
                className="w-full flex items-center gap-4 p-4 text-left hover:bg-slate-50"
              >
                <div className={`w-11 h-11 rounded-xl flex items-center justify-center ${isComplete ? "bg-emerald-100 text-emerald-600" : "bg-slate-100 text-slate-600"}`}>
                  {isComplete ? <CheckCircle2 className="w-5 h-5" /> : <Icon className="w-5 h-5" />}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-slate-900">{mod.title}</p>
                  <p className="text-xs text-slate-500 truncate">{mod.description}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium bg-indigo-50 text-indigo-700 rounded-full">
                    <Zap className="w-3 h-3" /> {mod.xp} XP
                  </span>
                  {isComplete && <span className="text-xs font-medium text-emerald-600">Done</span>}
                </div>
              </button>

              {isOpen && !isComplete && (
                <div className="px-4 pb-4 border-t border-slate-100 pt-4 space-y-4">
                  {/* Steps checklist */}
                  <div>
                    <p className="text-xs font-semibold text-slate-500 uppercase mb-2">Checklist</p>
                    <div className="space-y-2">
                      {mod.steps.map((s, i) => {
                        const key = mod.id + "-" + i;
                        return (
                          <label key={i} className="flex items-start gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={!!checked[key]}
                              onChange={(e) => setChecked({ ...checked, [key]: e.target.checked })}
                              className="mt-0.5 w-4 h-4 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                            />
                            <span className="text-sm text-slate-700">{s}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  {/* Quiz */}
                  <div>
                    <p className="text-xs font-semibold text-slate-500 uppercase mb-2">Knowledge check</p>
                    <p className="text-sm text-slate-800 mb-2">{mod.quiz.q}</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {mod.quiz.options.map((opt) => {
                        const selected = quizAnswer[mod.id] === opt;
                        const result = quizResult[mod.id];
                        let cls = "border-slate-200 hover:border-slate-300";
                        if (result !== undefined) {
                          if (opt === mod.quiz.answer) cls = "border-emerald-300 bg-emerald-50";
                          else if (selected) cls = "border-red-300 bg-red-50";
                        } else if (selected) cls = "border-slate-900 bg-slate-50";
                        return (
                          <button
                            key={opt}
                            disabled={result !== undefined}
                            onClick={() => setQuizAnswer({ ...quizAnswer, [mod.id]: opt })}
                            className={`px-3 py-2 text-sm text-left border rounded-lg transition-colors ${cls}`}
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                    {quizResult[mod.id] === false && <p className="text-xs text-red-600 mt-2">Not quite — try again.</p>}
                    {quizResult[mod.id] === true && <p className="text-xs text-emerald-600 mt-2">Correct!</p>}
                    {quizAnswer[mod.id] && quizResult[mod.id] === undefined && (
                      <button onClick={() => submitQuiz(mod)} className="mt-2 text-xs font-medium text-indigo-600 hover:text-indigo-700">Submit answer</button>
                    )}
                  </div>

                  {/* Complete button */}
                  <button
                    onClick={() => completeModule(mod)}
                    disabled={!canComplete(mod)}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <Target className="w-4 h-4" />
                    {canComplete(mod) ? `Complete module (+${mod.xp} XP)` : "Complete checklist & quiz to finish"}
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <p className="text-xs text-slate-400">
        Your progress is saved locally in this browser. Complete all modules to earn the Graduate badge and reach the top level.
      </p>
    </div>
  );
}