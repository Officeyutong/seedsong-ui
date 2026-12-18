import test from "node:test";
import assert from "node:assert/strict";
import { ccc } from "@ckb-ccc/core";
import { connectionMode, validateRpcUrl } from "../src/app/chain/connection";
import { RpcCkb, chainTransport } from "../src/app/chain/client";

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
