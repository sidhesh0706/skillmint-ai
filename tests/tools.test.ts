import assert from "node:assert/strict";
import { test } from "node:test";
import { NextRequest } from "next/server";
import { POST } from "../app/api/tools/[slug]/route";

test("all six tool handlers return the expected response shape with controlled provider output", async () => {
  const priorFetch = globalThis.fetch;
  const priorKey = process.env.GROQ_API_KEY;
  process.env.GROQ_API_KEY = "mock";
  let calls = 0;
  globalThis.fetch = async (url, options) => {
    calls++;
    assert.equal(url, "https://api.groq.com/openai/v1/chat/completions");
    const request = JSON.parse(String(options?.body));
    assert.equal(request.response_format.json_schema.strict, true);
    const isResume = "bullets" in request.response_format.json_schema.schema.properties;
    const scoring = { score: 70, reason: "Example", suggestion: "Review", breakdown: {
      clarity: 70, impact: 70, specificity: 70, metrics: 70, atsKeywordFit: 70, actionVerbStrength: 70,
    } };
    const value = isResume ? {
      bullets: ["Built reports.", "Created reports.", "Maintained reports.", "Documented reports.", "Tested reports."],
      keywords: [], tips: [], scores: [scoring], summary: { overallScore: 70, strengths: [], weaknesses: [], nextAction: "Review" },
      missingKeywords: [], actionVerbs: [], whatToAdd: [],
    } : {
      title: "Draft", summary: "Summary", score: 70, scores: [],
      sections: [{ title: "Draft", items: ["Built reports."], text: "" }], warnings: [],
    };
    return Response.json({ choices: [{ message: { content: JSON.stringify(value) }, finish_reason: "stop" }] });
  };
  try {
    const fixtures: Record<string, Record<string, string>> = {
      "resume-bullet-generator": { targetRole: "Engineer", achievement: "Built reports." },
      "resume-roast": { targetRole: "Engineer", resumeText: "Built reports." },
      "job-description-match": { jobDescription: "Required: SQL", resumeText: "Wrote SQL reports." },
      "project-to-resume": { projectName: "Reports", projectDescription: "Reports", contribution: "Built reports.", targetRole: "Engineer" },
      "cover-letter-generator": { targetRole: "Engineer", company: "Example", background: "Built reports." },
      "linkedin-headline-generator": { targetRole: "Engineer", specialty: "Built reports." },
    };
    for (const [slug, data] of Object.entries(fixtures)) {
      const result = await POST(new NextRequest(`http://local/api/tools/${slug}`, {
        method: "POST", body: JSON.stringify(data),
      }), { params: Promise.resolve({ slug }) });
      assert.equal(result.status, 200, slug);
      const body = await result.json();
      if (slug === "resume-bullet-generator") assert.equal(body.scores.length, 5);
      else assert.ok(body.sections.length > 0, slug);
      if (slug === "job-description-match") assert.equal(body.score, 100);
    }
    assert.equal(calls, 5);
  } finally {
    globalThis.fetch = priorFetch;
    if (priorKey === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = priorKey;
  }
});
