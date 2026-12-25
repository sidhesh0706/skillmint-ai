import { NextRequest, NextResponse } from "next/server";
import { generateJson } from "@/lib/ai/provider";
import { existingRewriteSchema, genericSchema, resumeSchema, rewriteSchema } from "@/lib/ai/schema";
import { findSkills, matchJob, unprovidedMetrics } from "@/lib/evidence/engine";
import { errorResponse, HttpError, limitRequests, readJson } from "@/lib/http";

export const maxDuration = 30;

type RouteContext = {
  params: Promise<{
    slug: string;
  }>;
};

type ResumeRequestBody = {
  action?: "generate" | "improve-bullet" | "rewrite-existing";
  targetRole?: string;
  experienceLevel?: string;
  industry?: string;
  achievement?: string;
  jobDescription?: string;
  tools?: string;
  metrics?: string;
  tone?: string;
  outputMode?: string;
  bullet?: string;
  existingBullet?: string;
};

type ResumeGeneration = {
  bullets: string[];
  keywords: string[];
  tips: string[];
  scores: BulletScore[];
  summary: ResumeStrengthSummary;
  missingKeywords: string[];
  actionVerbs: string[];
  whatToAdd: string[];
};

type BulletScore = {
  score: number;
  reason: string;
  suggestion: string;
  breakdown?: BulletScoreBreakdown;
};

type BulletScoreBreakdown = {
  clarity: number;
  impact: number;
  specificity: number;
  metrics: number;
  atsKeywordFit: number;
  actionVerbStrength: number;
};

type ResumeStrengthSummary = {
  overallScore: number;
  strengths: string[];
  weaknesses: string[];
  nextAction: string;
};

type ImprovedBullet = {
  bullet: string;
  score: BulletScore;
  changes: string[];
  original?: string;
};

type GenericToolResult = {
  title: string;
  summary: string;
  score?: number;
  scores?: Array<{ label: string; score: number }>;
  sections: Array<{
    title: string;
    items?: string[];
    text?: string;
  }>;
  warnings?: string[];
};

function sanitizeInput(value: unknown, maxLength: number) {
  if (typeof value !== "string") {
    return "";
  }

  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "[email removed]")
    .trim().slice(0, maxLength);
}

function getStringArray(value: unknown, maxItems: number) {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, maxItems);
}

function getScore(value: unknown) {
  if (typeof value !== "number" || Number.isNaN(value)) {
    return 0;
  }

  return Math.max(0, Math.min(100, Math.round(value)));
}

function getScoreBreakdown(value: unknown): BulletScoreBreakdown {
  const breakdown = value as Partial<
    Record<keyof BulletScoreBreakdown, unknown>
  >;

  return {
    clarity: getScore(breakdown?.clarity),
    impact: getScore(breakdown?.impact),
    specificity: getScore(breakdown?.specificity),
    metrics: getScore(breakdown?.metrics),
    atsKeywordFit: getScore(breakdown?.atsKeywordFit),
    actionVerbStrength: getScore(breakdown?.actionVerbStrength),
  };
}

function getBulletScores(value: unknown, maxItems: number) {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .map((item) => {
      if (!item || typeof item !== "object") {
        return {
          score: 0,
          reason: "",
          suggestion: "",
        };
      }

      const scoreItem = item as {
        score?: unknown;
        reason?: unknown;
        suggestion?: unknown;
        breakdown?: unknown;
      };

      return {
        score: getScore(scoreItem.score),
        reason:
          typeof scoreItem.reason === "string"
            ? scoreItem.reason.trim().slice(0, 180)
            : "",
        suggestion:
          typeof scoreItem.suggestion === "string"
            ? scoreItem.suggestion.trim().slice(0, 180)
            : "",
        breakdown: getScoreBreakdown(scoreItem.breakdown),
      };
    })
    .slice(0, maxItems);
}

function getSummary(value: unknown): ResumeStrengthSummary {
  const summary = value as {
    overallScore?: unknown;
    strengths?: unknown;
    weaknesses?: unknown;
    nextAction?: unknown;
  };

  return {
    overallScore: getScore(summary?.overallScore),
    strengths: getStringArray(summary?.strengths, 3),
    weaknesses: getStringArray(summary?.weaknesses, 3),
    nextAction:
      typeof summary?.nextAction === "string"
        ? summary.nextAction.trim().slice(0, 180)
        : "",
  };
}

function parseGeneration(content: unknown): ResumeGeneration {
  const parsed = content as {
    bullets?: unknown;
    keywords?: unknown;
    tips?: unknown;
    scores?: unknown;
    summary?: unknown;
    missingKeywords?: unknown;
    actionVerbs?: unknown;
    whatToAdd?: unknown;
  } | null;

  return {
    bullets: getStringArray(parsed?.bullets, 5),
    keywords: getStringArray(parsed?.keywords, 10),
    tips: getStringArray(parsed?.tips, 3),
    scores: getBulletScores(parsed?.scores, 5),
    summary: getSummary(parsed?.summary),
    missingKeywords: getStringArray(parsed?.missingKeywords, 8),
    actionVerbs: getStringArray(parsed?.actionVerbs, 10),
    whatToAdd: getStringArray(parsed?.whatToAdd, 6),
  };
}

function parseImprovedBullet(content: unknown): ImprovedBullet {
  const parsed = content as {
    bullet?: unknown;
    score?: unknown;
    changes?: unknown;
    original?: unknown;
  } | null;

  return {
    bullet: typeof parsed?.bullet === "string" ? parsed.bullet.trim() : "",
    score: getBulletScores([parsed?.score], 1)[0] || {
      score: 0,
      reason: "",
      suggestion: "",
    },
    changes: getStringArray(parsed?.changes, 3),
    original:
      typeof parsed?.original === "string" ? parsed.original.trim() : "",
  };
}

function parseGenericToolResult(content: unknown): GenericToolResult {
  const parsed = content as {
    title?: unknown;
    summary?: unknown;
    score?: unknown;
    scores?: unknown;
    sections?: unknown;
    warnings?: unknown;
  } | null;

  const sections = Array.isArray(parsed?.sections)
    ? parsed.sections
        .map((section) => {
          if (!section || typeof section !== "object") {
            return null;
          }

          const typedSection = section as {
            title?: unknown;
            items?: unknown;
            text?: unknown;
          };
          const title =
            typeof typedSection.title === "string"
              ? typedSection.title.trim()
              : "";

          if (!title) {
            return null;
          }

          return {
            title,
            items: getStringArray(typedSection.items, 10),
            text:
              typeof typedSection.text === "string"
                ? typedSection.text.trim().slice(0, 1_600)
                : "",
          };
        })
        .filter((section) => section !== null)
    : [];

  const scores = Array.isArray(parsed?.scores)
    ? parsed.scores
        .map((score) => {
          if (!score || typeof score !== "object") {
            return null;
          }

          const typedScore = score as { label?: unknown; score?: unknown };
          const label =
            typeof typedScore.label === "string" ? typedScore.label.trim() : "";

          return label ? { label, score: getScore(typedScore.score) } : null;
        })
        .filter((score): score is { label: string; score: number } =>
          Boolean(score),
        )
        .slice(0, 8)
    : [];

  return {
    title:
      typeof parsed?.title === "string"
        ? parsed.title.trim()
        : "SkillMint output",
    summary:
      typeof parsed?.summary === "string"
        ? parsed.summary.trim().slice(0, 500)
        : "",
    score:
      typeof parsed?.score === "number" ? getScore(parsed.score) : undefined,
    scores,
    sections,
    warnings: getStringArray(parsed?.warnings, 6),
  };
}

function getModeGuidance(outputMode: string) {
  if (outputMode === "ATS-optimized") {
    return "Prioritize role-relevant ATS keywords, standard resume phrasing, and searchable skills without keyword stuffing.";
  }

  if (outputMode === "Short & punchy") {
    return "Keep bullets very tight, direct, and punchy; prefer 16-22 words per bullet.";
  }

  return "Balance human recruiter readability with measurable impact, credibility, and role-specific context.";
}

function getToneGuidance(tone: string) {
  if (tone === "Professional") {
    return "Use polished, credible business language with restrained claims.";
  }

  if (tone === "Concise") {
    return "Use compact wording, remove filler, and keep each bullet under 22 words.";
  }

  return "Use confident action verbs and sharper impact language while staying believable.";
}

function getCleanBody(rawBody: ResumeRequestBody) {
  return {
    action: rawBody.action || "generate",
    targetRole: sanitizeInput(rawBody.targetRole, 120),
    experienceLevel: sanitizeInput(rawBody.experienceLevel, 60) || "Mid level",
    industry: sanitizeInput(rawBody.industry, 120),
    achievement: sanitizeInput(rawBody.achievement, 1_000),
    jobDescription: sanitizeInput(rawBody.jobDescription, 2_000),
    tools: sanitizeInput(rawBody.tools, 300),
    metrics: sanitizeInput(rawBody.metrics, 240),
    tone: sanitizeInput(rawBody.tone, 40) || "Impactful",
    outputMode: sanitizeInput(rawBody.outputMode, 60) || "Recruiter-friendly",
    bullet: sanitizeInput(rawBody.bullet, 400),
    existingBullet: sanitizeInput(rawBody.existingBullet, 500),
  };
}

function buildGeneratePrompt(input: ReturnType<typeof getCleanBody>) {
  const metricsGuidance = input.metrics
    ? `Use these user-provided metrics/results where relevant: ${input.metrics}`
    : "No metrics were provided. Describe only the scope and outcome actually stated.";

  return [
    "Generate recruiter-ready resume content for this candidate.",
    `Target role: ${input.targetRole}`,
    `Experience level: ${input.experienceLevel}`,
    `Industry/domain: ${input.industry || "Not specified"}`,
    `Achievement/task: ${input.achievement}`,
    `Job description / target posting: ${input.jobDescription || "Not provided"}`,
    `Tools/technologies used: ${input.tools || "Not specified"}`,
    `Tone: ${input.tone}`,
    `Output mode: ${input.outputMode}`,
    `Mode guidance: ${getModeGuidance(input.outputMode)}`,
    `Tone guidance: ${getToneGuidance(input.tone)}`,
    metricsGuidance,
    "Rules:",
    "- Produce exactly 5 resume bullets.",
    "- Start every bullet with a strong action verb.",
    "- Include role-relevant keywords naturally.",
    "- Avoid generic phrases such as responsible for, helped with, worked on, or involved in.",
    "- Avoid overused AI-sounding language such as leveraged, spearheaded, cutting-edge, robust, seamless, and game-changing unless truly natural.",
    "- Keep bullets concise, ATS-friendly, and credible.",
    "- Use numbers, percentages, timeframes, volumes, or quality indicators where useful.",
    "- Every figure must occur in the supplied achievement or metrics, with the same meaning.",
    "- Return 6-10 keywords that were used or should be represented.",
    "- If a job description is provided, extract relevant ATS keywords and identify missing keywords from the posting that the user may add only if truthful.",
    "- Suggest 4-8 missing role, industry, or job-description keywords the user may add only if truthful.",
    "- Return 6-10 stronger action verbs that fit the target role.",
    "- Return 3-6 concrete suggestions for what the user should add if truthful, such as tools, scope, metrics, customers, timeframes, or outcomes.",
    "- Score each bullet from 0-100 based on clarity, impact, specificity, ATS keyword strength, metric usage, and action verb quality.",
    "- For each score, include a breakdown object with clarity, impact, specificity, metrics, atsKeywordFit, and actionVerbStrength from 0-100.",
    "- For each score, include a short reason and one improvement suggestion.",
    "- Return an overall resume strength summary with overall score, strengths, weaknesses, and next recommended action.",
    "- Return 2-3 short improvement tips for the user's resume input.",
    'Return only JSON in this exact shape: {"bullets":["...","...","...","...","..."],"keywords":["..."],"tips":["..."],"scores":[{"score":85,"reason":"...","suggestion":"...","breakdown":{"clarity":88,"impact":82,"specificity":79,"metrics":75,"atsKeywordFit":84,"actionVerbStrength":90}}],"summary":{"overallScore":84,"strengths":["..."],"weaknesses":["..."],"nextAction":"..."},"missingKeywords":["..."],"actionVerbs":["..."],"whatToAdd":["..."]}.',
  ].join("\n");
}

function buildImprovePrompt(input: ReturnType<typeof getCleanBody>) {
  return [
    "Rewrite only the provided resume bullet into a stronger version.",
    `Target role: ${input.targetRole}`,
    `Experience level: ${input.experienceLevel}`,
    `Industry/domain: ${input.industry || "Not specified"}`,
    `Job description / target posting: ${input.jobDescription || "Not provided"}`,
    `Tools/technologies used: ${input.tools || "Not specified"}`,
    `Metrics/results: ${input.metrics || "Not specified"}`,
    `Tone: ${input.tone}`,
    `Output mode: ${input.outputMode}`,
    `Original bullet: ${input.bullet}`,
    "Rules:",
    "- Keep the meaning truthful to the original bullet.",
    "- Improve specificity, action verb strength, ATS keywords, and measurable impact.",
    "- Return 1-3 concise notes explaining what changed.",
    "- Score the improved bullet from 0-100 based on clarity, impact, specificity, ATS keyword strength, metric usage, and action verb quality.",
    "- Include a breakdown object with clarity, impact, specificity, metrics, atsKeywordFit, and actionVerbStrength from 0-100.",
    "- Keep it concise and recruiter-ready.",
    "- Do not rewrite other bullets.",
    '- Return only JSON in this exact shape: {"bullet":"...","score":{"score":90,"reason":"...","suggestion":"...","breakdown":{"clarity":90,"impact":88,"specificity":84,"metrics":80,"atsKeywordFit":86,"actionVerbStrength":92}},"changes":["..."]}',
  ].join("\n");
}

function buildRewriteExistingPrompt(input: ReturnType<typeof getCleanBody>) {
  return [
    "Score and rewrite the user's existing resume bullet into a stronger before-vs-after version.",
    `Target role: ${input.targetRole}`,
    `Experience level: ${input.experienceLevel}`,
    `Industry/domain: ${input.industry || "Not specified"}`,
    `Job description / target posting: ${input.jobDescription || "Not provided"}`,
    `Tools/technologies used: ${input.tools || "Not specified"}`,
    `Metrics/results: ${input.metrics || "Not specified"}`,
    `Tone: ${input.tone}`,
    `Existing bullet: ${input.existingBullet}`,
    "Rules:",
    "- Preserve truthfulness, including the original scope and ownership.",
    "- Improve action verb, clarity, specificity, ATS keyword fit, and measurable impact.",
    "- When no figures are provided, keep the result qualitative.",
    "- Include 1-3 concise notes explaining what changed.",
    "- Score the improved bullet from 0-100 and include a breakdown object.",
    '- Return only JSON in this exact shape: {"original":"...","bullet":"...","score":{"score":88,"reason":"...","suggestion":"...","breakdown":{"clarity":90,"impact":86,"specificity":82,"metrics":76,"atsKeywordFit":84,"actionVerbStrength":90}},"changes":["..."]}',
  ].join("\n");
}

function cleanGenericBody(rawBody: Record<string, unknown>) {
  return Object.fromEntries(
    Object.entries(rawBody).map(([key, value]) => [
      key,
      sanitizeInput(value, 2_500),
    ]),
  );
}

function buildGenericToolPrompt(slug: string, input: Record<string, string>) {
  const baseRules = [
    "You are SkillMint AI, a practical career writing assistant.",
    "Keep every suggestion truthful, conservative, and recruiter-friendly. Never add a figure, technology, role, or achievement that is absent from the candidate evidence.",
    "Warn users not to overclaim when relevant.",
    "Do not mention any underlying AI provider.",
    "Return only JSON in this exact shape:",
    '{"title":"...","summary":"...","score":84,"scores":[{"label":"Clarity","score":82}],"sections":[{"title":"...","items":["..."],"text":"..."}],"warnings":["..."]}',
  ];

  if (slug === "resume-roast") {
    return [
      ...baseRules,
      "Task: Review the pasted resume bullets or section like a direct but constructive recruiter.",
      `Target role: ${input.targetRole || "Not specified"}`,
      `Experience level: ${input.experienceLevel || "Not specified"}`,
      `Job description: ${input.jobDescription || "Not provided"}`,
      `Resume text: ${input.resumeText || ""}`,
      "Include scores for Clarity, Impact, Metrics, Weak phrases, and ATS readiness.",
      "Sections must include: Recruiter-style critique, Weak phrases detected, Missing metrics suggestions, Improved bullet versions.",
    ].join("\n");
  }

  if (slug === "project-to-resume") {
    return [
      ...baseRules,
      "Task: Turn a project into career assets.",
      `Project name: ${input.projectName || ""}`,
      `Project description: ${input.projectDescription || ""}`,
      `Tech stack / tools: ${input.techStack || ""}`,
      `User contribution: ${input.contribution || ""}`,
      `Metrics/results: ${input.metrics || "Not provided"}`,
      `Target role: ${input.targetRole || "Not specified"}`,
      "Include scores for Technical clarity, Ownership, Tools, Impact, and ATS keywords.",
      "Sections must include: 5 resume bullets, Short project summary, LinkedIn project description, GitHub README description, ATS keywords.",
    ].join("\n");
  }

  if (slug === "cover-letter-generator") {
    return [
      ...baseRules,
      "Task: Write a concise, editable cover letter draft.",
      `Target role: ${input.targetRole || ""}`,
      `Company: ${input.company || ""}`,
      `Job description: ${input.jobDescription || "Not provided"}`,
      `Relevant background: ${input.background || ""}`,
      `Strongest proof: ${input.strongestProof || "Not provided"}`,
      `Tone: ${input.tone || "Professional"}`,
      "Sections must include: Cover letter draft, Why it works, Customization checklist.",
      "Include scores for Role fit, Company relevance, Proof strength, and Tone.",
      "Keep it under 260 words, specific, and not exaggerated.",
    ].join("\n");
  }

  if (slug === "linkedin-headline-generator") {
    return [
      ...baseRules,
      "Task: Generate credible LinkedIn headline options and short positioning copy.",
      `Target role: ${input.targetRole || ""}`,
      `Current role/background: ${input.currentRole || ""}`,
      `Skills/specialty: ${input.specialty || ""}`,
      `Projects/achievements: ${input.achievements || "Not provided"}`,
      `Tone: ${input.tone || "Professional"}`,
      "Sections must include: Headline options, Best option, About section starter, Keywords to include.",
      "Include scores for Keyword strength, Recruiter clarity, and Professional tone.",
      "Keep headlines credible and recruiter-friendly.",
    ].join("\n");
  }

  return "";
}

function getRequiredFieldsForSlug(slug: string) {
  if (slug === "resume-roast") {
    return ["resumeText", "targetRole"];
  }

  if (slug === "job-description-match") {
    return ["jobDescription", "resumeText"];
  }

  if (slug === "project-to-resume") {
    return ["projectName", "projectDescription", "contribution", "targetRole"];
  }

  if (slug === "cover-letter-generator") {
    return ["targetRole", "company", "background"];
  }

  if (slug === "linkedin-headline-generator") {
    return ["targetRole", "specialty"];
  }

  return [];
}

const genericSlugs = new Set([
  "resume-roast",
  "job-description-match",
  "project-to-resume",
  "cover-letter-generator",
  "linkedin-headline-generator",
]);

function ensureGrounded(output: string[], source: string[]) {
  const sourceSkills = new Set(source.flatMap(findSkills));
  const prose = output.map((text) => text.replace(/^\s*\d{1,2}[.)]\s+/gm, ""));
  if (prose.some((text) => unprovidedMetrics(text, source).length)) {
    throw new HttpError(502, "The draft introduced a figure missing from your input. Add a documented figure or try again.");
  }
  if (prose.some((text) => findSkills(text).some((skill) => !sourceSkills.has(skill)))) {
    throw new HttpError(502, "The draft introduced a technology missing from your input. Name the tools you actually used and try again.");
  }
}

function evidenceConstraint(source: string[]) {
  const skills = [...new Set(source.flatMap(findSkills))];
  return [
    "Candidate evidence only:",
    JSON.stringify(source.filter(Boolean)),
    `These are the only recognized technologies permitted in candidate drafts: ${skills.join(", ") || "none"}.`,
    "Any technology or number in the draft must be stated in the candidate evidence. Avoid new performance claims or scope, even if they sound plausible.",
    "Vary the wording of the same supported experience when the evidence cannot support five distinct achievements.",
  ].join("\n");
}

async function groundedGeneration<T>(
  options: Parameters<typeof generateJson>[0],
  parse: (value: unknown) => T,
  draftText: (value: T) => string[],
  source: string[],
) {
  const prompt = `${options.prompt}\n${evidenceConstraint(source)}`;
  const signal = AbortSignal.timeout(23_000);
  const initial = parse(await generateJson({ ...options, prompt, signal }));
  try {
    ensureGrounded(draftText(initial), source);
    return initial;
  } catch (error) {
    if (!(error instanceof HttpError)) throw error;
    const revised = parse(await generateJson({
      ...options,
      signal,
      prompt: `${prompt}\nThe previous draft failed the evidence check. Use only candidate-provided terms and omit all optional figures.`,
    }));
    ensureGrounded(draftText(revised), source);
    return revised;
  }
}

function writingScore(bullet: string, evidence: string[], posting: string): BulletScore {
  const size = bullet.trim().split(/\s+/).length;
  const action = /^(?:built|developed|implemented|designed|analyzed|created|improved|reduced|increased|led|launched|managed|delivered|automated|tested|integrated|coordinated|supported|documented|maintained|migrated|deployed|optimized|wrote|shipped)\b/i.test(bullet);
  const outcome = /\b(?:to|so that|resulting in|which|by)\b/i.test(bullet);
  const skills = findSkills(bullet);
  const quantitative = /\d/.test(bullet) && !unprovidedMetrics(bullet, evidence).length;
  const requiredSkills = findSkills(posting);
  const breakdown = {
    clarity: size >= 12 && size <= 40 ? 100 : size >= 7 && size <= 55 ? 65 : 30,
    impact: outcome ? 90 : 45,
    specificity: Math.min(100, 40 + skills.length * 20 + (quantitative ? 20 : 0)),
    metrics: quantitative ? 100 : 50,
    atsKeywordFit: requiredSkills.length
      ? Math.round(100 * requiredSkills.filter((skill) => skills.includes(skill)).length / requiredSkills.length)
      : 50,
    actionVerbStrength: action ? 100 : 55,
  };
  return {
    score: Math.round(Object.values(breakdown).reduce((sum, item) => sum + item, 0) / 6),
    reason: "Writing heuristic based on length, action verb, specificity, outcome wording and evidenced figures.",
    suggestion: !action ? "Start with a verb that names your actual contribution." :
      !outcome ? "Add a documented outcome or purpose." : "Review the scope and confirm the wording reflects your role.",
    breakdown,
  };
}

export async function POST(request: NextRequest, { params }: RouteContext) {
  const { slug } = await params;
  try {
    if (slug !== "resume-bullet-generator" && !genericSlugs.has(slug)) {
      throw new HttpError(404, "Tool is not available yet.");
    }
    const rawJson = await readJson(request);
    limitRequests(request, "career-tools", 8);
    if (genericSlugs.has(slug)) {
      const input = cleanGenericBody(rawJson);
      if (getRequiredFieldsForSlug(slug).some((field) => !input[field])) {
        throw new HttpError(400, "Please fill in the required fields before generating.");
      }
      if (slug === "job-description-match") {
        const match = matchJob(input.jobDescription, [
          { id: "resume", title: "Your resume text", text: input.resumeText, kind: "self-reported" },
        ]);
        return NextResponse.json({
          title: "Explainable job match",
          summary: "Required skills count twice. Direct matches receive full credit, related skills half credit and missing skills zero. This is lexical role fit, separate from writing quality and ATS outcomes.",
          score: match.score ?? undefined,
          sections: [
            { title: "Requirement breakdown", items: match.rows.map((row) =>
              `${row.skill} | ${row.weight === 2 ? "Required" : "Preferred"} | ${row.status}. ${row.reason}`) },
            { title: "Prioritized improvements", items: match.rows.filter((row) => row.credit < 1).map((row) =>
              `Add evidence for ${row.skill} only if it reflects your experience.`) },
          ],
          warnings: match.rows.length ? ["Resume text is candidate-reported. Use the Evidence Workspace to compare repository sources."] :
            ["No recognized technical skills were found in the job description."],
        });
      }
      const candidateSources = Object.entries(input).filter(([field]) =>
        ["resumeText", "projectName", "projectDescription", "contribution", "techStack", "metrics", "background", "strongestProof", "specialty", "currentRole", "achievements"].includes(field))
        .map(([, value]) => value);
      const result = await groundedGeneration({
        prompt: buildGenericToolPrompt(slug, input), schema: genericSchema,
        lightweight: slug === "linkedin-headline-generator",
      }, parseGenericToolResult, ({ sections }) => sections
        .filter(({ title }) => /draft|rewrites?|versions?|headline options|best option|summary|description|section starter|resume bullets/i.test(title))
        .flatMap(({ items, text }) => [...items ?? [], text ?? ""]), candidateSources);
      if (!result.sections.length) throw new HttpError(502, "The AI response was incomplete. Please try again.");
      return NextResponse.json({ ...result, score: undefined, scores: [] });
    }

    if (rawJson.action !== undefined && !["generate", "improve-bullet", "rewrite-existing"].includes(String(rawJson.action))) {
      throw new HttpError(400, "Unknown generation action.");
    }
    const input = getCleanBody(rawJson as ResumeRequestBody);
    if (!input.targetRole || input.action === "generate" && !input.achievement) {
      throw new HttpError(400, "Enter a target role and describe your work before generating.");
    }
    const evidence = [input.achievement, input.tools, input.metrics];
    if (input.action !== "generate") {
      const existing = input.action === "rewrite-existing";
      const original = existing ? input.existingBullet : input.bullet;
      if (!original) throw new HttpError(400, "Enter a bullet to rewrite.");
      const result = parseImprovedBullet(await generateJson({
        prompt: existing ? buildRewriteExistingPrompt(input) : buildImprovePrompt(input),
        schema: existing ? existingRewriteSchema : rewriteSchema,
        lightweight: true,
        tokens: 1800,
      }));
      if (!result.bullet) throw new HttpError(502, "The AI response was incomplete. Please try again.");
      const sources = [...evidence, original];
      ensureGrounded([result.bullet], sources);
      return NextResponse.json({ ...result, original, score: writingScore(result.bullet, sources, input.jobDescription) });
    }

    const result = await groundedGeneration({ prompt: buildGeneratePrompt(input), schema: resumeSchema },
      parseGeneration, ({ bullets }) => bullets, evidence);
    if (result.bullets.length !== 5) throw new HttpError(502, "The AI did not return five usable bullets. Please try again.");
    const scores = result.bullets.map((bullet) => writingScore(bullet, evidence, input.jobDescription));
    return NextResponse.json({
      ...result, scores,
      summary: { ...result.summary,
        overallScore: Math.round(scores.reduce((sum, score) => sum + score.score, 0) / scores.length) },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
