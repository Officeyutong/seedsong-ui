import { test, expect } from "@playwright/test";

test("Fast entry preserves wallet popups and keeps advanced tools under Collection", async ({
    page,
}) => {
    const response = await page.goto("/");
    expect(response!.headers()["cross-origin-opener-policy"]).toBe("same-origin-allow-popups");
    expect(await page.evaluate(() => crossOriginIsolated)).toBe(false);
    await expect(page.getByRole("tab")).toHaveText(["Create", "Collection", "Listening room"]);
    await page.getByRole("button", { name: "Mint this DNA", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Mint a record", exact: true })).toBeVisible();
    await page.getByRole("tab", { name: "Collection", exact: true }).click();
    await expect(page.getByRole("tab", { name: "Ensemble", exact: true })).toBeVisible();
    await expect(page.getByRole("tab", { name: "Lineage", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Open settings" }).click();
    await expect(page.getByRole("combobox", { name: "Testnet connection" })).toContainText("Fast");
});

test("P2P entry remains isolated for SharedArrayBuffer", async ({ page }) => {
    const response = await page.goto("/p2p/");
    expect(response!.headers()["cross-origin-opener-policy"]).toBe("same-origin");
    expect(await page.evaluate(() => crossOriginIsolated)).toBe(true);
    await page.getByRole("button", { name: "Open settings" }).click();
    await expect(page.getByRole("combobox", { name: "Testnet connection" })).toContainText("P2P");
});
