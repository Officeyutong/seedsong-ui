import { archive } from "../../../tools/seedsong-deploy/cluster-receipt.json";
import { getChainClient } from "../chain/client";
import { errorMessage } from "../common/errors";
import { DecoderEngine, session, type DecoderSession } from "../decoder/engine";
import { DEFAULT_SETTINGS } from "../decoder/types";
import { logWarn } from "../diagnostics/logs";
import type { Collection } from "./model";

/** Keep compatible builds offline. Only fetch the pinned ZIP if local output differs. */
export async function listeningDecoder(
    collection: Collection,
    active: DecoderSession | null,
    signal: AbortSignal,
    progress: (message: string) => void,
): Promise<DecoderSession> {
    const reference = active?.info.package.reference;
    const candidates: Array<() => DecoderEngine> = [];
    if (active) candidates.push(() => active.engine.fork());
    if (reference?.source !== "bundled") candidates.push(() => new DecoderEngine(DEFAULT_SETTINGS));
    if (
        collection.wasmSha256 === archive.wasmSha256 &&
        reference?.archiveHash !== archive.dataHash
    ) {
        candidates.push(
            () =>
                new DecoderEngine({ ...DEFAULT_SETTINGS, source: "chain" }, progress, {
                    client: getChainClient(),
                    expected: archive,
                }),
        );
    }
    if (!globalThis.crypto?.subtle)
        throw new Error(
            "Open Seedsong over HTTPS or localhost to verify the listening collection.",
        );
    for (const [index, create] of candidates.entries()) {
        signal.throwIfAborted();
        const engine = create();
        const stop = () => engine.dispose();
        signal.addEventListener("abort", stop, { once: true });
        try {
            const info = await engine.initialize();
            signal.throwIfAborted();
            progress("Checking the decoder against all 100 published tracks…");
            await engine.verifyListening(collection.tracks);
            signal.throwIfAborted();
            return session(engine, info);
        } catch (error) {
            stop();
            signal.throwIfAborted();
            if (index === candidates.length - 1) throw error;
            logWarn("Listening", errorMessage(error));
            progress("Trying another decoder for this collection…");
        } finally {
            signal.removeEventListener("abort", stop);
        }
    }
    throw new Error("The listening collection could not be verified.");
}
