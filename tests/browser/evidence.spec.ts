import { expect, test } from "@playwright/test";
import { sampleVault } from "../../lib/evidence/sample";

for (const viewport of [{ width: 1440, height: 960 }, { width: 820, height: 980 }, { width: 390, height: 844 }]) {
  test(`sample flow at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto("/");
    const capture = process.env.SKILLMINT_CAPTURE_DOCS === "1" && viewport.width === 1440;
    if (capture) await page.screenshot({ path: "docs/screenshots/home.png" });
    await page.getByRole("button", { name: "Sources", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Project source excerpts" })).toBeVisible();
    await page.getByRole("link", { name: "Try recruiter demo" }).click();
    await expect(page.getByText("Synthetic sample.", { exact: false })).toBeVisible();
    if (capture) await page.screenshot({ path: "docs/screenshots/repository.png" });
    await page.getByRole("button", { name: "Match a role" }).click();
    await page.getByRole("button", { name: "Compare requirements" }).click();
    await expect(page.getByText("75%", { exact: true }).first()).toBeVisible();
    if (capture) await page.screenshot({ path: "docs/screenshots/job-match.png" });
    await page.getByRole("button", { name: "Review resume claims" }).click();
    await page.getByRole("button", { name: "Check sample claim" }).click();
    await expect(page.getByText("Unsupported", { exact: true })).toBeVisible();
    if (capture) await page.screenshot({ path: "docs/screenshots/claim-review.png", fullPage: true });
    await page.getByRole("button", { name: "Use confirmed contribution" }).click();
    await expect(page.getByLabel("Resume bullet to check")).toHaveValue(sampleVault.asset);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
    await page.getByRole("button", { name: "4 Interview prep" }).click();
    await expect(page.getByRole("heading", { name: "Interview prep" })).toBeVisible();
    await page.getByRole("button", { name: "Exit sample" }).click();
    await expect(page.getByLabel("Public GitHub repository")).toBeVisible();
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
