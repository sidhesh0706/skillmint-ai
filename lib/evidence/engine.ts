export type Evidence = {
  id: string;
  title: string;
  text: string;
  kind: "repository" | "self-reported";
  url?: string;
};

export const skillAliases: Record<string, string[]> = {
  TypeScript: ["typescript"], JavaScript: ["javascript", "ecmascript"],
  React: ["react", "reactjs", "react.js"], "Next.js": ["next.js", "nextjs"],
  "Node.js": ["node.js", "nodejs"], Python: ["python"], Java: ["java"],
  Go: ["golang", "go language"], Rust: ["rust"], "C++": ["c++", "cpp"],
  "C#": ["c#", "csharp"], SQL: ["sql", "structured query language"],
  PostgreSQL: ["postgresql", "postgres"], MySQL: ["mysql"], MongoDB: ["mongodb"],
  Redis: ["redis"], Docker: ["docker"], Kubernetes: ["kubernetes", "k8s"],
  AWS: ["aws", "amazon web services"], Azure: ["azure"], Terraform: ["terraform"],
  Vercel: ["vercel"], "REST APIs": ["rest api", "rest apis", "restful", "rest endpoints"],
  "CI/CD": ["ci/cd", "continuous integration", "continuous delivery", "continuous deployment"],
  "GitHub Actions": ["github actions"], "Automated testing": ["automated testing", "unit tests", "integration tests", "test suite", "added tests", "wrote tests", "test plan"],
  Jest: ["jest"], Vitest: ["vitest"], pytest: ["pytest"], Playwright: ["playwright"],
  Tailwind: ["tailwind", "tailwindcss"], FastAPI: ["fastapi"], Django: ["django"],
  Express: ["express.js", "expressjs"], GraphQL: ["graphql"],
  RAG: ["rag", "retrieval augmented generation", "retrieval-augmented generation"],
  "Vector search": ["vector search", "vector retrieval", "pgvector", "faiss"],
  Vue: ["vue", "vue.js", "vuejs"], Angular: ["angular"], Svelte: ["svelte"],
};

function contains(text: string, phrase: string) {
  const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?:^|[^\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, "iu").test(text);
}

const related: Record<string, string[]> = {
  SQL: ["PostgreSQL", "MySQL"],
  JavaScript: ["TypeScript"],
  React: ["Next.js"],
  "CI/CD": ["GitHub Actions"],
};

function negates(text: string, skill: string) {
  return skillAliases[skill].some((alias) => new RegExp(
    `\\b(?:does not use|do not use|no support for|without|no experience with|unfamiliar with)\\s+${alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?!\\w)`, "i",
  ).test(text));
}

export function findSkills(text: string) {
  return Object.entries(skillAliases)
    .filter(([, aliases]) => aliases.some((alias) => contains(text, alias)))
    .map(([name]) => name).filter((name) => !negates(text, name));
}

export function addedTechnologies(text: string, evidence: string[]) {
  const known = new Set(evidence.flatMap(findSkills));
  // Practices are evaluated by claim review independently of named technologies.
  const practices = new Set(["Automated testing", "REST APIs", "CI/CD", "Vector search", "RAG"]);
  return findSkills(text).filter((skill) => !practices.has(skill) && !known.has(skill));
}

export function metrics(text: string) {
  return Array.from(text.matchAll(/(?<![\w.+-])[+-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?(?:\s*(?:%|percent\b|milliseconds?\b|seconds?\b|minutes?\b|hours?\b|ms\b|users?\b|requests?\b|tests?\b|x\b))?/gi),
    ([value]) => value.toLowerCase().replace(/,/g, "").replace(/percent/g, "%")
      .replace(/milliseconds?/g, "ms").replace(/seconds?/g, "second")
      .replace(/minutes?/g, "minute").replace(/hours?/g, "hour")
      .replace(/(user|request|test)s\b/g, "$1").replace(/\s+/g, ""));
}

export function unprovidedMetrics(output: string, sources: string[]) {
  const provided = new Set(sources.flatMap(metrics));
  return [...new Set(metrics(output).filter((value) => !provided.has(value)))];
}

export type ClaimStatus = "Supported" | "Partially supported" | "Unsupported" | "Contradicted" | "User confirmation required";
export type Claim = { claim: string; status: ClaimStatus; reason: string; sources: Evidence[] };

const ownership = /\b(?:i|my|owned|led|built|implemented|designed|created|developed|shipped|delivered|managed|contributed|maintained|architected|solely)\b/i;
const ignored = new Set("the and for with into from this that using was were have has your their application project helped built used improved designed implemented developed".split(" "));
function keywords(text: string) {
  return [...new Set(text.toLowerCase().match(/[a-z][a-z-]{2,}/g) ?? [])].filter((token) => !ignored.has(token));
}

export function verifyClaim(claim: string, evidence: Evidence[], confirmed = false): Claim {
  const terms = keywords(claim);
  const ranked = evidence.map((source) => ({
    source, overlap: terms.filter((term) => contains(source.text, term)).length,
  })).filter(({ overlap }) => overlap > 0).sort((a, b) => b.overlap - a.overlap);
  const sources = ranked.slice(0, 3).map(({ source }) => source);
  const result = (status: ClaimStatus, reason: string, citations = sources): Claim => ({ claim, status, reason, sources: citations });
  const reported = evidence.filter((source) => source.kind === "self-reported");
  const publicEvidence = evidence.filter((source) => source.kind === "repository");
  const requestedMetrics = metrics(claim);
  if (requestedMetrics.length) {
    const claimMetrics = unprovidedMetrics(claim, evidence.map(({ text }) => text));
    if (claimMetrics.length) {
      return result("Unsupported", `No evidence contains these figures: ${claimMetrics.join(", ")}.`, []);
    }
    const matching = ranked.filter(({ source, overlap }) => overlap >= Math.min(3, terms.length) &&
      !unprovidedMetrics(claim, [source.text]).length);
    if (!matching.length) return result("Partially supported", "A number appears in the evidence, but the associated result could not be established.");
  }
  const skills = findSkills(claim);
  const contradicting = publicEvidence.filter(({ text }) => skills.some((skill) => negates(text, skill)));
  if (contradicting.length) return result("Contradicted", "A repository source explicitly negates a technology in this claim.", contradicting);
  const missing = skills.filter((skill) => !evidence.some(({ text }) => findSkills(text).includes(skill)));
  if (missing.length) return result("Unsupported", `The selected evidence does not mention ${missing.join(", ")}.`, []);
  if (ownership.test(claim)) {
    if (confirmed && reported.some(({ text }) => text.toLowerCase().trim() === claim.toLowerCase().trim())) {
      return result("User confirmation required", "Recorded as candidate-confirmed. Repository evidence cannot establish personal ownership.", reported);
    }
    return result("User confirmation required", "Confirm your exact role, scope, and outcome before including this claim.");
  }
  const exact = publicEvidence.filter(({ text }) => text.toLowerCase().includes(claim.toLowerCase().replace(/[.!?]$/, "")));
  if (exact.length) return result("Supported", "This wording appears in the cited repository evidence.", exact);
  if (skills.length && !requestedMetrics.length && /^technolog(?:y|ies):/i.test(claim)) {
    const matching = publicEvidence.filter(({ text }) => findSkills(text).some((skill) => skills.includes(skill)));
    if (skills.every((skill) => matching.some(({ text }) => findSkills(text).includes(skill)))) {
      return result("Supported", "The cited repository sources name these technologies.", matching.slice(0, 8));
    }
  }
  if (sources.length) return result("Partially supported", "The cited sources contain related terms. Review the exact activity and outcome.");
  return result("Unsupported", "No relevant supporting evidence was found in this selection.", []);
}

export function checkBullet(text: string, evidence: Evidence[], confirmed = false) {
  return text.split(/(?<=[.!?])\s+|[;\n]+|,\s*(?=(?:and\s+)?(?:reducing|increasing|saving|serving|improving)\b)|\s+and\s+(?=(?:built|led|reduced|increased|saved|improved|deployed|implemented)\b)/i)
    .map((part) => part.trim()).filter(Boolean).slice(0, 12)
    .map((part) => verifyClaim(part, evidence, confirmed));
}

export function matchJob(description: string, evidence: Evidence[]) {
  const requirements = new Map<string, 1 | 2>();
  let weight: 1 | 2 = 2;
  for (const line of description.split(/\r?\n|(?<=[.!?])\s+/)) {
    if (/^\s*(?:preferred|nice.to.have|bonus|desirable)\b/i.test(line)) weight = 1;
    if (/^\s*(?:required|must.have|minimum|essential)\b/i.test(line)) weight = 2;
    const lineWeight = /\b(?:preferred|nice.to.have|is a plus|desirable|bonus|optional)\b/i.test(line) ? 1 : weight;
    for (const skill of findSkills(line)) {
      requirements.set(skill, Math.max(requirements.get(skill) ?? 0, lineWeight) as 1 | 2);
    }
  }
  const indexed = evidence.map((source) => ({ source, skills: findSkills(source.text) }));
  const rows = [...requirements].map(([skill, weight]) => {
    const exact = indexed.filter((item) => item.skills.includes(skill));
    const partial = indexed.filter((item) => item.skills.some((name) => related[skill]?.includes(name)));
    const reason = exact.length ? `${skill} appears in the selected evidence.`
      : partial.length ? `Related evidence mentions ${(related[skill] ?? []).filter((name) =>
        partial.some((item) => item.skills.includes(name))).join(", ")}.`
      : "No direct or recognized related skill was found.";
    return { skill, weight, status: exact.length ? "Matched" : partial.length ? "Partial" : "Missing",
      credit: exact.length ? 1 : partial.length ? 0.5 : 0, reason,
      sources: (exact.length ? exact : partial).slice(0, 4).map(({ source }) => source) };
  }).sort((a, b) => b.weight - a.weight || a.credit - b.credit);
  const total = rows.reduce((sum, row) => sum + row.weight, 0);
  return { rows,
    score: total ? Math.round(100 * rows.reduce((sum, row) => sum + row.weight * row.credit, 0) / total) : null,
    coverage: total ? Math.round(100 * rows.reduce((sum, row) =>
      sum + (row.sources.some(({ kind }) => kind === "repository") ? row.weight * row.credit : 0), 0) / total) : null,
  };
}
