import assert from "node:assert/strict";
import test from "node:test";
import { archive, description } from "../tools/seedsong-deploy/cluster-receipt.json";
import { RpcCkb } from "../src/app/chain/client";
import { friendlyError } from "../src/app/common/errors";
import { DecoderEngine, closeSession, type DecoderSession } from "../src/app/decoder/engine";
import { ensureCollectionDecoder, collectionDecoderSettings } from "../src/app/decoder/collection";

const release = description.seedsong.music.decoder;
const deployedBuild = {
    source: "bundled" as const,
    wasmHash: "b7b9998898585a9bd703239f089f43225ca7a6a19452b7c00692fcc6c5a3a3e8",
};
const verified = {
    source: "chain" as const,
    archiveHash: archive.dataHash,
    wasmHash: archive.wasmSha256,
};
const settings = {
    source: "chain",
    txHash: archive.outPoint.tx_hash,
    index: Number(archive.outPoint.index),
};

test("Prepare selects the published ZIP for a different build, an absent decoder or a different archive", () => {
    assert.deepEqual(collectionDecoderSettings(release, deployedBuild), settings);
    assert.deepEqual(collectionDecoderSettings(release, undefined), settings);
    assert.deepEqual(
        collectionDecoderSettings(release, { ...verified, archiveHash: "wrong" }),
        settings,
    );
    assert.equal(
        collectionDecoderSettings(release, { source: "bundled", wasmHash: archive.wasmSha256 }),
        null,
    );
    assert.equal(collectionDecoderSettings(release, verified), null);
});

test("a node cannot redirect automatic loading, even when the current hash matches", () => {
    for (const value of [
        undefined,
        { ...release, abi: 2 },
        { ...release, out_point: { ...release.out_point, index: "0x1" } },
        { ...release, out_point: { ...release.out_point, tx_hash: "0x" + "00".repeat(32) } },
        { ...release, data_hash: "" },
        { ...release, wasm_sha256: deployedBuild.wasmHash },
    ]) {
        assert.throws(
            () => collectionDecoderSettings(value, deployedBuild),
            /Unrecognized collection/,
        );
    }
});

test("Prepare retries after failure, retains only the verified session and reuses it", async (t) => {
    const client = new RpcCkb();
    const sessions: DecoderSession[] = [];
    const ready = (value: DecoderSession) => sessions.push(value);
    const init = t.mock.method(
        DecoderEngine.prototype,
        "initialize",
        async function (this: DecoderEngine) {
            assert.deepEqual(this.settings, settings);
            return {
                package: { reference: verified, documents: { pattern: "", music: "", legacy: "" } },
            };
        },
    );
    init.mock.mockImplementationOnce(async () => {
        throw new Error("Network timeout");
    });
    const prepare = () =>
        ensureCollectionDecoder(client, release, deployedBuild, () => {}, undefined, ready);
    await assert.rejects(prepare(), (error) => {
        assert.match(
            friendlyError(error, "Mint operation could not be completed").action,
            /Prepare again/,
        );
        assert.doesNotMatch(
            friendlyError(error, "Could not load the collection decoder").action,
            /Prepare/,
        );
        return true;
    });
    assert.equal(sessions.length, 0);
    await prepare();
    assert.equal(sessions.length, 1);
    t.after(() => closeSession(sessions[0]));
    await ensureCollectionDecoder(
        client,
        release,
        sessions[0].info.package.reference,
        () => {},
        undefined,
        ready,
    );
    assert.equal(init.mock.callCount(), 2);
    assert.equal(sessions.length, 1);
});

test("cancelling during decoder initialization never publishes the session", async (t) => {
    const abort = new AbortController();
    t.mock.method(DecoderEngine.prototype, "initialize", async () => {
        abort.abort();
    });
    const dispose = t.mock.method(DecoderEngine.prototype, "dispose");
    await assert.rejects(
        ensureCollectionDecoder(
            new RpcCkb(),
            release,
            deployedBuild,
            () => {},
            abort.signal,
            () => assert.fail(),
        ),
        { name: "AbortError" },
    );
    assert.equal(dispose.mock.callCount(), 1);
});
