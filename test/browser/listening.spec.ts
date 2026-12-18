import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
test("local Worker generates audio and covers, ratings survive reload and export to Markdown", async ({
    page,
}) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto("/");
    await page.getByRole("tab", { name: "Listening room", exact: true }).click();
    await expect(page.getByRole("button", { name: "Generate music", exact: true })).toBeEnabled();
    await expect(page.getByAltText(/Cover of track/)).toHaveAttribute("src", /^blob:/);
    await page.getByRole("button", { name: "Generate music", exact: true }).click();
    const audio = page.getByLabel(/Listen to track/);
    await expect(audio).toHaveAttribute("src", /^blob:/, { timeout: 90_000 });
    await expect
        .poll(() => audio.evaluate((a: HTMLAudioElement) => a.readyState))
        .toBeGreaterThan(0);
    const heading = await page.getByRole("heading", { name: /^Track \d+/, level: 2 }).innerText();
    await page
        .locator("label")
        .filter({ has: page.getByText("4 out of 5", { exact: true }) })
        .click();
    await expect(page.getByLabel("4 out of 5", { exact: true })).toBeChecked();
    await page
        .getByRole("textbox", { name: "Track comment (optional)", exact: true })
        .fill("Nice | rhythm");
    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export Markdown", exact: true }).click();
    const download = await downloadPromise;
    const markdown = await readFile((await download.path())!, "utf8");
    expect(markdown).toContain("Rated — 1 / 100");
    expect(markdown).toContain("Nice \\| rhythm");
    expect(markdown).toContain("4/5");
    await page.reload();
    await page.getByRole("tab", { name: "Listening room", exact: true }).click();
    await expect(page.getByRole("heading", { name: heading, exact: true, level: 2 })).toBeVisible();
    await expect(
        page.getByRole("textbox", { name: "Track comment (optional)", exact: true }),
    ).toHaveValue("Nice | rhythm");
    expect(errors).toEqual([]);
});
