import { expect, test } from "@playwright/test";
import { sampleVault } from "../../lib/evidence/sample";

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
    await page.getByRole("button", { name: /confirmation required.*Implemented parcel/i }).click();
    await expect(page.getByRole("region", { name: "Claim review" }).getByText("Your confirmed contribution", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Use confirmed contribution" }).click();
    await expect(page.getByLabel("Resume bullet to check")).toHaveValue(sampleVault.asset);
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
  const download = page.waitForEvent("download");
  await strip.getByRole("button", { name: "TXT", exact: true }).click();
  expect((await download).suggestedFilename()).toMatch(/\.txt$/);
});
