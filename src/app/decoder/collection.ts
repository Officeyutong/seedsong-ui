import type { ccc } from "@ckb-ccc/core";
import { archive } from "../../../tools/seedsong-deploy/cluster-receipt.json";
import { DecoderEngine, session, type DecoderSession } from "./engine";
import type { DecoderReference } from "./types";
import { errorMessage, isAbortError } from "../common/errors";

type Release = {
    type: string;
    format: string;
    schema: string;
    abi: number;
    out_point: { tx_hash: string; index: string };
    data_hash: string;
    wasm_sha256: string;
};

// The node supplies metadata, but only the known deployment may authorize
// automatic execution of a downloaded JS loader.
export function collectionDecoderSettings(
    release: Release | undefined,
    current: DecoderReference | undefined,
) {
    if (
        release?.type !== "archive" ||
        release.format !== "zip" ||
        release.schema !== "seedsong-archive/1" ||
        release.abi !== 1 ||
        release.out_point?.tx_hash !== archive.outPoint.tx_hash ||
        release.out_point.index !== archive.outPoint.index ||
        release.data_hash !== archive.dataHash ||
        release.wasm_sha256 !== archive.wasmSha256
    ) {
        throw new Error("Unrecognized collection decoder release. Check the testnet deployment.");
    }
    if (
        current?.wasmHash === release.wasm_sha256 &&
        (current.source === "bundled" || current.archiveHash === release.data_hash)
    )
        return null;
    return {
        source: "chain" as const,
        txHash: release.out_point.tx_hash,
        index: Number(release.out_point.index),
    };
}

export async function ensureCollectionDecoder(
    client: ccc.Client,
    release: Release | undefined,
    current: DecoderReference | undefined,
    progress: (message: string) => void,
    signal?: AbortSignal,
    onReady?: (decoder: DecoderSession) => void,
) {
    signal?.throwIfAborted();
    const settings = collectionDecoderSettings(release, current);
    if (!settings) return;
    progress("Loading the collection’s music decoder…");
    const engine = new DecoderEngine(settings, progress, { client, expected: archive });
    const stop = () => engine.dispose();
    signal?.addEventListener("abort", stop, { once: true });
    let retained = false;
    try {
        const info = await engine.initialize();
        signal?.throwIfAborted();
        if (collectionDecoderSettings(release, info.package.reference))
            throw new Error("The loaded decoder does not match the collection.");
        if (onReady) {
            onReady(session(engine, info));
            retained = true;
        }
    } catch (error) {
        signal?.throwIfAborted();
        if (isAbortError(error)) throw error;
        throw new Error("Collection decoder loading failed. " + errorMessage(error));
    } finally {
        signal?.removeEventListener("abort", stop);
        if (!retained && !signal?.aborted) stop();
    }
}
