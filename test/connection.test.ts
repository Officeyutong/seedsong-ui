import test from "node:test";
import assert from "node:assert/strict";
import { ccc } from "@ckb-ccc/core";
import { connectionMode, validateRpcUrl } from "../src/app/chain/connection";
import { RpcCkb, chainTransport } from "../src/app/chain/client";

test("RPC rejection frees only live inputs still reserved by that transaction", async () => {
    const client = new RpcCkb("https://example.invalid/");
    const lock = { codeHash: "0x" + "22".repeat(32), hashType: "type" as const, args: "0x" };
    const cells = [0, 1, 2].map((index) =>
        ccc.Cell.from({
            outPoint: { txHash: "0x" + "11".repeat(32), index },
            cellOutput: { lock, capacity: 6100000000n },
            outputData: "0x",
        }),
    );
    const tx = ccc.Transaction.from({
        inputs: cells.map((cell) => ({ previousOutput: cell.outPoint })),
        outputs: [cells[0].cellOutput],
        outputsData: ["0x"],
    });
    const replacement = ccc.Transaction.from({ inputs: [{ previousOutput: cells[2].outPoint }] });
    client.sendTransactionNoCache = async (value) => ccc.Transaction.from(value).hash();
    client.getCellLiveOnChain = async (point) =>
        cells.find((cell, index) => index !== 1 && cell.outPoint.eq(point));
    client.send = async () => ({ transaction: null, tx_status: { status: "rejected" } });
    await client.sendTransaction(tx);
    await client.sendTransaction(replacement);
    assert.equal(await client.cache.isUnusable(cells[0].outPoint), true);
    await client.fetchTransactionStatus(tx.hash(), tx);
    assert.equal(await client.cache.isUnusable(cells[0].outPoint), false);
    assert.equal(await client.cache.isUnusable(cells[1].outPoint), true);
    assert.equal(await client.cache.isUnusable(cells[2].outPoint), true);
    assert.equal(await client.cache.isUnusable({ txHash: tx.hash(), index: 0 }), true);
});

test("connection mode is explicit in the URL and endpoint changes reject credentials", () => {
    assert.equal(connectionMode("/"), "rpc");
    assert.equal(connectionMode("/p2p/"), "light-client");
    assert.equal(connectionMode("/p2p/index.html"), "light-client");
    assert.equal(connectionMode("/p2p-other"), "rpc");
    assert.equal(validateRpcUrl("https://testnet.ckb.dev/"), "https://testnet.ckb.dev/");
    for (const url of [
        "file:///tmp/node",
        "javascript:alert(1)",
        "https://user:secret@example.com",
    ])
        assert.throws(() => validateRpcUrl(url));
});
test("RPC input liveness bypasses pending cache and transaction status checks reject mismatched hints", async () => {
    const client = new RpcCkb("https://example.invalid/");
    let args: unknown[] = [];
    client.getCellLiveNoCache = async (...values) => {
        args = values;
        return undefined;
    };
    const point = { txHash: "0x" + "11".repeat(32), index: 0 };
    assert.equal(await client.getCellLiveOnChain(point), undefined);
    assert.deepEqual(args, [point, true, false]);
    assert.equal(chainTransport(client), "rpc");
    const tx = ccc.Transaction.from({});
    await assert.rejects(client.fetchTransactionStatus(point.txHash, tx), /hash mismatch/);
});

test("RPC preserves a rejection without transaction bytes and never treats a hint as confirmation", async () => {
    const client = new RpcCkb("https://example.invalid/");
    const tx = ccc.Transaction.from({});
    client.send = async (payload) => {
        assert.equal(payload.method, "get_transaction");
        assert.deepEqual(payload.params, [tx.hash()]);
        return {
            transaction: null,
            tx_status: { status: "rejected", reason: "Conflicting input" },
        };
    };
    const rejected = await client.fetchTransactionStatus(tx.hash(), tx);
    assert.equal(rejected?.status, "rejected");
    assert.equal(rejected?.reason, "Conflicting input");
    client.send = async () => ({ transaction: null, tx_status: { status: "committed" } });
    await assert.rejects(client.fetchTransactionStatus(tx.hash(), tx), /missing|incomplete/i);
    client.send = async () => ({ transaction: null, tx_status: { status: "unknown" } });
    assert.equal(await client.fetchTransactionStatus(tx.hash(), tx), undefined);
    client.send = async () => ({
        transaction: null,
        tx_status: { status: "rejected", reason: {} },
    });
    await assert.rejects(
        client.fetchTransactionStatus(tx.hash(), tx),
        /invalid transaction status/i,
    );
});
