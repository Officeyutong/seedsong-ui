import { test } from "node:test";
import assert from "node:assert/strict";
import { ccc } from "@ckb-ccc/core";
import vectors from "./remix-v1.json";
import { remix } from "../src/app/gameplay/remix";
test("remix/1 matches independent BLAKE2b vectors in either selection order", () => {
    for (const v of vectors) {
        const p = [
            { sporeId: "0x01", dna: v.dnaA },
            { sporeId: "0x02", dna: v.dnaB },
        ];
        const point = ccc.OutPoint.from({ txHash: v.txHash, index: v.index });
        assert.equal(remix(p, point), v.child);
        assert.equal(remix(p.reverse(), point), v.child);
    }
});

import { packRawSporeData } from "@ckb-ccc/spore/advanced";
import { verifyLineage } from "../src/app/gameplay/lineage";
import { CLUSTER_ID, SPORE_CODE_HASH, TESTNET_GENESIS } from "../src/app/mint/api";

test("lineage distinguishes verified burns, ordinary mints, altered DNA and missing proofs", async () => {
    const lock = { codeHash: "0x" + "cc".repeat(32), hashType: "type" as const, args: "0x" };
    const fixture = vectors[0];
    const parents = [
        { sporeId: "0x" + "01".repeat(32), dna: fixture.dnaA },
        { sporeId: "0x" + "02".repeat(32), dna: fixture.dnaB },
    ];
    function add(tx: ccc.Transaction, p: (typeof parents)[number]) {
        tx.addOutput(
            { lock, type: { codeHash: SPORE_CODE_HASH, hashType: "data1", args: p.sporeId } },
            packRawSporeData({
                clusterId: CLUSTER_ID,
                contentType: "dob/1",
                content: new TextEncoder().encode(JSON.stringify({ dna: p.dna })),
            }),
        );
    }
    const origin = ccc.Transaction.from({});
    parents.forEach((p) => add(origin, p));
    const inputs = parents.map((_, index) => ({
        previousOutput: { txHash: origin.hash(), index },
    }));
    const first = ccc.OutPoint.from(inputs[0].previousOutput);
    const child = {
        dna: remix(parents, first),
        sporeId: ccc.hashTypeId(ccc.CellInput.from(inputs[0]), 0),
    };
    async function check(dna: string, count: number, missing = false) {
        const tx = ccc.Transaction.from({ inputs: inputs.slice(0, count) });
        add(tx, { ...child, dna });
        const client = {
            getHeaderByNumber: async () => ({ hash: TESTNET_GENESIS }),
            getTransactionNoCache: async (hash: ccc.HexLike) => {
                const transaction =
                    hash === tx.hash()
                        ? tx
                        : !missing && hash === origin.hash()
                          ? origin
                          : undefined;
                return transaction && { transaction, status: "committed" as const };
            },
        };
        return verifyLineage(
            ccc.OutPoint.from({ txHash: tx.hash(), index: 0 }),
            () => {},
            client as Parameters<typeof verifyLineage>[2],
        );
    }
    assert.match(await check(child.dna, 2), /^Valid/);
    assert.match(await check("ff".repeat(32), 2), /^Invalid/);
    assert.match(await check(child.dna, 1), /^Invalid/);
    await assert.rejects(check(child.dna, 2, true), /proof unavailable/);
});
