"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, Check, ExternalLink, FileText, GitBranch, LoaderCircle, ScanText, Target, MessagesSquare, Archive } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { buttonStyles } from "@/components/ui/button";
import { checkBullet, matchJob, type Evidence } from "@/lib/evidence/engine";
import { sampleVault } from "@/lib/evidence/sample";
import { ClaimExcerpt, ClaimInspector, MatchOverview, ProjectOverview } from "./report";
import styles from "./workspace.module.css";
import { clearVault, emptyVault, readVault, saveVault, type Vault } from "@/lib/evidence/vault";

const nav = [
  ["project", "Repository evidence", GitBranch],
  ["match", "Job match", Target],
  ["verify", "Claim review", ScanText],
  ["interview", "Interview prep", MessagesSquare],
  ["vault", "Evidence vault", Archive],
] as const;
type Section = typeof nav[number][0];

const tone: Record<string, string> = {
  Supported: "bg-emerald-100 text-emerald-900",
  Matched: "bg-emerald-100 text-emerald-900",
  "Partially supported": "bg-amber-100 text-amber-950",
  Partial: "bg-amber-100 text-amber-950",
  Unsupported: "bg-rose-100 text-rose-900",
  Contradicted: "bg-rose-100 text-rose-900",
  Missing: "bg-rose-100 text-rose-900",
};

function Status({ children }: { children: string }) {
  return <span className={`inline-block rounded px-2 py-1 text-xs font-semibold ${tone[children] ?? "bg-slate-100 text-slate-700"}`}>{children}</span>;
}

function Sources({ sources }: { sources: Evidence[] }) {
  return <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-sm">
    {sources.map(({ id, url, title }) => <li key={id} className="max-w-full break-all">
      {url ? <a href={url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium text-emerald-800 underline underline-offset-4">
        {title}<ExternalLink className="h-3 w-3 shrink-0" aria-hidden />
      </a> : <span className="text-slate-600">{title}</span>}
    </li>)}
  </ul>;
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="grid gap-2 text-sm font-semibold text-slate-900">{label}{children}</label>;
}

export function EvidenceWorkspace() {
  const [vault, setVault] = useState<Vault>(emptyVault);
  const [sample, setSample] = useState<Vault | null>(null);
  const [ready, setReady] = useState(false);
  const [storageFailed, setStorageFailed] = useState(false);
  const [section, setSection] = useState<Section>("project");
  const panel = useRef<HTMLElement>(null);
  const focusReport = useRef(false);
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState<"import" | "draft" | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [clearPending, setClearPending] = useState(false);
  const [consent, setConsent] = useState(false);
  const [showReview, setShowReview] = useState(false);
  const [activeClaim, setActiveClaim] = useState(0);
  const [original, setOriginal] = useState("");
  const [showMatch, setShowMatch] = useState(false);
  const [matchFilter, setMatchFilter] = useState<"All requirements" | "Gaps" | "Matched">("All requirements");
  const state = sample ?? vault;
  const project = state.project;
  const selected = (project?.evidence ?? []).filter(({ id }) => state.selectedIds.includes(id));
  const personal: Evidence = { id: "candidate", title: "Your confirmed contribution (self-reported)", text: state.contribution, kind: "self-reported" };
  const evidence = state.confirmed && state.contribution.trim() ? [...selected, personal] : selected;
  const fit = showMatch ? matchJob(state.posting, evidence) : null;
  const candidateFit = fit ? matchJob(state.posting, evidence.filter(({ kind }) => kind === "self-reported")) : null;
  const claims = showReview ? checkBullet(state.bullet, evidence, state.confirmed) : [];
  const safeContribution = state.confirmed && state.contribution.trim() &&
    !checkBullet(state.contribution, evidence, true).some(({ status }) => status === "Contradicted");
  const sampleActive = Boolean(sample);

  useEffect(() => {
    setVault(readVault());
    if (new URLSearchParams(location.search).get("demo") === "1") setSample(sampleVault);
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      if (vault !== emptyVault) saveVault(localStorage, vault);
      setStorageFailed(false);
    } catch { setStorageFailed(true); }
  }, [ready, vault]);

  useEffect(() => {
    if (!focusReport.current) return;
    focusReport.current = false;
    const heading = panel.current?.querySelector<HTMLElement>("h2");
    heading?.focus({ preventScroll: true });
    heading?.scrollIntoView({ block: "nearest" });
  }, [section]);

  function update(change: Partial<Vault>) {
    const set = sample ? setSample : setVault;
    set({ ...state, ...change });
    setNotice("");
  }

  function select(next: Section) {
    focusReport.current = next !== section;
    setSection(next);
    setActiveClaim(0);
    if (next === "match") setMatchFilter("All requirements");
    if (sample && next === "match") setShowMatch(true);
    if (sample && next === "verify") setShowReview(true);
    setError("");
    setNotice("");
    setClearPending(false);
  }

  function toggleSample() {
    const currentUrl = new URL(location.href);
    if (sample) currentUrl.searchParams.delete("demo");
    else currentUrl.searchParams.set("demo", "1");
    window.history.replaceState(null, "", currentUrl);
    setSample(sample ? null : sampleVault);
    setOriginal("");
    setShowMatch(false);
    setShowReview(false);
    setConsent(false);
    select("project");
  }

  async function importProject(event: FormEvent) {
    event.preventDefault();
    setBusy("import");
    setError("");
    try {
      const res = await fetch("/api/evidence/import", {
        method: "POST", headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(27_000), body: JSON.stringify({ url }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "The repository could not be imported.");
      const report = data as NonNullable<Vault["project"]>;
      update({ project: report, selectedIds: report.evidence.slice(0, 8).map(({ id }) => id), confirmed: false, contribution: "", asset: "", bullet: "", citationIds: [] });
      setShowReview(false);
      setOriginal("");
      setConsent(false);
      setNotice(`Imported ${report.evidence.length} source excerpts.`);
    } catch (failure) {
      setError(failure instanceof Error && failure.name !== "TimeoutError" ? failure.message : "Import timed out. Try again.");
    } finally { setBusy(null); }
  }

  async function draft() {
    setBusy("draft");
    setError("");
    try {
      const res = await fetch("/api/evidence/draft", {
        method: "POST", headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(31_000),
        body: JSON.stringify({ contribution: state.contribution, sources: selected.map(({ id, text }) => ({ id, text })) }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "The bullet could not be drafted.");
      update({ bullet: data.bullet, asset: data.bullet, citationIds: data.sourceIds });
      setOriginal("");
      setActiveClaim(0);
      setShowReview(true);
      setConsent(false);
      setNotice("Draft ready for review.");
    } catch (failure) {
      setError(failure instanceof Error && failure.name !== "TimeoutError" ? failure.message : "Drafting timed out. Try again.");
    } finally { setBusy(null); }
  }

  return (
    <div className={styles.workspace}>
      <header className={styles.header}>
        <div className={`container-shell ${styles.headerInner}`}>
          <div>
            <h1>Career evidence workspace</h1>
            <p>Connect project sources to the role requirements and claims in your application.</p>
          </div>
          <button type="button" className={buttonStyles({ variant: "secondary" })} disabled={!ready || Boolean(busy)} onClick={toggleSample}>
            {sampleActive ? "Exit sample" : "Open recruiter demo"}
          </button>
        </div>
      </header>
      <div className="container-shell">
        {sampleActive && <p className={styles.sample}>
          Synthetic sample. Source excerpts and the draft are prewritten. Skill matching and claim checks run in your browser.
        </p>}
        <div className={styles.layout}>
          <aside className={styles.rail}>
            <div className={styles.railInner}>
            <div className={styles.context}>
              <p>Active project</p>
              <strong>{project?.name ?? "No repository imported"}</strong>
              {project && <small>{selected.length} of {project.evidence.length} sources selected</small>}
            </div>
            <nav aria-label="Evidence workflow" className={styles.nav}>
              {nav.map(([id, label, Icon]) => <button key={id} type="button" onClick={() => select(id)} aria-current={section === id ? "step" : undefined} disabled={Boolean(busy)}>
                <Icon size={16} aria-hidden />{label}
              </button>)}
            </nav>
            <div className="mt-5 border-t border-slate-200 pt-4 text-sm">
              <Link href="/tools" className="font-semibold text-emerald-800 hover:underline">All application tools</Link>
              {!sampleActive && vault !== emptyVault && <div className="mt-4 text-xs text-slate-600">
                <p role="status">{storageFailed ? "Storage unavailable. Changes are only in this tab." : "Vault saved in this browser."}</p>
                {!clearPending ? <button type="button" disabled={Boolean(busy)} onClick={() => setClearPending(true)} className="mt-2 underline underline-offset-4">Clear vault</button> :
                  <div className="mt-2 space-y-2">
                    <p>Remove saved sources, notes and drafts?</p>
                    <div className="flex gap-3">
                      <button type="button" onClick={() => setClearPending(false)} className="underline">Cancel</button>
                      <button type="button" disabled={Boolean(busy)} className="font-semibold text-rose-800 underline" onClick={() => {
                        try { clearVault(localStorage); }
                        catch { setError("Could not remove saved data. Clear this site’s storage in browser settings."); return; }
                        setVault(emptyVault); setClearPending(false); setConsent(false);
                        setOriginal(""); setUrl("");
                        setShowMatch(false); setShowReview(false); select("project");
                        setNotice("Vault cleared.");
                      }}>Clear saved data</button>
                    </div>
                  </div>}
              </div>}
            </div>
            </div>
          </aside>
          <section ref={panel} aria-label={nav.find(([id]) => id === section)?.[1]} aria-busy={Boolean(busy)} className={styles.panel}>
            {error && <p role="alert" className="mb-5 rounded border border-rose-200 bg-rose-50 p-3 text-sm text-rose-950">{error}</p>}
            <p role="status" className={notice ? "mb-4 text-sm font-medium text-emerald-800" : "sr-only"}>{notice}</p>
            {section === "project" && <>
              <h2 tabIndex={-1}>Repository evidence</h2>
              {!sampleActive && <form onSubmit={importProject} className="mt-5 grid items-end gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
                <Field label="Public GitHub repository">
                  <Input type="url" required maxLength={260} value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://github.com/owner/repository" disabled={Boolean(busy)} />
                </Field>
                <button type="submit" className={buttonStyles()} disabled={Boolean(busy) || !ready}>
                  {busy === "import" && <LoaderCircle className="h-4 w-4 motion-safe:animate-spin" aria-hidden />}
                  {busy === "import" ? "Importing sources" : "Import repository"}
                </button>
              </form>}
              {!project ? <p className="mt-6 border-t border-slate-200 pt-5 text-sm leading-6 text-slate-600">Import a public repository to inspect its languages, architecture and documented results. Only the repository address is sent to GitHub.</p> :
                <div className="mt-6 space-y-6">
                  <ProjectOverview project={project} contribution={state.contribution} confirmed={state.confirmed} />
                  <div className="space-y-3">
                    <h3 className="font-semibold">Evidence sources <span className="font-normal text-slate-600">({selected.length} of 8 allowed)</span></h3>
                    {project.evidence.map((source) => {
                      const checked = state.selectedIds.includes(source.id);
                      return <details key={source.id} className="rounded-md border border-slate-200">
                        <summary className="cursor-pointer break-all px-3 py-3 text-sm font-semibold">{source.title}</summary>
                        <div className="border-t border-slate-200 px-3 py-3">
                          <p className="whitespace-pre-wrap break-words text-sm leading-6 text-slate-700">{source.text}</p>
                          <Sources sources={[source]} />
                          <label className="mt-3 flex items-center gap-2 text-sm">
                            <input type="checkbox" aria-label={"Include in analysis: " + source.title} checked={checked} disabled={Boolean(busy) || (!checked && selected.length >= 8)} onChange={() => {
                              update({ selectedIds: checked ? state.selectedIds.filter((id) => id !== source.id) : [...state.selectedIds, source.id] });
                              setConsent(false);
                            }} /> Include in analysis
                          </label>
                        </div>
                      </details>;
                    })}
                    {project.limitations.map((item) => <p key={item} className="text-xs leading-5 text-slate-600">{item}</p>)}
                  </div>
                  <button type="button" className={buttonStyles()} disabled={Boolean(busy)} onClick={() => select("match")}>Match a role <ArrowRight className="h-4 w-4" aria-hidden /></button>
                </div>}
            </>}
            {section === "match" && <>
              <h2 tabIndex={-1}>Job match</h2>
              <form className="mt-5 space-y-3" onSubmit={(event) => { event.preventDefault(); setShowMatch(true); }}>
                <Field label="Job description">
                  <Textarea required rows={5} maxLength={6000} placeholder="Paste required and preferred qualifications." value={state.posting} onChange={(event) => { update({ posting: event.target.value }); setShowMatch(false); }} />
                </Field>
                <button className={buttonStyles()} type="submit">Compare requirements</button>
              </form>
              {fit && <div className="mt-6 border-t border-slate-200 pt-5">
                {fit.score === null ? <p role="status" className="text-sm text-slate-700">No recognized technical requirements. Add the technical qualifications from the posting.</p> : <>
                  <MatchOverview fit={fit} candidate={state.confirmed ? candidateFit?.score : null} />
                  <p className="my-4 text-sm leading-6 text-slate-600">Required skills weigh twice as much as preferred skills. Direct matches receive full credit and related skills receive half. This lexical score measures technical fit. It does not estimate hiring probability or ATS results.</p>
                  <div role="group" aria-label="Filter requirements" className={styles.filters}>
                    {(["All requirements", "Gaps", "Matched"] as const).map((item) => (
                      <button key={item} type="button" aria-pressed={matchFilter === item} onClick={() => setMatchFilter(item)}>{item}</button>
                    ))}
                  </div>
                  <ul className="divide-y divide-slate-200">
                    {fit.rows.filter((row) => matchFilter === "All requirements" || (matchFilter === "Matched" ? row.credit === 1 : row.credit < 1)).map((row) => <li key={row.skill} className="py-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="font-semibold">{row.skill} <span className="text-xs font-normal text-slate-600">{row.weight === 2 ? "Required" : "Preferred"}</span></h3>
                        <Status>{row.status}</Status>
                      </div>
                      <p className="mt-1 text-sm text-slate-700">{row.reason} {row.credit < 1 && "Add proof only if you actually used this skill."}</p>
                      <Sources sources={row.sources} />
                    </li>)}
                  </ul>
                  {matchFilter !== "All requirements" && !fit.rows.some((row) => matchFilter === "Matched" ? row.credit === 1 : row.credit < 1) &&
                    <p role="status" className="py-4 text-sm text-slate-600">No requirements in this view.</p>}
                  <button type="button" className={buttonStyles()} onClick={() => select("verify")}>Review resume claims <ArrowRight className="h-4 w-4" aria-hidden /></button>
                </>}
              </div>}
            </>}
            {section === "verify" && <>
              <h2 tabIndex={-1}>Claim review</h2>
              <p className="mt-2 text-sm leading-6 text-slate-600">Sources describe the project. Confirm your own role, dates and results before using a claim.</p>
              <div className={`mt-4 ${styles.verifyInput}`}>
                <div className="min-w-0 space-y-3">
                <Field label="Your contribution"><Textarea rows={2} value={state.contribution} disabled={Boolean(busy)} maxLength={1000} onChange={(event) => { update({ contribution: event.target.value, confirmed: false, asset: "", citationIds: [] }); setConsent(false); setOriginal(""); }} /></Field>
                <label className="flex items-start gap-2 text-sm"><input className="mt-1" type="checkbox" checked={state.confirmed} disabled={!state.contribution.trim() || Boolean(busy)} onChange={(event) => {
                  update({ confirmed: event.target.checked, asset: "", citationIds: [] });
                  setConsent(false); setOriginal("");
                }} /> I confirm this describes my contribution.</label>
                </div>
                <div className="min-w-0 space-y-3">
                <Field label="Resume bullet to check"><Textarea rows={2} value={state.bullet} disabled={Boolean(busy)} maxLength={1200} onChange={(event) => { update({ bullet: event.target.value }); setShowReview(false); setOriginal(""); }} /></Field>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={buttonStyles()} onClick={() => { setActiveClaim(0); setShowReview(true); }} disabled={!state.bullet.trim() || Boolean(busy)}>Check claims</button>
                  {sampleActive && state.bullet !== sampleVault.bullet && <button type="button" className={buttonStyles({ variant: "secondary" })} onClick={() => {
                    update({ bullet: sampleVault.bullet }); setShowReview(true); setActiveClaim(1); setOriginal("");
                  }}>Restore sample draft</button>}
                </div>
              </div>
                </div>
              <ClaimInspector claims={claims} selected={activeClaim} onSelect={setActiveClaim} status={(value) => <Status>{value}</Status>} />
              {(original || showReview && safeContribution && claims.some(({ status }) => status === "Unsupported" || status === "Contradicted" || status === "Partially supported")) &&
                <div className={styles.compare}>
                  <div className={styles.originalDraft}>
                    <h3 className="text-sm font-semibold">Original draft</h3>
                    <p>{original || state.bullet}</p>
                  </div>
                  <div className={styles.saferDraft}>
                    <h3 className="text-sm font-semibold">Safer version</h3>
                    <p>{state.contribution}</p>
                    <p className="text-xs">Based on your confirmed contribution.</p>
                    {!original && <button type="button" className="mt-3 font-semibold text-emerald-900 underline" aria-disabled={Boolean(busy)} disabled={Boolean(busy)} onClick={() => {
                      setOriginal(state.bullet);
                      setActiveClaim(0);
                      update({ bullet: state.contribution, asset: state.contribution, citationIds: [] });
                      setNotice("Safer version applied.");
                    }}>Use confirmed contribution</button>}
                  </div>
                </div>}
              {!sampleActive && safeContribution && selected.length > 0 && <div className="mt-6 border-t border-slate-200 pt-5">
                <label className="flex items-start gap-2 text-sm leading-6"><input type="checkbox" className="mt-1" checked={consent} disabled={Boolean(busy)} onChange={(event) => setConsent(event.target.checked)} />
                  Send my confirmed contribution and {selected.length} selected excerpts to Groq to draft one bullet.</label>
                <button type="button" className={buttonStyles({ className: "mt-3", variant: "secondary" })} onClick={draft} disabled={!consent || Boolean(busy)}>
                  {busy === "draft" ? "Drafting bullet" : "Draft with AI"}
                </button>
              </div>}
              {state.asset && <div className="mt-6 border-t border-slate-200 pt-5">
                <h3 className="font-semibold">{sampleActive ? "Sample resume asset" : "Saved resume asset"}</h3>
                <p className="mt-2 break-words text-sm leading-6">{state.asset}</p>
                {state.citationIds.length > 0 && <div className="mt-3 text-sm">Draft citations suggested by AI <Sources sources={(project?.evidence ?? []).filter(({ id }) => state.citationIds.includes(id))} /></div>}
                <button type="button" className={buttonStyles({ className: "mt-3", variant: "secondary" })} onClick={async () => {
                  try { await navigator.clipboard.writeText(state.asset); setNotice("Asset copied."); }
                  catch { setNotice("Copy unavailable. Select the asset text to copy it."); }
                }}><Check className="h-4 w-4" aria-hidden /> Copy asset</button>
                {!sampleActive && <div className="mt-4 flex flex-wrap gap-4 text-sm">
                  {[
                    ["resume-bullet-generator", "Resume bullets"], ["project-to-resume", "Project summary"],
                    ["linkedin-headline-generator", "LinkedIn"], ["cover-letter-generator", "Cover letter"],
                  ].map(([slug, label]) => <Link key={slug} href={`/tools/${slug}?evidence=1`} className="font-semibold text-emerald-800 underline">{label}</Link>)}
                </div>}
              </div>}
            </>}
            {section === "vault" && <>
              <h2 tabIndex={-1}>Evidence vault</h2>
              <p className="mt-2 text-sm leading-6 text-slate-600">{sampleActive ? "Synthetic sample. Changes here stay in this session." : "One project is stored in this browser. Importing another repository replaces it."}</p>
              {project && <div className="mt-5"><ProjectOverview project={project} contribution={state.contribution} confirmed={state.confirmed} /></div>}
              <dl className="mt-5 divide-y divide-slate-200 border-y border-slate-200 text-sm">
                <div className="py-3"><dt className="font-semibold">Saved job description</dt><dd className="mt-2 whitespace-pre-wrap break-words text-slate-700">{state.posting || "No role saved."}</dd></div>
                <div className="py-3"><dt className="font-semibold">Saved resume asset</dt><dd className="mt-2 break-words text-slate-700">{state.asset || "No draft saved."}</dd></div>
              </dl>
              <button type="button" className={buttonStyles({ className: "mt-4", variant: "secondary" })} onClick={() => select("project")}>View repository sources</button>
            </>}
            {section === "interview" && <>
              <h2 tabIndex={-1}>Interview prep</h2>
              <p className="mt-2 text-sm text-slate-600">Practice prompts drawn from the selected source types.</p>
              {!selected.length && <p className="mt-5 text-sm">Import a repository and select excerpts to anchor your practice.</p>}
              <div className={styles.interview}>{selected.slice(0, 5).map((source) => <article key={source.id}>
                <h3 className="flex items-start gap-2 break-words font-semibold"><FileText className="mt-0.5 h-4 w-4 shrink-0 text-emerald-800" aria-hidden />
                  {/test|workflow/i.test(source.title) ? "What failure does this check catch, and what would you test next?" : "What decision or trade-off can you explain from this source?"}</h3>
                <p className="mt-2 text-sm leading-6 text-slate-600">Name the problem, cite the implementation or check, explain your contribution, then describe how you would verify the outcome.</p>
                <details className="mt-2 text-sm">
                  <summary className="cursor-pointer font-medium text-emerald-900">View source and answer outline</summary>
                  <ClaimExcerpt source={source} />
                  {state.confirmed && <p className="mt-2 text-sm leading-6 text-slate-700">Your contribution: {state.contribution}</p>}
                </details>
              </article>)}</div>
              {selected.length > 0 && <p className="mt-5 text-sm text-slate-700">Follow-up: Which part did you personally change, and what would you do differently?</p>}
            </>}
          </section>
        </div>
      </div>
    </div>
  );
}
