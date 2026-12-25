import { HttpError } from "../http";
import { findSkills, type Evidence } from "./engine";

const slug = /^[a-zA-Z0-9_.-]{1,100}$/;
const shaPattern = /^[a-f0-9]{40}$/;

export function parseRepository(value: unknown) {
  if (typeof value !== "string" || value.length > 260) throw new HttpError(400, "Enter a public GitHub repository URL.");
  try {
    const url = new URL(value.trim());
    const parts = url.pathname.replace(/\/$/, "").split("/");
    const [, owner, rawName] = parts;
    const name = rawName?.replace(/\.git$/, "");
    if (url.protocol === "https:" && url.host === "github.com" &&
      !url.username && !url.password && !url.search && !url.hash && parts.length === 3 &&
      /^[a-z\d](?:[a-z\d-]{0,38})$/i.test(owner) && slug.test(name) && name !== "." && name !== "..") {
      return { owner, name };
    }
  } catch {
    // Return a stable validation error for malformed URLs.
  }
  throw new HttpError(400, "Use a GitHub URL in the form https://github.com/owner/repository.");
}

export type ProjectReport = {
  name: string;
  url: string;
  commit: string;
  description: string;
  languages: string[];
  skills: string[];
  directories: string[];
  checks: string[];
  evidence: Evidence[];
  limitations: string[];
};

type Entry = { path: string; type: string; size?: number };
const rootFiles = /^(?:readme(?:\.md|\.rst|\.txt)?|package\.json|pyproject\.toml|requirements\.txt|go\.mod|cargo\.toml|vercel\.json|netlify\.toml|dockerfile|compose\.ya?ml|docker-compose\.ya?ml|next\.config\.[cm]?[jt]s|makefile)$/i;
const selectedDocs = /^(?:benchmarks?\/(?:readme\.md|results?\.md)|docs\/(?:architecture|benchmarks?|testing|deployment|performance)\.md)$/i;

function allowedFile(path: string) {
  return rootFiles.test(path) || selectedDocs.test(path) || /^\.github\/workflows\/[\w.-]+\.ya?ml$/.test(path);
}

function extractFile(path: string, text: string) {
  if (path === "package.json") {
    try {
      const data = JSON.parse(text);
      const deps = Object.keys({ ...data.dependencies, ...data.devDependencies }).slice(0, 55);
      return [
        deps.length && `Declared dependencies: ${deps.map((name) =>
          name === "next" ? "Next.js" : name === "express" ? "Express.js" : name).join(", ")}.`,
        Object.hasOwn(data.scripts ?? {}, "test") && "Defines a test script.",
      ].filter(Boolean).join(" ").slice(0, 1600);
    } catch {
      return "";
    }
  }
  return text.split(/\r?\n/).filter((line) => {
    if (/ignore.*(?:instruction|system|prompt)|reveal.*(?:secret|token)|BEGIN .*PRIVATE KEY|\b(?:password|api[_-]?key|token|authorization|secret)\s*[:=]|(?:ghp_|github_pat_|gsk_|sk-)[\w-]{12,}/i.test(line)) return false;
    return !line.includes("\u0000");
  }).join("\n").trim().slice(0, 1600);
}

async function boundedJson(response: Response, maximum: number) {
  if (Number(response.headers.get("content-length")) > maximum) {
    await response.body?.cancel();
    throw new HttpError(502, "GitHub returned more data than the import limit.");
  }
  const reader = response.body?.getReader();
  if (!reader) throw new HttpError(502, "GitHub returned an empty response.");
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = "";
  try {
    while (true) {
      const item = await reader.read();
      if (item.done) return JSON.parse(text + decoder.decode());
      bytes += item.value.byteLength;
      if (bytes > maximum) {
        await reader.cancel();
        throw new HttpError(502, "GitHub returned more data than the import limit.");
      }
      text += decoder.decode(item.value, { stream: true });
    }
  } finally {
    reader.releaseLock();
  }
}

export async function importRepository(value: unknown, send: typeof fetch = fetch): Promise<ProjectReport> {
  const { owner, name } = parseRepository(value);
  const path = `/repos/${owner}/${name}`;
  const url = `https://github.com/${owner}/${name}`;
  const token = process.env.GITHUB_TOKEN?.trim();
  const signal = AbortSignal.timeout(17_000);
  async function get<T>(suffix: string, limit: number): Promise<T> {
    try {
      const response = await send(`https://api.github.com${path}${suffix}`, {
        redirect: "error", cache: "no-store", signal,
        headers: { Accept: "application/vnd.github+json", "User-Agent": "SkillMint-AI",
          "X-GitHub-Api-Version": "2022-11-28", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      });
      if (response.status === 404) throw new HttpError(404, "GitHub could not find this public repository or file.");
      if (response.status === 429 || response.status === 403 && response.headers.get("x-ratelimit-remaining") === "0") {
        throw new HttpError(429, "GitHub's API quota has been reached. Try again later.");
      }
      if (!response.ok) throw new HttpError(502, "GitHub could not complete the import.");
      return await boundedJson(response, limit) as T;
    } catch (error) {
      if (error instanceof HttpError) throw error;
      if (signal.aborted) throw new HttpError(504, "GitHub took too long to respond. Please retry.");
      throw new HttpError(502, "GitHub could not be reached.");
    }
  }
  const repo = await get<{ private: boolean; default_branch: string; description?: string; size?: number }>("", 50_000);
  if (repo.private !== false) throw new HttpError(400, "Only public repositories can be imported.");
  if (!repo.default_branch || (repo.size ?? 0) > 500_000) {
    throw new HttpError(422, "This repository is empty or too large for bounded analysis.");
  }
  // Branch metadata includes the pinned commit and tree without the commit's file diffs.
  const [branch, languages] = await Promise.all([
    get<{ commit?: { sha?: string; commit?: { tree?: { sha?: string } } } }>(`/branches/${encodeURIComponent(repo.default_branch)}`, 50_000),
    get<Record<string, number>>("/languages", 20_000),
  ]);
  const revision = branch.commit?.sha;
  const treeSha = branch.commit?.commit?.tree?.sha;
  if (typeof revision !== "string" || typeof treeSha !== "string" || !shaPattern.test(revision) || !shaPattern.test(treeSha)) {
    throw new HttpError(502, "GitHub did not return a usable revision.");
  }
  const tree = await get<{ tree: Entry[]; truncated?: boolean }>(`/git/trees/${treeSha}?recursive=1`, 400_000);
  const entries = tree.tree.filter(({ path }) => /^[\w./@+()[\]-]{1,200}$/.test(path) &&
    path.split("/").every((part) => part && part !== "." && part !== ".."));
  const revisionLink = `${url}/tree/${revision}`;
  const fileLink = (path: string) => `${url}/blob/${revision}/${path.split("/").map(encodeURIComponent).join("/")}`;
  const files = entries.filter((entry) => entry.type === "blob");
  const allowed = files.filter(({ path, size }) => allowedFile(path) && typeof size === "number" && size <= 26_000);
  const priority = (path: string) => rootFiles.test(path) ? 0 : selectedDocs.test(path) ? 1 : 2;
  const chosen = allowed.sort((a, b) => priority(a.path) - priority(b.path) || a.path.localeCompare(b.path)).slice(0, 7);
  const evidence: Evidence[] = [];
  const description = extractFile("", repo.description ?? "").slice(0, 300);
  if (description) evidence.push({ id: "overview", title: "GitHub description (live metadata)", text: description, url, kind: "repository" });
  if (Object.keys(languages).length) evidence.push({
    id: "languages", title: "GitHub languages (live metadata)", text: `Languages: ${Object.keys(languages).join(", ")}.`, url, kind: "repository",
  });
  const directories = entries.filter(({ path, type }) => type === "tree" && !path.includes("/")).map(({ path }) => path).slice(0, 16);
  if (directories.length) evidence.push({ id: "tree", title: "Repository layout", text: `Top-level directories: ${directories.join(", ")}.`, url: revisionLink, kind: "repository" });
  const signals = files.filter(({ path }) =>
    /(?:^|\/)(?:__tests__|tests?)\/|\.(?:test|spec)\.[\w]+$|(?:^|\/)api\/.+\/route\.[jt]s$|^\.github\/workflows\/|^(?:dockerfile|vercel\.json|compose\.ya?ml)$/i.test(path)).slice(0, 12);
  for (const { path } of signals) {
    const label = /\/route\.[jt]s$/.test(path) ? "API route file" : /^\.github/.test(path) ? "GitHub Actions workflow" :
      /test|spec/i.test(path) ? "Test file (execution unverified)" : "Deployment configuration";
    evidence.push({ id: `path-${path}`, title: path, text: `${label}: ${path}`, url: fileLink(path), kind: "repository" });
  }
  const outcomes = await Promise.allSettled(chosen.map(async ({ path: file }) => {
    const content = await get<{ encoding: string; content: string }>(`/contents/${file.split("/").map(encodeURIComponent).join("/")}?ref=${revision}`, 41_000);
    if (content.encoding !== "base64" || typeof content.content !== "string") return null;
    const text = extractFile(file, Buffer.from(content.content, "base64").toString("utf8"));
    return text ? { id: `file-${file}`, title: file, text, url: fileLink(file), kind: "repository" as const } : null;
  }));
  for (const outcome of outcomes) {
    if (outcome.status === "fulfilled" && outcome.value) evidence.push(outcome.value);
  }
  const limitations = ["Repository evidence does not establish personal ownership. Tests and benchmarks were not run."];
  if (tree.truncated || files.some((file) => allowedFile(file.path) && !chosen.includes(file)) ||
    outcomes.some((item) => item.status === "rejected" || !item.value)) {
    limitations.push("This report covers a bounded selection. Some repository content was omitted or unavailable.");
  }
  return { name: `${owner}/${name}`, url, commit: revision, description, languages: Object.keys(languages),
    skills: findSkills(evidence.map(({ text }) => text).join("\n")), directories, checks: signals.map(({ path }) => path),
    evidence: evidence.sort((a, b) => Number(b.id.startsWith("file-")) - Number(a.id.startsWith("file-"))), limitations };
}
