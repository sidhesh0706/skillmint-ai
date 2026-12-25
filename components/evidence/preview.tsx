"use client";

import { useState } from "react";
import { FileText, GitBranch } from "lucide-react";
import { checkBullet, matchJob } from "@/lib/evidence/engine";
import { sampleVault } from "@/lib/evidence/sample";

const modes = ["Sources", "Role fit", "Claim check"] as const;
const project = sampleVault.project!;
const fit = matchJob(sampleVault.posting, project.evidence);
const claims = checkBullet(sampleVault.bullet, project.evidence);

export function EvidencePreview() {
  const [mode, setMode] = useState<typeof modes[number]>("Claim check");
  return <div className="min-w-0 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-[#eef3ef] px-4 py-3 sm:px-5">
      <span className="inline-flex items-center gap-2 text-sm font-semibold"><GitBranch className="h-4 w-4 text-emerald-800" aria-hidden /> Parcel Ledger</span>
      <span className="text-xs font-medium text-slate-600">Synthetic example</span>
    </div>
    <div role="group" aria-label="Preview views" className="grid grid-cols-3 gap-1 border-b border-slate-200 p-2">
      {modes.map((item) => <button key={item} type="button" aria-pressed={mode === item} onClick={() => setMode(item)}
        className={`min-h-10 rounded px-1 text-xs font-semibold transition-colors sm:text-sm ${mode === item ? "bg-emerald-50 text-emerald-950" : "text-slate-600 hover:bg-slate-50"}`}>{item}</button>)}
    </div>
    <div className="min-h-[18.5rem] p-4 text-sm sm:p-5" aria-live="polite">
      {mode === "Sources" && <>
        <h2 className="text-base font-semibold">Project source excerpts</h2>
        <ul className="mt-2 divide-y divide-slate-200">
          {project.evidence.slice(0, 3).map((source) => <li key={source.id} className="py-2">
            <p className="flex items-center gap-2 break-all font-semibold"><FileText className="h-4 w-4 shrink-0 text-emerald-800" aria-hidden />{source.title}</p>
            <p className="mt-1 leading-5 text-slate-600">{source.text}</p>
          </li>)}
        </ul>
      </>}
      {mode === "Role fit" && <>
        <h2 className="text-base font-semibold">Technical role fit <span className="text-emerald-800">{fit.score}%</span></h2>
        <ul className="mt-2 divide-y divide-slate-200">
          {fit.rows.map((row) => <li key={row.skill} className="flex justify-between gap-3 py-2"><span>{row.skill}</span><span className="text-slate-600">{row.status}</span></li>)}
        </ul>
      </>}
      {mode === "Claim check" && <>
        <h2 className="text-base font-semibold">Resume draft review</h2>
        <p className="mt-3 leading-6 text-slate-700">{sampleVault.asset} <mark className="rounded bg-rose-100 px-1 text-rose-900">Reduced latency by 47%.</mark></p>
        <p className="mt-2 text-sm text-rose-900">{claims.at(-1)?.reason}</p>
        <div className="mt-4 border-t border-slate-200 pt-3">
          <h3 className="font-semibold text-emerald-900">Safer draft with confirmed contribution</h3>
          <p className="mt-2 leading-6 text-slate-700">{sampleVault.asset}</p>
          <p className="mt-2 text-xs font-medium text-slate-600">Project context from sample source excerpts</p>
        </div>
      </>}
    </div>
  </div>;
}
