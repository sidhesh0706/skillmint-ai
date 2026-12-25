import { z } from "zod";

const source = z.object({
  id: z.string().max(220),
  title: z.string().max(220),
  text: z.string().max(4000),
  kind: z.enum(["repository", "self-reported"]),
  url: z.url({ protocol: /^https$/, hostname: /^github\.com$/ }).optional(),
});

const project = z.object({
  name: z.string(),
  url: z.url({ protocol: /^https$/, hostname: /^github\.com$/ }),
  commit: z.string(),
  description: z.string(),
  languages: z.array(z.string()),
  skills: z.array(z.string()),
  directories: z.array(z.string()),
  checks: z.array(z.string()),
  evidence: z.array(source).max(30),
  limitations: z.array(z.string()),
});

export const vaultSchema = z.object({
  version: z.literal(1),
  project: project.nullable(),
  posting: z.string().max(6000),
  contribution: z.string().max(1000),
  confirmed: z.boolean(),
  bullet: z.string().max(1200),
  selectedIds: z.array(z.string()).max(30),
  asset: z.string().max(1200),
  citationIds: z.array(z.string()).max(8).default([]),
});

export type Vault = z.infer<typeof vaultSchema>;
export const emptyVault: Vault = { version: 1, project: null, posting: "", contribution: "", confirmed: false, bullet: "", selectedIds: [], asset: "", citationIds: [] };
const key = "skillmint-evidence-v1";

export function readVault(storage?: Pick<Storage, "getItem">): Vault {
  try {
    const value = (storage ?? localStorage).getItem(key);
    return value ? vaultSchema.parse(JSON.parse(value)) : emptyVault;
  } catch {
    return emptyVault;
  }
}

export function saveVault(storage: Pick<Storage, "setItem">, value: Vault) {
  storage.setItem(key, JSON.stringify(vaultSchema.parse(value)));
}

export function clearVault(storage: Pick<Storage, "removeItem">) {
  storage.removeItem(key);
}

const sensitive = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b|(?:gh[pousr]_|github_pat_|gsk_|sk-)[\w-]{12,}|BEGIN [A-Z ]*PRIVATE KEY/i;
export const draftInput = z.object({
  sources: z.array(source.pick({ id: true, text: true }).refine(({ id, text }) =>
    Boolean(id.trim() && text.trim()) && !sensitive.test(id) && !sensitive.test(text))).min(1).max(8),
  contribution: z.string().trim().min(1).max(1000).refine((text) => !sensitive.test(text)),
});
