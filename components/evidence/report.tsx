import { FileCode2, Folder, GitBranch, ListChecks } from "lucide-react";
import type { Claim, Evidence, matchJob } from "@/lib/evidence/engine";
import type { Vault } from "@/lib/evidence/vault";
import styles from "./workspace.module.css";

type Match = ReturnType<typeof matchJob>;

export function MatchBar({ rows }: { rows: Match["rows"] }) {
  const groups = [
    { label: "Matched", className: styles.matched },
    { label: "Partial", className: styles.partial },
    { label: "Missing", className: styles.missing },
  ];
  const total = rows.reduce((sum, row) => sum + row.weight, 0);
  if (!total) return null;
  return <div className={styles.chart}>
    <div className={styles.bar} aria-hidden>
      {groups.map(({ label, className }) => {
        const weight = rows.filter((row) => row.status === label).reduce((sum, row) => sum + row.weight, 0);
        return weight ? <span key={label} className={className} style={{ flexGrow: weight }} /> : null;
      })}
    </div>
    <ul className={styles.legend}>
      {groups.map(({ label, className }) => <li key={label}><i className={className} aria-hidden />{label} <strong>{rows.filter((row) => row.status === label).length}</strong></li>)}
    </ul>
  </div>;
}

export function MatchOverview({ fit, candidate }: { fit: Match; candidate?: number | null }) {
  return <div className={styles.matchOverview}>
    <dl className={styles.matchMetrics}>
      <div><dt>Technical role fit</dt><dd>{fit.score}%</dd></div>
      <div><dt>Repository coverage</dt><dd>{fit.coverage}%</dd></div>
      {candidate != null && <div><dt>Candidate notes alone</dt><dd>{candidate}%</dd></div>}
    </dl>
    <div className={styles.chartPair}>
      {[{ label: "Required", weight: 2 }, { label: "Preferred", weight: 1 }].map(({ label, weight }) => {
        const rows = fit.rows.filter((row) => row.weight === weight);
        return <section key={label}>
          <h3>{label} requirements</h3>
          {rows.length ? <MatchBar rows={rows} /> : <p className="text-sm text-slate-600">None recognized.</p>}
        </section>;
      })}
    </div>
  </div>;
}

export function ProjectOverview({ project, contribution, confirmed }: {
  project: NonNullable<Vault["project"]>;
  contribution: string;
  confirmed: boolean;
}) {
  return <div className={styles.projectOverview}>
    <div className={styles.projectIdentity}>
      <div className={styles.repoSymbol}><GitBranch size={23} aria-hidden /></div>
      <div className="min-w-0">
        <h3>{project.name}</h3>
        <p>{project.description || "No repository description was available."}</p>
      </div>
      {project.commit && <a href={`${project.url}/tree/${project.commit}`} target="_blank" rel="noreferrer" className={styles.revision}>
        {project.commit.slice(0, 8)}
      </a>}
    </div>
    <div className={styles.stack}>
      <h4>Technical stack</h4>
      <ul>{[...new Set([...project.languages, ...project.skills])].map((skill) => <li key={skill}>{skill}</li>)}</ul>
      {!project.languages.length && !project.skills.length && <p>No technologies recognized in the imported evidence.</p>}
    </div>
    <div className={styles.projectDetails}>
      <div>
        <h4>Repository structure</h4>
        {project.directories.length ? <ul>
          {project.directories.map((path) => <li key={path}><Folder size={14} aria-hidden /><code>{path}/</code></li>)}
        </ul> : <p>No top-level directories identified.</p>}
      </div>
      <div>
        <h4>Engineering practices</h4>
        {project.checks.length ? <ul>
          {project.checks.map((path) => <li key={path}><FileCode2 size={14} aria-hidden /><code>{path}</code></li>)}
        </ul> : <p>No API, test, or delivery files identified in the sampled tree.</p>}
      </div>
    </div>
    <div className={styles.contribution}>
      <ListChecks size={17} aria-hidden />
      <div><h4>Candidate contribution</h4>
        <p>{contribution || "Add your contribution in Claim review."}</p>
        {confirmed && <small>Candidate-confirmed</small>}
      </div>
    </div>
  </div>;
}

export function ClaimExcerpt({ source }: { source: Evidence }) {
  return <figure className={styles.excerpt}>
    <figcaption>{source.url ? <a href={source.url} target="_blank" rel="noreferrer">{source.title}</a> : source.title}</figcaption>
    <blockquote>{source.text}</blockquote>
  </figure>;
}

export function ClaimInspector({ claims, selected, onSelect, status }: {
  claims: Claim[];
  selected: number;
  onSelect: (index: number) => void;
  status: (value: string) => React.ReactNode;
}) {
  const active = claims[Math.min(selected, claims.length - 1)];
  if (!active) return null;
  return <div className={styles.inspector}>
    <div>
      <h3>Claim findings</h3>
      <ul className={styles.claimList}>
        {claims.map((claim, index) => <li key={index}>
          <button type="button" aria-pressed={active === claim} onClick={() => onSelect(index)}>
            {status(claim.status)}
            <span>{claim.claim}</span>
          </button>
        </li>)}
      </ul>
    </div>
    <div className={styles.sourceInspector} aria-live="polite">
      <h3>Supporting evidence</h3>
      <p className="mt-2 text-sm leading-6 text-slate-700">{active.reason}</p>
      {active.sources.map((source) => <ClaimExcerpt key={source.id} source={source} />)}
      {!active.sources.length && <p className="mt-4 border-t border-slate-200 pt-3 text-sm text-slate-600">No supporting excerpt for this claim.</p>}
    </div>
  </div>;
}
