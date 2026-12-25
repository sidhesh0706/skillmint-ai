export type Evidence = {
  id: string;
  title: string;
  text: string;
  kind: "repository" | "self-reported";
  url?: string;
};

export const skillAliases: Record<string, string[]> = {
  Kafka: ["kafka"], Elasticsearch: ["elasticsearch"], SQLite: ["sqlite"], TensorFlow: ["tensorflow"],
  PyTorch: ["pytorch"], LangChain: ["langchain"], GCP: ["gcp", "google cloud"],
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

const sentences = (text: string) => text.split(/(?<=[.!?])\s+|[;\n]+|\s+but\s+/i);
const skillClauses = (text: string) => sentences(text).flatMap((part) =>
  part.split(/,?\s+(?=(?:without|not using|not with|no experience|rather than|instead of)\b)|,\s+(?=(?:uses?|built|implemented|requires?|no|not)\b)/i));
const negative = /\b(?:no|not(?! only)|never|without|unfamiliar with|doesn't|don't|didn't|isn't|unsupported|excluded|instead of|rather than)\b/i;
const tentative = /\b(?:potentially|possibly|might|may|could|considering|planned|plans? to|planning to|roadmap|future work|exploring|proposed)\b/i;

function negates(text: string, skill: string) {
  return skillClauses(text).some((part) => negative.test(part) && skillAliases[skill].some((alias) => contains(part, alias)));
}

export function findSkills(text: string) {
  const positive = skillClauses(text).filter((part) => !negative.test(part) && !tentative.test(part)).join("\n");
  return Object.entries(skillAliases)
    .filter(([, aliases]) => aliases.some((alias) => contains(positive, alias)))
    .map(([name]) => name);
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

// Only compare like quantities. A repeated percentage alone is not evidence of an outcome.
function quantities(text: string) {
  return sentences(text).flatMap((sentence) => sentence.split(/,\s+|\s+and\s+(?=\w+ed\b)/i).flatMap((part) => {
    const subject = [
      /\blatency\b|\bresponse times?\b/i, /\bcosts?\b|\bspend(?:ing)?\b/i,
      /\berrors?\b|\bfailures?\b/i, /\brevenue\b|\bsales\b/i, /\bthroughput\b/i,
      /\baccuracy\b/i, /\bcoverage\b/i, /\bconversions?\b/i, /\bretention\b/i,
    ].findIndex((pattern) => pattern.test(part));
    const direction = /\b(?:increas\w*|grew|rais\w*|boost\w*)\b/i.test(part) ? 1 :
      /\b(?:reduc\w*|decreas\w*|cut|lower\w*|fell|dropped)\b/i.test(part) ? -1 : 0;
    return metrics(part).map((value) => ({ value, subject, direction, denied: negative.test(part) || tentative.test(part) }));
  }));
}

type Quantity = ReturnType<typeof quantities>[number];
function conflicts(a: Quantity, b: Quantity) {
  return a.subject !== -1 && a.subject === b.subject && a.value === b.value &&
    (b.denied || a.direction * b.direction === -1);
}

export function unprovidedMetrics(output: string, sources: string[]) {
  const provided = sources.flatMap(quantities);
  return [...new Set(quantities(output).filter((item) => !provided.some((source) =>
    source.value === item.value && !source.denied && !conflicts(item, source) &&
    (source.subject < 0 || item.subject < 0 || source.subject === item.subject)
  )).map(({ value }) => value))];
}

export type ClaimStatus = "Supported" | "Partially supported" | "Unsupported" | "Contradicted" | "User confirmation required" | "Candidate-confirmed";
export type Claim = { claim: string; status: ClaimStatus; reason: string; sources: Evidence[] };

const ownership = /\b(?:i|my|owned|led|built|implemented|designed|created|developed|shipped|delivered|managed|contributed|maintained|architected|solely)\b/i;
const ignored = new Set("the and for with into from this that using was were have has your their application project helped built used improved designed implemented developed".split(" "));
function keywords(text: string) {
  return [...new Set(text.toLowerCase().match(/[a-z][a-z-]{2,}/g) ?? [])].filter((token) => !ignored.has(token));
}

export function verifyClaim(claim: string, evidence: Evidence[], confirmed = false): Claim {
  const terms = keywords(claim);
  const ranked = evidence.filter((source) => source.kind === "repository").map((source) => ({
    source, overlap: terms.filter((term) => contains(source.text, term)).length,
  })).filter(({ overlap }) => overlap > 0).sort((a, b) => b.overlap - a.overlap);
  const sources = ranked.slice(0, 3).map(({ source }) => source);
  const result = (status: ClaimStatus, reason: string, citations = sources): Claim => ({ claim, status, reason, sources: citations });
  const reported = evidence.filter((source) => confirmed && source.kind === "self-reported");
  const publicEvidence = evidence.filter((source) => source.kind === "repository");
  const requested = quantities(claim);
  const skills = findSkills(claim);
  const contradicting = publicEvidence.filter(({ text }) =>
    skills.some((skill) => negates(text, skill)) ||
    requested.some((item) => quantities(text).some((other) => conflicts(item, other))));
  if (contradicting.length) return result("Contradicted", "A source conflicts with this claim. Check the wording, scope and revision.", contradicting);
  const normalize = (text: string) => text.trim().toLowerCase().replace(/[.!?]$/, "");
  const personal = reported.filter(({ text }) => sentences(text).some((part) => normalize(part) === normalize(claim)));
  if (personal.length) return result("Candidate-confirmed", "Self-reported, not independently verified. Repository sources cannot prove your ownership or results.", personal);
  if (requested.length) {
    const missing = unprovidedMetrics(claim, publicEvidence.map(({ text }) => text));
    if (missing.length) {
      if (missing.every((value) => publicEvidence.some(({ text }) => metrics(text).includes(value)))) {
        return result("Partially supported", "The figure appears in a different context. The claimed outcome is not established.");
      }
      return result("Unsupported", "No project evidence supports these figures: " + missing.join(", ") + ".", []);
    }
  }
  const missing = skills.filter((skill) => !publicEvidence.some(({ text }) => findSkills(text).includes(skill)));
  if (missing.length) return result("Unsupported", "No selected repository source establishes " + missing.join(", ") + ".", []);
  if (negative.test(claim) || tentative.test(claim)) {
    return result("Partially supported", "Check this qualified or negative statement manually. Keyword overlap cannot verify it.");
  }
  if (ownership.test(claim) || /^(?:reduced|increased|deployed|wrote|tested|automated|optimized|saved|launched|integrated|improved|drove)\b/i.test(claim)) {
    return result("User confirmation required", "Confirm your exact role, scope, and outcome before including this claim.");
  }
  const exact = publicEvidence.filter(({ text }) => sentences(text).some((part) => normalize(part) === normalize(claim)));
  if (exact.length) return result("Supported", "This wording appears in the cited repository evidence.", exact);
  if (skills.length && !requested.length && /^technolog(?:y|ies):/i.test(claim)) {
    const entries = claim.replace(/^technolog(?:y|ies):\s*/i, "").replace(/[.!?]$/, "").split(/,|\band\b/i);
    if (entries.every((entry) => skills.some((skill) => skillAliases[skill].includes(entry.trim().toLowerCase())))) {
      const matching = publicEvidence.filter(({ text }) => findSkills(text).some((skill) => skills.includes(skill)));
      return result("Supported", "The cited project sources name these technologies, not who used them.", matching);
    }
  }
  if (sources.length) return result("Partially supported", "The cited sources contain related terms. Review the exact activity and outcome.");
  return result("Unsupported", "No relevant supporting evidence was found in this selection.", []);
}

export function checkBullet(text: string, evidence: Evidence[], confirmed = false) {
  return text.split(/(?<=[.!?])\s+|[;\n]+|,\s*(?=(?:and\s+)?(?:reducing|increasing|saving|serving|improving)\b)|\s+and\s+(?=(?:built|led|reduced|increased|saved|improved|deployed|implemented)\b)/i)
    .map((part) => part.trim()).filter(Boolean)
    .map((part) => verifyClaim(part, evidence, confirmed));
}

export function matchJob(description: string, evidence: Evidence[]) {
  const requirements = new Map<string, 1 | 2>();
  let weight: 1 | 2 = 2;
  for (const line of description.split(/\r?\n|(?<=[.!?])\s+|;\s*|,\s*(?=(?:preferred|required|bonus)\b)/i)) {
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
    const repositoryCredit = exact.some(({ source }) => source.kind === "repository") ? 1 :
      partial.some(({ source }) => source.kind === "repository") ? 0.5 : 0;
    const reason = exact.length ? skill + (repositoryCredit === 1 ? " appears in repository evidence." : " is a candidate-reported match only.")
      : partial.length ? "Related evidence mentions " + (related[skill] ?? []).filter((name) =>
        partial.some((item) => item.skills.includes(name))).join(", ") + "."
      : "No direct or recognized related skill was found.";
    return { skill, weight, status: exact.length ? "Matched" : partial.length ? "Partial" : "Missing",
      credit: exact.length ? 1 : partial.length ? 0.5 : 0, repositoryCredit, reason,
      sources: [...exact, ...partial].slice(0, 4).map(({ source }) => source) };
  }).sort((a, b) => b.weight - a.weight || a.credit - b.credit);
  const total = rows.reduce((sum, row) => sum + row.weight, 0);
  return { rows,
    score: total ? Math.round(100 * rows.reduce((sum, row) => sum + row.weight * row.credit, 0) / total) : null,
    coverage: total ? Math.round(100 * rows.reduce((sum, row) =>
      sum + row.weight * row.repositoryCredit, 0) / total) : null,
  };
}
