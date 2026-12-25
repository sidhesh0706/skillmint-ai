import { spawnSync } from "node:child_process";

const deployment = process.argv[2];
const address = deployment && new URL(deployment);
if (!address || address.protocol !== "https:" || !/^[a-z0-9-]+\.vercel\.app$/.test(address.hostname) ||
  address.origin !== deployment) {
  throw new Error("Pass the HTTPS origin of an explicitly selected Vercel preview.");
}

const fixtures = {
  "resume-bullet-generator": {
    targetRole: "Software Engineer",
    achievement: "I wrote and documented a TypeScript input validator. I added tests for empty strings and invalid dates and reviewed failures with teammates.",
    tools: "TypeScript",
  },
  "resume-roast": { targetRole: "Software Engineer", resumeText: "Wrote and documented an input validator in TypeScript." },
  "job-description-match": { jobDescription: "Required: TypeScript", resumeText: "Wrote an input validator in TypeScript." },
  "project-to-resume": {
    projectName: "Data Validator", projectDescription: "A TypeScript tool validating input dates.",
    contribution: "Implemented date validation and documented coverage.", targetRole: "Software Engineer", techStack: "TypeScript",
  },
  "linkedin-headline-generator": { targetRole: "Software Engineer", specialty: "TypeScript, input validation, technical documentation" },
  "cover-letter-generator": { targetRole: "Software Engineer", company: "Example Engineering", background: "Implemented date validation and documented a TypeScript test plan." },
};

let passed = 0;
const cases = Object.entries(fixtures).map(([slug, data]) => [`/api/tools/${slug}`, data]);
cases.push(["/api/tools/resume-bullet-generator", {
  targetRole: "Software Engineer", action: "rewrite-existing",
  existingBullet: "Wrote a TypeScript validator and documented the test plan.", tools: "TypeScript",
}]);
cases.push(["/api/evidence/import", { url: "https://github.com/octocat/Hello-World" }]);
cases.push(["/api/evidence/draft", {
  contribution: "Implemented parcel status validation in TypeScript and persisted events in PostgreSQL.",
  sources: [{ id: "sample", text: "TypeScript validates status transitions and PostgreSQL stores each event." }],
}]);
for (const [path, data] of cases) {
  if (process.argv[3] && !path.includes(process.argv[3])) continue;
  const args = ["curl", path, "--deployment", deployment, "--", "-sS", "--max-time", "35",
    "-w", "\\n%{http_code}", "-H", '"Content-Type: application/json"', "-X", "POST", "--data-binary", "@-"];
  const call = spawnSync("vercel", args, { shell: process.platform === "win32", encoding: "utf8",
    input: JSON.stringify(data), timeout: 43_000 });
  const lines = (call.stdout ?? "").trim().split(/\r?\n/);
  const status = Number(lines.pop());
  let body;
  try { body = JSON.parse(lines.pop() ?? ""); } catch { body = {}; }
  const success = status === 200 && (body.bullets?.length === 5 || body.sections?.length > 0 || body.bullet || body.evidence?.length > 0);
  if (success) passed++;
  console.log(`${success ? "PASS" : "FAIL"} ${path} ${status || "transport error"}${body.error ? `: ${body.error}` : ""}`);
}
console.log(`${passed}/${cases.length} preview smoke checks passed.`);
if (!process.argv[3] && passed !== cases.length || process.argv[3] && !passed) process.exitCode = 1;
