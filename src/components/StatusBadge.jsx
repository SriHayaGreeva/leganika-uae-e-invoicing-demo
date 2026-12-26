import React from "react";
import { cn } from "@/lib/utils";
import { STATUS_CONFIG } from "@/lib/format";

export function StatusBadge({ status, className }) {
  const config = STATUS_CONFIG[status] || { label: status, color: "bg-slate-100 text-slate-700 border-slate-200" };
  return (
    <span className={cn("inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border whitespace-nowrap", config.color, className)}>
      <span className="w-1.5 h-1.5 rounded-full bg-current mr-1.5 opacity-60" />
      {config.label}
    </span>
  );
}

export default StatusBadge;