export type Schema =
  | { type: "string" | "number" | "null" }
  | { type: "array"; items: Schema }
  | { type: "object"; properties: Record<string, Schema>; required: string[]; additionalProperties: false }
  | { anyOf: Schema[] };

export const string = { type: "string" } as const;
const number = { type: "number" } as const;
export const array = (items: Schema): Schema => ({ type: "array", items });
export const object = (properties: Record<string, Schema>): Schema => ({
  type: "object", properties, required: Object.keys(properties), additionalProperties: false,
});

export function conforms(value: unknown, schema: Schema): boolean {
  if ("anyOf" in schema) return schema.anyOf.some((choice) => conforms(value, choice));
  switch (schema.type) {
    case "string": return typeof value === "string";
    case "number": return typeof value === "number" && Number.isFinite(value);
    case "null": return value === null;
    case "array": return Array.isArray(value) && value.length <= 50 && value.every((item) => conforms(item, schema.items));
    case "object": {
      if (!value || typeof value !== "object" || Array.isArray(value)) return false;
      const record = value as Record<string, unknown>;
      return Object.keys(record).length === schema.required.length &&
        schema.required.every((key) => Object.hasOwn(record, key) && conforms(record[key], schema.properties[key]));
    }
  }
}

const strings = array(string);
const score = object({
  score: number, reason: string, suggestion: string,
  breakdown: object({
    clarity: number, impact: number, specificity: number, metrics: number,
    atsKeywordFit: number, actionVerbStrength: number,
  }),
});

export const resumeSchema = object({
  bullets: strings, keywords: strings, tips: strings, scores: array(score),
  summary: object({ overallScore: number, strengths: strings, weaknesses: strings, nextAction: string }),
  missingKeywords: strings, actionVerbs: strings, whatToAdd: strings,
});
export const rewriteSchema = object({ bullet: string, score, changes: strings });
export const existingRewriteSchema = object({ original: string, bullet: string, score, changes: strings });
export const genericSchema = object({
  title: string, summary: string, score: number,
  scores: array(object({ label: string, score: number })),
  sections: array(object({ title: string, items: strings, text: string })),
  warnings: strings,
});
