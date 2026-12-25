"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, CircleAlert, FileText, GitBranch } from "lucide-react";
import { matchJob } from "@/lib/evidence/engine";
import { sampleVault } from "@/lib/evidence/sample";
import { MatchBar } from "./report";
import styles from "./preview.module.css";

const modes = ["Sources", "Claim check", "Role fit"] as const;
const project = sampleVault.project!;
const fit = matchJob(sampleVault.posting, project.evidence);

export function EvidencePreview() {
  const [mode, setMode] = useState<typeof modes[number]>("Claim check");
  const [corrected, setCorrected] = useState(false);

  return (
    <div className={styles.window}>
      <div className={styles.toolbar}>
        <span><GitBranch size={16} aria-hidden /> Parcel Ledger</span>
        <small>Synthetic example</small>
      </div>
      <div role="group" aria-label="Preview views" className={styles.tabs}>
        {modes.map((item) => (
          <button key={item} type="button" aria-pressed={mode === item} onClick={() => setMode(item)}>
            {item}
          </button>
        ))}
      </div>
      <div key={mode} className={styles.content}>
        {mode === "Sources" && <>
          <h2>Project source excerpts</h2>
          <div className={styles.sourceColumns}>
            {project.evidence.slice(0, 3).map((source) => (
              <article key={source.id}>
                <h3><FileText size={14} aria-hidden />{source.title}</h3>
                <p>{source.text}</p>
              </article>
            ))}
          </div>
        </>}
        {mode === "Role fit" && <>
          <h2>Technical role fit <strong>{fit.score}%</strong></h2>
          <MatchBar rows={fit.rows} />
          <ul className={styles.requirements}>
            {fit.rows.map((row) => <li key={row.skill}><span>{row.skill}</span><span>{row.status}</span></li>)}
          </ul>
        </>}
        {mode === "Claim check" && (
          <div className={styles.trace}>
            <div>
              <h2>Resume draft</h2>
              <p className={styles.draft} aria-live="polite">
                {sampleVault.asset} {!corrected && <mark>Reduced latency by 47%.</mark>}
              </p>
              <button type="button" className={styles.rewrite} onClick={() => setCorrected((value) => !value)}>
                {corrected ? "Show original draft" : "Apply safer wording"} <ArrowRight size={14} aria-hidden />
              </button>
            </div>
            <div className={styles.findings}>
              <h2>Evidence review</h2>
              <p><Check size={16} aria-hidden /><span><strong>Project context found</strong> TypeScript and PostgreSQL appear in the source excerpts.</span></p>
              {corrected
                ? <p><Check size={16} aria-hidden /><span><strong>Unsupported metric removed</strong> The draft now uses only the sample contribution.</span></p>
                : <p><CircleAlert size={16} aria-hidden /><span><strong>Unsupported metric</strong> No excerpt shows a 47% latency reduction.</span></p>}
            </div>
          </div>
        )}
      </div>
      <div className={styles.bottom}>
        <span>Repository evidence <ArrowRight size={12} aria-hidden /> Application draft</span>
        <Link href="/workspace?demo=1">Open full demo <ArrowRight size={14} aria-hidden /></Link>
      </div>
    </div>
  );
}
