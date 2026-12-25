import { expect, test } from "@playwright/test";
import { sampleVault } from "../../lib/evidence/sample";
import { readFile } from "node:fs/promises";

for (const viewport of [{ width: 1440, height: 960 }, { width: 820, height: 980 }, { width: 390, height: 844 }]) {
  test(`sample flow at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto("/");
    await page.getByRole("button", { name: "Apply safer wording" }).click();
    await expect(page.locator("mark")).toHaveCount(0);
    await page.getByRole("button", { name: "Show original draft" }).click();
    const capture = process.env.SKILLMINT_CAPTURE_DOCS === "1" && viewport.width === 1440;
    if (capture) await page.screenshot({ path: "docs/screenshots/home.png" });
    await page.getByRole("button", { name: "Sources", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Project source excerpts" })).toBeVisible();
    await page.getByRole("link", { name: "Try recruiter demo" }).click();
    await expect(page.getByText("Synthetic sample.", { exact: false })).toBeVisible();
    if (capture) await page.screenshot({ path: "docs/screenshots/repository.png" });
    await page.getByRole("button", { name: "Match a role" }).click();
    await expect(page.getByRole("heading", { name: "Job match", exact: true })).toBeFocused();
    await expect(page.getByRole("button", { name: "Compare requirements" })).toBeVisible();
    await expect(page.getByText("75%", { exact: true }).first()).toBeVisible();
    await page.getByRole("button", { name: "Gaps", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Docker Preferred" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "TypeScript Required" })).toHaveCount(0);
    await page.getByRole("button", { name: "All requirements" }).click();
    if (capture) {
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.screenshot({ path: "docs/screenshots/job-match.png" });
    }
    await page.getByRole("button", { name: "Review resume claims" }).click();
    await page.getByRole("button", { name: /Unsupported.*47%/ }).click();
    await expect(page.getByText("Unsupported", { exact: true })).toBeVisible();
    if (capture) {
      await page.getByRole("heading", { name: "Claim review", exact: true }).evaluate((heading) => {
        window.scrollTo(0, heading.getBoundingClientRect().top + window.scrollY - 100);
      });
      await page.screenshot({ path: "docs/screenshots/claim-review.png" });
    }
    await page.getByRole("button", { name: /Candidate-confirmed.*Implemented parcel/i }).click();
    await expect(page.getByRole("region", { name: "Claim review" }).getByText("Your confirmed contribution (self-reported)", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Use confirmed contribution" }).click();
    await expect(page.getByLabel("Resume bullet to check")).toHaveValue(sampleVault.asset);
    if (viewport.width === 390 && process.env.SKILLMINT_CAPTURE_DOCS === "1") {
      await page.screenshot({ path: "test-results/claims-mobile.png" });
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
    await page.getByRole("button", { name: "Interview prep", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Interview prep" })).toBeVisible();
    await page.getByText("View source and answer outline").first().click();
    await expect(page.getByText("Your contribution:", { exact: false }).first()).toBeVisible();
    await page.getByRole("button", { name: "Evidence vault", exact: true }).click();
    await expect(page.getByText("Saved job description")).toBeVisible();
    await page.getByRole("button", { name: "Exit sample" }).click();
    await expect(page.getByLabel("Public GitHub repository")).toBeVisible();
    await expect(page).toHaveURL(/\/workspace$/);
  });
}

test("repository import persists and can be cleared", async ({ page }) => {
  await page.route("**/api/evidence/import", (route) => route.fulfill({ json: sampleVault.project }));
  await page.goto("/workspace");
  await page.getByLabel("Public GitHub repository").fill("https://github.com/octocat/Hello-World");
  await page.getByRole("button", { name: "Import repository" }).click();
  await expect(page.getByRole("heading", { name: "Sample / Parcel Ledger" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Sample / Parcel Ledger" })).toBeVisible();
  await page.getByRole("button", { name: "Clear vault", exact: true }).click();
  await page.getByRole("button", { name: "Clear saved data" }).click();
  await expect(page.getByRole("heading", { name: "Sample / Parcel Ledger" })).toHaveCount(0);
});

test("six tool workspaces load at desktop, tablet and mobile widths", async ({ page }) => {
  const pages = [
    ["resume-bullet-generator", "Resume Bullet Generator"],
    ["resume-roast", "Resume Roast"],
    ["job-description-match", "Job Description Match"],
    ["project-to-resume", "Project to Resume"],
    ["cover-letter-generator", "Cover Letter Generator"],
    ["linkedin-headline-generator", "LinkedIn Headline Generator"],
  ];
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  for (const width of [1440, 820, 390]) {
    await page.setViewportSize({ width, height: 900 });
    for (const [slug, title] of pages) {
      await page.goto(`/tools/${slug}`);
      await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
      await expect(page.getByRole("link", { name: "Evidence workspace", exact: true }).first()).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      if (process.env.SKILLMINT_CAPTURE_DOCS === "1" && slug === "resume-bullet-generator") {
        await page.screenshot({ path: `test-results/tool-${width}.png` });
      }
    }
  }
  expect(errors).toEqual([]);
});

test("resume generator export labels fit and TXT can be downloaded", async ({ page }) => {
  const bullet = "Documented a TypeScript input validator to explain date validation rules.";
  await page.route("**/api/tools/resume-bullet-generator", (route) => route.fulfill({ json: { bullets: [bullet] } }));
  await page.goto("/tools/resume-bullet-generator");
  await page.getByRole("button", { name: /Software project/ }).click();
  await page.getByRole("button", { name: "Generate bullets", exact: true }).click();
  await expect(page.getByRole("article").getByText(bullet, { exact: true })).toBeVisible();

  const strip = page.locator(".output-export-strip");
  for (const width of [1440, 1024, 820, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    for (const label of ["Copy", "TXT", "Markdown", "LinkedIn", "Docs"]) {
      const button = strip.getByRole("button", { name: label, exact: true });
      await expect(button).toBeEnabled();
      expect(await button.evaluate((element) => element.scrollWidth)).toBeLessThanOrEqual(
        await button.evaluate((element) => element.clientWidth),
      );
    }
  }
  for (const label of ["TXT", "Markdown"]) {
    const event = page.waitForEvent("download");
    await strip.getByRole("button", { name: label, exact: true }).click();
    const download = await event;
    expect(download.suggestedFilename()).toMatch(label === "TXT" ? /\.txt$/ : /\.md$/);
    expect(await readFile(await download.path(), "utf8")).toContain(bullet);
  }
});

test("evidence handoff does not mix a past role or its figures with the new contribution", async ({ page }) => {
  await page.goto("/");
  await page.evaluate((sample) => {
    localStorage.setItem("skillmint-evidence-v1", JSON.stringify(sample));
    localStorage.setItem("skillmint:resume-bullet-generator:form", JSON.stringify({ tools: "Redis", metrics: "42%" }));
  }, sampleVault);
  await page.goto("/tools/resume-bullet-generator?evidence=1");
  await expect(page.getByLabel(/Achievement or task/i)).toHaveValue(sampleVault.contribution);
  await expect(page.getByLabel(/Tools\/technologies used/i)).toHaveValue("");
  await expect(page.getByLabel(/Optional metrics/i)).toHaveValue("");
});

test("storage disabled does not block reviewing a contribution or opening the generator", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, "localStorage", {
    get() { throw new DOMException("Disabled", "SecurityError"); },
  }));
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/workspace");
  await page.getByRole("button", { name: "Claim review", exact: true }).click();
  await page.getByLabel("Your contribution", { exact: true }).fill("Reviewed validation.");
  await expect(page.getByText(/Changes are only in this tab/)).toBeVisible();
  await page.goto("/tools/resume-bullet-generator");
  await page.getByRole("button", { name: /Software project/ }).click();
  await expect(page.getByLabel(/Achievement or task/i)).not.toHaveValue("");
  expect(errors).toEqual([]);
});

test("a zero technical match survives report export", async ({ page }) => {
  await page.goto("/tools/job-description-match");
  await page.locator("form textarea").nth(0).fill("Required: Redis");
  await page.locator("form textarea").nth(1).fill("Wrote SQL reports.");
  await page.getByRole("button", { name: "Check job match" }).click();
  const event = page.waitForEvent("download");
  await page.getByRole("button", { name: "TXT", exact: true }).click();
  expect(await readFile(await (await event).path(), "utf8")).toContain("Overall score: 0/100");
});

if (process.env.SKILLMINT_LIVE_IMPORT === "1") {
  test("public repository to role fit, reviewed claim and interview sources", async ({ page }) => {
    const repo = "https://github.com/sidhesh0706/skillmint-ai";
    const note = "Reviewed the TypeScript dependencies declared in the project package manifest.";
    await page.goto("/workspace");
    await page.getByLabel("Public GitHub repository").fill(repo);
    const response = page.waitForResponse("**/api/evidence/import");
    await page.getByRole("button", { name: "Import repository" }).click();
    const result = await response;
    expect(result.status()).toBe(200);
    const project = await result.json();
    expect(project.commit).toMatch(/^[a-f0-9]{40}$/);
    await page.locator("summary").filter({ hasText: /^package\.json$/ }).click();
    await expect(page.getByRole("link", { name: "package.json", exact: true })).toHaveAttribute("href", repo + "/blob/" + project.commit + "/package.json");
    await page.getByRole("button", { name: "Match a role" }).click();
    await page.getByLabel("Job description").fill("Required: TypeScript. Preferred: Kafka.");
    await page.getByRole("button", { name: "Compare requirements" }).click();
    await expect(page.getByRole("heading", { name: "TypeScript Required" })).toBeVisible();
    await expect(page.getByText("67%", { exact: true }).first()).toBeVisible();
    await page.getByRole("button", { name: "Review resume claims" }).click();
    await page.getByLabel("Your contribution", { exact: true }).fill(note);
    await page.getByLabel(/I confirm this describes/).check();
    // SkillMint's README now contains the demo's 47% example. Use a separate fixture.
    await page.getByLabel("Resume bullet to check").fill(note + " Reduced latency by 94.137%.");
    await page.getByRole("button", { name: "Check claims" }).click();
    await expect(page.getByRole("button", { name: /Unsupported.*94\.137%/ })).toBeVisible();
    await page.getByRole("button", { name: "Use confirmed contribution" }).click();
    await page.reload();
    await page.getByRole("button", { name: "Interview prep", exact: true }).click();
    await page.getByText("View source and answer outline").first().click();
    await expect(page.getByText("Your contribution: " + note).first()).toBeVisible();
    console.log("Verified public repository revision:", project.commit);
  });
}
