"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, Check, ExternalLink, FileText, GitBranch, LoaderCircle } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { buttonStyles } from "@/components/ui/button";
import { checkBullet, matchJob, type Evidence } from "@/lib/evidence/engine";
import { sampleVault } from "@/lib/evidence/sample";
import { clearVault, emptyVault, readVault, saveVault, type Vault } from "@/lib/evidence/vault";

const nav = [
  ["project", "Repository evidence"],
  ["match", "Job match"],
  ["verify", "Claim review"],
  ["interview", "Interview prep"],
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
  const [section, setSection] = useState<Section>("project");
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState<"import" | "draft" | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [clearPending, setClearPending] = useState(false);
  const [consent, setConsent] = useState(false);
  const [showReview, setShowReview] = useState(false);
  const [showMatch, setShowMatch] = useState(false);
  const state = sample ?? vault;
  const project = state.project;
  const selected = (project?.evidence ?? []).filter(({ id }) => state.selectedIds.includes(id));
  const personal: Evidence = { id: "candidate", title: "Your confirmed contribution", text: state.contribution, kind: "self-reported" };
  const evidence = state.confirmed && state.contribution.trim() ? [...selected, personal] : selected;
  const fit = showMatch ? matchJob(state.posting, evidence) : null;
  const candidateFit = fit ? matchJob(state.posting, evidence.filter(({ kind }) => kind === "self-reported")) : null;
  const claims = showReview ? checkBullet(state.bullet, evidence, state.confirmed) : [];
  const safeContribution = state.confirmed && state.contribution.trim() &&
    !checkBullet(state.contribution, evidence, true).some(({ status }) => status === "Contradicted");
  const sampleActive = Boolean(sample);

  useEffect(() => {
    setVault(readVault(localStorage));
    if (new URLSearchParams(location.search).get("demo") === "1") setSample(sampleVault);
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    try { saveVault(localStorage, vault); }
    catch { setNotice("Browser storage is unavailable. Your current work is kept in this tab."); }
  }, [ready, vault]);

  function update(change: Partial<Vault>) {
    const set = sample ? setSample : setVault;
    set({ ...state, ...change });
    setNotice("");
  }

  function select(next: Section) {
    setSection(next);
    setError("");
    setNotice("");
    setClearPending(false);
  }

  function toggleSample() {
    setSample(sample ? null : sampleVault);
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
      setShowReview(true);
      setConsent(false);
      setNotice("Draft ready for review.");
    } catch (failure) {
      setError(failure instanceof Error && failure.name !== "TimeoutError" ? failure.message : "Drafting timed out. Try again.");
    } finally { setBusy(null); }
  }

  return (
    <div className="bg-[#f8f9f7] text-slate-950">
      <div className="container-shell py-8 sm:py-12">
        <div className="flex flex-wrap items-end justify-between gap-5 border-b border-slate-200 pb-6">
          <div>
            <h1 className="text-3xl font-semibold sm:text-4xl">Career evidence workspace</h1>
            <p className="mt-2 max-w-xl text-sm leading-6 text-slate-600">Connect project sources to the role requirements and claims in your application.</p>
          </div>
          <button type="button" className={buttonStyles({ variant: "secondary" })} disabled={!ready || Boolean(busy)} onClick={toggleSample}>
            {sampleActive ? "Exit sample" : "Open recruiter demo"}
          </button>
        </div>
        {sampleActive && <p className="mt-5 border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-950">
          Synthetic sample. Source excerpts and the draft are prewritten. Skill matching and claim checks run in your browser.
        </p>}
        <div className="mt-6 grid gap-7 lg:grid-cols-[14rem_minmax(0,1fr)]">
          <aside className="min-w-0">
            <nav aria-label="Evidence workflow" className="grid grid-cols-2 gap-2 lg:grid-cols-1">
              {nav.map(([id, label], index) => <button key={id} type="button" onClick={() => select(id)} aria-current={section === id ? "step" : undefined} disabled={Boolean(busy)}
                className={`flex min-h-12 items-center gap-2 rounded-md border px-3 py-2 text-left text-sm font-medium transition-colors ${section === id ? "border-emerald-200 bg-emerald-50 text-emerald-950" : "border-transparent text-slate-700 hover:bg-white"}`}>
                <span className="text-xs tabular-nums text-slate-500">{index + 1}</span>{label}
              </button>)}
            </nav>
            <div className="mt-5 border-t border-slate-200 pt-4 text-sm">
              <Link href="/tools" className="font-semibold text-emerald-800 hover:underline">All application tools</Link>
              {!sampleActive && project && <div className="mt-4 text-xs text-slate-600">
                <p>Vault saved in this browser.</p>
                {!clearPending ? <button type="button" disabled={Boolean(busy)} onClick={() => setClearPending(true)} className="mt-2 underline underline-offset-4">Clear vault</button> :
                  <div className="mt-2 space-y-2">
                    <p>Remove saved sources, notes and drafts?</p>
                    <div className="flex gap-3">
                      <button type="button" onClick={() => setClearPending(false)} className="underline">Cancel</button>
                      <button type="button" disabled={Boolean(busy)} className="font-semibold text-rose-800 underline" onClick={() => {
                        try { clearVault(localStorage); } catch { /* State can still be cleared. */ }
                        setVault(emptyVault); setClearPending(false); setConsent(false);
                        setShowMatch(false); setShowReview(false); select("project");
                        setNotice("Vault cleared.");
                      }}>Clear saved data</button>
                    </div>
                  </div>}
              </div>}
            </div>
          </aside>
          <section aria-label={nav.find(([id]) => id === section)?.[1]} aria-busy={Boolean(busy)} className="min-w-0 rounded-lg border border-slate-200 bg-white p-4 sm:p-7">
            {error && <p role="alert" className="mb-5 rounded border border-rose-200 bg-rose-50 p-3 text-sm text-rose-950">{error}</p>}
            <p role="status" className={notice ? "mb-4 text-sm font-medium text-emerald-800" : "sr-only"}>{notice}</p>
            {section === "project" && <>
              <h2 className="text-2xl font-semibold">Repository evidence</h2>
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
                  <div className="border-y border-slate-200 py-4">
                    <div className="flex flex-wrap items-center gap-3">
                      <GitBranch className="h-4 w-4 text-emerald-800" aria-hidden />
                      <h3 className="break-all text-lg font-semibold">{project.name}</h3>
                      {project.commit && <a href={`${project.url}/tree/${project.commit}`} target="_blank" rel="noreferrer" className="font-mono text-xs text-emerald-800 underline">{project.commit.slice(0, 8)}</a>}
                    </div>
                    <p className="mt-2 text-sm leading-6 text-slate-700">{project.description || "No repository description was available."}</p>
                    <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
                      <div><dt className="font-semibold">Languages</dt><dd className="mt-1 text-slate-600">{project.languages.join(", ") || "Unavailable"}</dd></div>
                      <div><dt className="font-semibold">Architecture</dt><dd className="mt-1 break-words text-slate-600">{project.directories.join(", ") || "No top-level directories identified"}</dd></div>
                      <div><dt className="font-semibold">Recognized skills</dt><dd className="mt-1 text-slate-600">{project.skills.join(", ") || "None recognized"}</dd></div>
                      <div><dt className="font-semibold">Engineering scope</dt><dd className="mt-1 text-slate-600">{project.checks.length} API, test or delivery files identified in the selected tree.</dd></div>
                    </dl>
                  </div>
                  <div className="space-y-3">
                    <h3 className="font-semibold">Evidence sources <span className="font-normal text-slate-600">({selected.length} selected)</span></h3>
                    {project.evidence.map((source) => {
                      const checked = state.selectedIds.includes(source.id);
                      return <details key={source.id} className="rounded-md border border-slate-200">
                        <summary className="cursor-pointer break-all px-3 py-3 text-sm font-semibold">{source.title}</summary>
                        <div className="border-t border-slate-200 px-3 py-3">
                          <p className="whitespace-pre-wrap break-words text-sm leading-6 text-slate-700">{source.text}</p>
                          <Sources sources={[source]} />
                          <label className="mt-3 flex items-center gap-2 text-sm">
                            <input type="checkbox" checked={checked} disabled={!checked && selected.length >= 8} onChange={() => {
                              update({ selectedIds: checked ? state.selectedIds.filter((id) => id !== source.id) : [...state.selectedIds, source.id] });
                              setConsent(false);
                            }} /> Include in analysis
                          </label>
                        </div>
                      </details>;
                    })}
                    {project.limitations.map((item) => <p key={item} className="text-xs leading-5 text-slate-600">{item}</p>)}
                  </div>
                  <button type="button" className={buttonStyles()} onClick={() => select("match")}>Match a role <ArrowRight className="h-4 w-4" aria-hidden /></button>
                </div>}
            </>}
            {section === "match" && <>
              <h2 className="text-2xl font-semibold">Job match</h2>
              <form className="mt-5 space-y-3" onSubmit={(event) => { event.preventDefault(); setShowMatch(true); }}>
                <Field label="Job description">
                  <Textarea required rows={5} maxLength={6000} placeholder="Paste required and preferred qualifications." value={state.posting} onChange={(event) => { update({ posting: event.target.value }); setShowMatch(false); }} />
                </Field>
                <button className={buttonStyles()} type="submit">Compare requirements</button>
              </form>
              {fit && <div className="mt-6 border-t border-slate-200 pt-5">
                {fit.score === null ? <p role="status" className="text-sm text-slate-700">No recognized technical requirements. Add the technical qualifications from the posting.</p> : <>
                  <div className="flex flex-wrap gap-6">
                    <div><p className="text-sm text-slate-600">Technical role fit</p><p className="text-3xl font-semibold tabular-nums">{fit.score}%</p></div>
                    <div><p className="text-sm text-slate-600">Repository evidence coverage</p><p className="text-3xl font-semibold tabular-nums">{fit.coverage}%</p></div>
                    {state.confirmed && <div><p className="text-sm text-slate-600">Candidate notes alone</p><p className="text-3xl font-semibold tabular-nums">{candidateFit?.score}%</p></div>}
                  </div>
                  <p className="my-4 text-sm leading-6 text-slate-600">Required skills weigh twice as much as preferred skills. Direct matches receive full credit and related skills receive half. This score measures lexical match, separate from resume quality or ATS outcomes.</p>
                  <ul className="divide-y divide-slate-200">
                    {fit.rows.map((row) => <li key={row.skill} className="py-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="font-semibold">{row.skill} <span className="text-xs font-normal text-slate-600">{row.weight === 2 ? "Required" : "Preferred"}</span></h3>
                        <Status>{row.status}</Status>
                      </div>
                      <p className="mt-1 text-sm text-slate-700">{row.reason} {row.credit < 1 && "Add proof only if you actually used this skill."}</p>
                      <Sources sources={row.sources} />
                    </li>)}
                  </ul>
                  <button type="button" className={buttonStyles()} onClick={() => select("verify")}>Review resume claims <ArrowRight className="h-4 w-4" aria-hidden /></button>
                </>}
              </div>}
            </>}
            {section === "verify" && <>
              <h2 className="text-2xl font-semibold">Claim review</h2>
              <p className="mt-2 text-sm leading-6 text-slate-600">Sources describe the project. Confirm your own role, dates and results before using a claim.</p>
              <div className="mt-5 grid gap-4">
                <Field label="Your contribution"><Textarea rows={3} value={state.contribution} disabled={Boolean(busy)} maxLength={1000} onChange={(event) => { update({ contribution: event.target.value, confirmed: false, asset: "", citationIds: [] }); setConsent(false); }} /></Field>
                <label className="flex items-start gap-2 text-sm"><input className="mt-1" type="checkbox" checked={state.confirmed} disabled={!state.contribution.trim() || Boolean(busy)} onChange={(event) => { update({ confirmed: event.target.checked }); setConsent(false); }} /> I confirm this describes my contribution.</label>
                <Field label="Resume bullet to check"><Textarea rows={3} value={state.bullet} disabled={Boolean(busy)} maxLength={1200} onChange={(event) => { update({ bullet: event.target.value }); setShowReview(false); }} /></Field>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={buttonStyles()} onClick={() => setShowReview(true)} disabled={!state.bullet.trim() || Boolean(busy)}>Check claims</button>
                  {sampleActive && <button type="button" className={buttonStyles({ variant: "secondary" })} onClick={() => {
                    update({ bullet: sampleVault.bullet }); setShowReview(true);
                  }}>Check sample claim</button>}
                </div>
              </div>
              {claims.length > 0 && <ul className="mt-5 divide-y divide-slate-200 border-t border-slate-200">
                {claims.map((claim, index) => <li key={index} className="py-4">
                  <Status>{claim.status}</Status>
                  <p className="mt-2 break-words font-medium">{claim.claim}</p>
                  <p className="mt-1 text-sm leading-6 text-slate-600">{claim.reason}</p>
                  <Sources sources={claim.sources} />
                </li>)}
              </ul>}
              {showReview && safeContribution && claims.some(({ status }) => status === "Unsupported" || status === "Contradicted" || status === "Partially supported") &&
                <div className="mt-4 border border-emerald-200 bg-emerald-50 p-4">
                  <h3 className="font-semibold">Safer version · candidate-confirmed</h3>
                  <p className="mt-2 whitespace-pre-wrap break-words text-sm">{state.contribution}</p>
                  <button type="button" className="mt-3 font-semibold text-emerald-900 underline" onClick={() => {
                    update({ bullet: state.contribution, asset: state.contribution, citationIds: [] }); setNotice("Safer version applied.");
                  }}>Use confirmed contribution</button>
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
            {section === "interview" && <>
              <h2 className="text-2xl font-semibold">Interview prep</h2>
              <p className="mt-2 text-sm text-slate-600">Practice prompts drawn from the selected source types.</p>
              {!selected.length && <p className="mt-5 text-sm">Import a repository and select excerpts to anchor your practice.</p>}
              {selected.slice(0, 5).map((source) => <article key={source.id} className="mt-5 border-t border-slate-200 pt-4">
                <h3 className="flex items-start gap-2 break-words font-semibold"><FileText className="mt-0.5 h-4 w-4 shrink-0 text-emerald-800" aria-hidden />
                  {/test|workflow/i.test(source.title) ? "What failure does this check catch, and what would you test next?" : "What decision or trade-off can you explain from this source?"}</h3>
                <p className="mt-2 text-sm leading-6 text-slate-600">Name the problem, cite the implementation or check, explain your contribution, then describe how you would verify the outcome.</p>
                <Sources sources={[source]} />
              </article>)}
              {selected.length > 0 && <p className="mt-5 text-sm text-slate-700">Follow-up: Which part did you personally change, and what would you do differently?</p>}
            </>}
          </section>
        </div>
      </div>
    </div>
  );
}
