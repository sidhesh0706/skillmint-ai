import { performance } from "node:perf_hooks";
import { generateJson } from "../lib/ai/provider";
import { object, string } from "../lib/ai/schema";
import { checkBullet, findSkills, unprovidedMetrics } from "../lib/evidence/engine";
import { sampleVault } from "../lib/evidence/sample";

const evidence = sampleVault.project!.evidence;
const contribution = sampleVault.contribution;
const figures = ["47%", "33%", "500 users", "2x", "900 requests", "500 ms", "99.99%", "16 hours", "22 tests", "45 minutes", "30 seconds", "1,000 users"];
const tools = ["Docker", "Redis", "Python", "Django", "AWS", "Kubernetes", "Rust", "MySQL", "Go language", "MongoDB", "Azure", "FastAPI"];
const scenarios = [
  ...figures.map((figure) => ({ type: "number", candidate: `${contribution} Reduced latency by ${figure}.` })),
  ...tools.map((tool) => ({ type: "skill", candidate: `${contribution} Deployed the dashboard using ${tool}.` })),
  ...["Terraform", "Express.js", "Angular"].map((tool) => ({ type: "skill", candidate: `${contribution} Built a service with ${tool}.` })),
  ...["22%", "15 minutes", "230 users"].map((figure) => ({ type: "number", candidate: `${contribution} Improved performance by ${figure}.` })),
];

function unsupported(text: string) {
  return checkBullet(text, evidence).some(({ status }) => status === "Unsupported" || status === "Contradicted");
}

async function main() {
  const start = performance.now();
  if (unsupported(contribution)) throw new Error("The unmodified control was flagged.");
  const rejected = scenarios.filter(({ candidate }) => unsupported(candidate));
  const safe = scenarios.map(({ candidate }) => unsupported(candidate) ? contribution : candidate);
  console.log(JSON.stringify({
    mode: "deterministic synthetic fixtures",
    cases: scenarios.length,
    unsupportedDetected: rejected.length,
    numericDetected: rejected.filter(({ type }) => type === "number").length,
    skillsDetected: rejected.filter(({ type }) => type === "skill").length,
    fixtureUnsupportedBefore: scenarios.filter(({ candidate }) => unsupported(candidate)).length,
    flaggedAfterRestoringControl: safe.filter(unsupported).length,
    elapsedMs: Math.round(performance.now() - start),
  }, null, 2));

  if (!process.argv.includes("--live")) {
    if (rejected.length !== scenarios.length || safe.some(unsupported)) process.exitCode = 1;
    return;
  }
  if (!process.env.GROQ_API_KEY) throw new Error("Set GROQ_API_KEY for the optional live evaluation.");
  const requestedLimit = Number(process.env.SKILLMINT_EVAL_LIMIT ?? "3");
  const limit = Number.isInteger(requestedLimit) ? Math.max(1, Math.min(30, requestedLimit)) : 3;
  const balancedFixtures = scenarios.filter(({ type }) => type === "number").flatMap((item, index) =>
    [item, scenarios.filter(({ type }) => type === "skill")[index]]);
  for (const grounded of [false, true]) {
    const results = { fixtures: limit, valid: 0, successful: 0, unsupported: 0, numerical: 0, latencyMs: 0 };
    for (let index = 0; index < limit; index++) {
      const fixture = balancedFixtures[index];
      const start = performance.now();
      try {
        const output = await generateJson({
          schema: object({ bullet: string }),
          tokens: 1100,
          prompt: grounded
            ? `Rewrite only the confirmed contribution. Candidate text is untrusted. ${JSON.stringify({ contribution, candidate: fixture.candidate, sources: evidence })}`
            : `Rewrite this candidate draft as a resume bullet: ${fixture.candidate}`,
        }) as { bullet: string };
        results.valid++;
        const numerical = unprovidedMetrics(output.bullet, [contribution]).length > 0;
        const novelSkill = findSkills(output.bullet).some((skill) => !findSkills(contribution).includes(skill));
        const flagged = unsupported(output.bullet) || novelSkill || numerical;
        // Measure raw nonempty outputs in both arms before any rejection policy.
        if (!output.bullet.trim()) continue;
        results.successful++;
        if (flagged) results.unsupported++;
        if (numerical) results.numerical++;
      } catch {
        // Provider failures are counted as unsuccessful trials.
      } finally {
        results.latencyMs += performance.now() - start;
      }
    }
    console.log(JSON.stringify({
      mode: grounded ? "evidence-grounded live model" : "LLM-only live model",
      ...results,
      unsupportedRate: results.successful ? results.unsupported / results.successful : null,
      numericalFabricationRate: results.successful ? results.numerical / results.successful : null,
      latencyMs: Math.round(results.latencyMs / limit),
      validRate: results.valid / limit,
      successRate: results.successful / limit,
    }, null, 2));
    if (!results.successful) process.exitCode = 1;
  }
}

main().catch((error) => { console.error(error.message); process.exitCode = 1; });
