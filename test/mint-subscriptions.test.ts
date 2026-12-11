import test from "node:test";
import assert from "node:assert/strict";
import { ccc } from "@ckb-ccc/core";
import { mintSubscriptions, MINT_DEPLOYMENT_SCRIPTS } from "../src/app/chain/mintScripts";
import { subscriptionUpdates } from "../src/app/chain/subscriptions";
import { DEFAULT_START_HEIGHT } from "../src/app/chain/scan";
test("batch includes Cluster, public authorization and all distinct wallet locks", () => {
    const wallet = ccc.Script.from({
        codeHash: "0x" + "11".repeat(32),
        hashType: "type",
        args: "0x",
    });
    const entries = mintSubscriptions([wallet, wallet]);
    assert.equal(entries.length, 3);
    const plan = subscriptionUpdates([], entries, {}, DEFAULT_START_HEIGHT);
    assert.equal(plan.updates.length, 3);
    assert.ok(plan.updates.every((u) => u.blockNumber === DEFAULT_START_HEIGHT - 1n));
    assert.equal(
        plan.updates[0].script.hash(),
        "0x519d48285f2694edd2045317ccf3251fa3f2e4a00355de83db5e70ad889b93b3",
    );
});
test("warm batches preserve cursors and earlier configured history rewinds once", () => {
    const entries = mintSubscriptions([]);
    const first = subscriptionUpdates([], entries, {}, DEFAULT_START_HEIGHT);
    const scanned = entries.map((entry) => ({ ...entry, blockNumber: 23356235n }));
    const warm = subscriptionUpdates(
        scanned,
        [...MINT_DEPLOYMENT_SCRIPTS, ...entries],
        first.origins,
        DEFAULT_START_HEIGHT,
    );
    assert.deepEqual(warm.updates, []);
    const earlier = subscriptionUpdates(scanned, entries, warm.origins, 0n);
    assert.equal(earlier.updates.length, 2);
    assert.ok(earlier.updates.every((u) => u.blockNumber === 0n));
    assert.deepEqual(subscriptionUpdates(scanned, entries, earlier.origins, 0n).updates, []);
});
