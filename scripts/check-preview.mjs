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
let checked = 0;
const cases = Object.entries(fixtures).map(([slug, data]) => [`/api/tools/${slug}`, data]);
cases.push(["/api/tools/resume-bullet-generator", {
  targetRole: "Software Engineer", action: "rewrite-existing",
  existingBullet: "Wrote a TypeScript validator and documented the test plan.", tools: "TypeScript",
}]);
cases.push(["/api/evidence/import", { url: "https://github.com/sidhesh0706/skillmint-ai" }]);
const draft = {
  contribution: "Reviewed the TypeScript dependencies declared in the project package manifest.",
  sources: [],
};
cases.push(["/api/evidence/draft", draft]);
for (const [path, data] of cases) {
  const filter = process.argv[3];
  if (filter && !path.includes(filter) && !(filter.includes("draft") && path.endsWith("/import"))) continue;
  checked++;
  if (path.endsWith("/draft") && !draft.sources.length) {
    console.log("FAIL evidence drafting requires a successful package.json import");
    continue;
  }
  const args = ["curl", path, "--deployment", deployment, "--", "-sS", "--max-time", "35",
    "-w", "\\n%{http_code}", "-H", '"Content-Type: application/json"', "-X", "POST", "--data-binary", "@-"];
  const call = spawnSync("vercel", args, { shell: process.platform === "win32", encoding: "utf8",
    input: JSON.stringify(data), timeout: 43_000 });
  const lines = (call.stdout ?? "").trim().split(/\r?\n/);
  const status = Number(lines.pop());
  let body;
  try { body = JSON.parse(lines.pop() ?? ""); } catch { body = {}; }
  let success = false;
  if (status === 200) {
    if (path.endsWith("/import")) {
      const manifest = body.evidence?.find((source) => source.id === "file-package.json");
      success = /^[a-f0-9]{40}$/.test(body.commit) &&
        manifest?.url === data.url + "/blob/" + body.commit + "/package.json" && /typescript/i.test(manifest.text);
      if (success) {
        draft.sources.push({ id: manifest.id, text: manifest.text });
        console.log("Imported", manifest.url);
      }
    } else if (path.endsWith("/draft")) {
      success = body.bullet?.trim() && body.sourceIds?.includes("file-package.json");
    } else if (path.endsWith("/resume-bullet-generator")) {
      success = data.action ? body.bullet?.trim() : body.bullets?.length === 5;
    } else {
      success = body.sections?.some((section) => section.text?.trim() || section.items?.length);
      if (path.endsWith("/job-description-match")) success &&= body.score === 100;
    }
  }
  if (success) passed++;
  console.log(`${success ? "PASS" : "FAIL"} ${path} ${status || "transport error"}${body.error ? `: ${body.error}` : ""}`);
}
console.log(`${passed}/${checked} preview smoke checks passed.`);
if (!checked || passed !== checked) process.exitCode = 1;
