import { test, expect } from "@playwright/test";
import transaction from "../fixtures/ccc-transaction.json" with { type: "json" };

test("Collection reports a node rejection and safely handles damaged receipt fields", async ({
    page,
}) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const requests: string[] = [];
    await page.route("**/test-rpc", (route) => {
        const { id, method } = route.request().postDataJSON();
        requests.push(method);
        return route.fulfill({
            json: {
                jsonrpc: "2.0",
                id,
                result: {
                    transaction: null,
                    tx_status: { status: "rejected", reason: "Conflicting input" },
                },
            },
        });
    });
    await page.goto("/");
    const receipt = {
        hash: transaction.hash,
        signed: transaction.bytes,
        recipient: "test-recipient",
        parents: ["0x" + "11".repeat(32)],
    };
    await page.evaluate((item) => {
        localStorage.setItem("seedsong.rpc", location.origin + "/test-rpc");
        localStorage.setItem("seedsong.burns.v1", JSON.stringify([item]));
    }, receipt);
    await page.reload();
    await page.getByRole("tab", { name: "Collection" }).click();
    await page.getByRole("button", { name: "Check confirmation" }).click();
    await expect(page.getByText("Rejected by the node. Conflicting input")).toBeVisible();
    const damaged = JSON.stringify([{ ...receipt, parents: [{}] }]);
    await page.evaluate((data) => localStorage.setItem("seedsong.burns.v1", data), damaged);
    await page.reload();
    await page.getByRole("tab", { name: "Collection" }).click();
    await expect(page.getByText(/Cannot read saved gameplay receipts/)).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem("seedsong.burns.v1"))).toBe(damaged);
    expect(requests).toEqual(["get_transaction"]);
    expect(errors).toEqual([]);
});

test("an unavailable saved decoder does not lock Create or erase the setting", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const custom = JSON.stringify({ source: "chain", txHash: "0x" + "12".repeat(32), index: 0 });
    await page.addInitScript((settings) => {
        localStorage.setItem("seedsong.decoder", settings);
        localStorage.setItem("seedsong.rpc", location.origin + "/test-rpc");
    }, custom);
    await page.route("**/test-rpc", (route) =>
        route.fulfill({
            json: { jsonrpc: "2.0", id: route.request().postDataJSON().id, result: null },
        }),
    );
    await page.goto("/");
    await expect(page.getByText(/Create is using the bundled decoder/)).toBeVisible();
    await expect(page.getByRole("img", { name: /Seedsong cover/ })).toBeVisible();
    await expect(page.getByRole("button", { name: "Mint this DNA" })).toBeEnabled();
    expect(await page.evaluate(() => localStorage.getItem("seedsong.decoder"))).toBe(custom);
    expect(errors).toEqual([]);
});

test("an unreadable local session preserves old data and still allows listening", async ({
    page,
}) => {
    await page.goto("/");
    const key = await page.evaluate(async () => {
        const data = await (await fetch("/listening/m4-100/manifest.json")).json();
        const key = "seedsong.listening." + data.id + "." + data.wasmSha256;
        localStorage.setItem(key, "{");
        return key;
    });
    await page.getByRole("tab", { name: "Listening room" }).click();
    await expect(page.getByText(/This session is temporary/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Generate music", exact: true })).toBeEnabled({
        timeout: 15000,
    });
    await page
        .getByRole("textbox", { name: "Track comment (optional)" })
        .fill("Temporary feedback");
    await expect(page.getByRole("textbox", { name: "Track comment (optional)" })).toHaveValue(
        "Temporary feedback",
    );
    expect(await page.evaluate((k) => localStorage.getItem(k), key)).toBe("{");
});
