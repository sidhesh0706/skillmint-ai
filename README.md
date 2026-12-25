# SkillMint AI

SkillMint turns GitHub project evidence and candidate-confirmed contributions into career assets a candidate can explain in an interview. Import a public repository, inspect its sources, compare them with a role, and review the claims in a resume draft.

[Live site](https://skillmint-ai.vercel.app/) · [Existing career tools](https://skillmint-ai.vercel.app/tools)

The Evidence Workspace is at `/workspace`. The recruiter demo at `/workspace?demo=1` uses prewritten synthetic sources and runs matching and claim verification locally.

## Product Walkthrough

| Import and inspect | Compare and verify |
| --- | --- |
| ![SkillMint homepage and working claim preview](docs/screenshots/home.png) | ![Technical role fit with per-skill evidence](docs/screenshots/job-match.png) |
| ![Repository report with skill and architecture findings](docs/screenshots/repository.png) | ![Claim review identifying an unsupported 47 percent figure](docs/screenshots/claim-review.png) |

## Architecture

```mermaid
flowchart LR
  G["Public GitHub API"] --> I["Bounded repository importer"]
  I --> V["Versioned browser evidence vault"]
  C["Candidate-confirmed contribution"] --> V
  J["Job description"] --> M["Deterministic role match"]
  V --> M
  V --> R["Claim review and source links"]
  V --> S["Explicit excerpt selection and consent"]
  S --> A["Server-side Groq adapter"]
  A -->|validated JSON| R
  R --> T["Existing career tools and interview practice"]
```

### Evidence Ingestion

The importer accepts only public repository URLs on `github.com` and fetches from fixed `api.github.com` endpoints. It reads language metadata, the default branch revision, the repository tree and up to seven allowlisted files. It bounds requests and response sizes, rejects redirects, strips selected sensitive patterns, and cites file and tree evidence at the inspected commit. It identifies tests and deployment or CI files without running code. Missing or truncated material is surfaced as incomplete evidence.

### Claim Review

The browser checks clauses against selected excerpts. It compares numbers and units, looks for common metric subjects and directions, and flags explicit contradictions. It uses lexical rules, not semantic inference. “Supported” means the selected project sources contain the wording or name the listed technologies. “Candidate-confirmed” means self-reported, not independently verified. A safer version restores the candidate’s own statement. Review it before use.

The existing tool API rejects drafts that introduce unprovided numeric tokens or recognized technologies. Resume writing scores use an explicit heuristic for action verbs, length, specificity, outcome wording, metric usage and posting keyword overlap. Job posting text is excluded from the evidence for draft facts. Groq output is requested with a strict JSON schema and independently checked at runtime before use.

### Job Match

Required technical skills carry weight 2 and preferred skills weight 1. Exact aliases earn credit 1, recognized related skills earn 0.5, and missing skills earn 0. Technical role fit is the weighted sum of credit divided by the total extracted weight. Repository coverage uses the same denominator but computes credit independently from repository sources. The candidate-only score uses confirmed notes. These scores do not predict ATS or hiring decisions.

## Evaluation

| Check | Recorded result |
| --- | --- |
| Deterministic unsupported-content fixtures | 30 of 30 flagged, including 15 figures and 15 technologies |
| Flagged cases after restoring the same unmodified contribution | 0 of 30 |
| Unit and mocked integration tests | 52 passing, including all six existing tool handlers |
| Browser tests | 9 local checks plus an opt-in public repository walkthrough |

These fixtures append one unsupported statement to a single synthetic contribution. The control simply removes that addition. This measures rule coverage on known examples, not model accuracy, rewrite quality or hallucination frequency. The optional `npm run evaluate -- --live` compares two prompts on paired inputs and counts flags across all nonempty, schema-valid drafts before filtering. It uses three cases per arm by default. Supply `GROQ_API_KEY` and set `SKILLMINT_EVAL_LIMIT` to change the budget. No live benchmark is published.

## Run Locally

Requires Node.js 22.

```sh
npm ci
cp .env.example .env.local
npm run dev
```

Set `GROQ_API_KEY` to enable generation. The default model IDs are `openai/gpt-oss-120b` and `openai/gpt-oss-20b`. Override them with `GROQ_PRIMARY_MODEL` or `GROQ_LIGHTWEIGHT_MODEL` only with models supporting strict JSON schemas. `GITHUB_TOKEN` is optional and can raise the public repository request allowance. The demo and lexical checks work without provider credentials.

```sh
npm run lint
npx tsc --noEmit
npm test
npm run evaluate
npm run build
npx playwright install chromium
npm run test:e2e
```

Start a separate production server with `npm run start` before running `npm run check:routes`. Set `SKILLMINT_CAPTURE_DOCS=1` for browser screenshots. Set `SKILLMINT_LIVE_IMPORT=1` to exercise GitHub import, pinned citations, role matching, claim review, persistence and interview preparation on this public repository. This opt-in check depends on GitHub availability and the current default branch.

Deploy through the existing [Vercel configuration](DEPLOYMENT.md). The app uses Next.js App Router, React, TypeScript, Tailwind CSS, Groq, GitHub REST, Zod, and Playwright.

## Limitations And Roadmap

- The vault holds one active project, saved role and draft per browser. It has no login or cross-device sync.
- Matching uses a curated technical vocabulary. Context, years of experience, employment, and nontechnical requirements need human review.
- The claim checker uses heuristics. It cannot prove real-world outcomes, detect every paraphrased claim or infer personal ownership from Git history.
- Repository ingestion is sampled. File and tree links are commit-pinned, but GitHub description and language metadata are live. Tests and benchmarks found in the repository are not independently run.
- The rate limiter is per warm server instance. Add a distributed quota or hosting-layer rate limit before expanding traffic.
- Future work includes multi-project evidence, document ingestion, broader labeled claim coverage, and optional PostgreSQL storage and evaluated semantic retrieval.
