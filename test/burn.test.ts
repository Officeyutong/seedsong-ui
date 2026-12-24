import assert from "node:assert/strict";
import test from "node:test";
import { ccc } from "@ckb-ccc/core";
import { getChainClient } from "../src/app/chain/client";
import { TESTNET_GENESIS } from "../src/app/mint/api";
import { signBurn, receipts, type BurnPlan } from "../src/app/gameplay/transactions";

test("Melt and Remix recheck the account before signing and before submitting saved bytes", async (t) => {
    const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
    t.after(() => {
        if (previous) Object.defineProperty(globalThis, "localStorage", previous);
        else Reflect.deleteProperty(globalThis, "localStorage");
    });
    let data = "[]";
    Object.defineProperty(globalThis, "localStorage", {
        configurable: true,
        value: {
            getItem: () => data,
            setItem: (_: string, value: string) => {
                data = value;
            },
        },
    });
    const client = getChainClient();
    const id = "0x" + "11".repeat(32);
    const tx = ccc.Transaction.from({ inputs: [{ previousOutput: { txHash: id, index: 0 } }] });
    let account = "owner";
    let signatures = 0;
    const signer = {
        client,
        getRecommendedAddress: async () => account,
        signTransaction: async () => {
            signatures++;
            account = "other";
            return tx;
        },
    } as unknown as ccc.Signer;
    const plan: BurnPlan = {
        signer,
        tx,
        hash: tx.hash(),
        recipient: "owner",
        parents: [id],
        child: undefined,
        fee: 1n,
        released: 2n,
        returned: 1n,
    };
    t.mock.method(client, "getHeaderByNumber", async () => ({ hash: TESTNET_GENESIS }));
    t.mock.method(client.cache, "isUnusable", async () => false);
    let switchDuringLookup = true;
    t.mock.method(client, "getCellLiveOnChain", async () => {
        if (switchDuringLookup) account = "other";
        return {};
    });
    const send = t.mock.method(client, "sendTransaction", async () => tx.hash());
    await assert.rejects(
        signBurn(signer, plan, () => true),
        /Wallet or preview changed/,
    );
    switchDuringLookup = false;
    account = "owner";
    data = "[{}]";
    await assert.rejects(
        signBurn(signer, plan, () => true),
        /Invalid saved gameplay/,
    );
    assert.equal(data, "[{}]");
    assert.equal(signatures, 0);
    data = "[]";
    await assert.rejects(
        signBurn(signer, plan, () => true),
        /Signed receipt saved/,
    );
    assert.equal(signatures, 1);
    assert.equal(receipts()[0].hash, tx.hash());
    assert.equal(send.mock.callCount(), 0);
});
