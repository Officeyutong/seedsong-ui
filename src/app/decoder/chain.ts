import { logInfo } from "../diagnostics/logs";
import { ccc } from "@ckb-ccc/core";
import { getChainClient, chainTransport } from "../chain/client";
import { abortable } from "../chain/runtime";
import { TESTNET_GENESIS } from "../chain/config";
import type { DecoderArchive, DecoderHashes, DecoderSettings } from "./types";
export interface PinnedDecoder {
    client: ccc.Client;
    expected: DecoderHashes;
}
export async function fetchDecoderArchive(
    settings: DecoderSettings,
    progress: (message: string) => void,
    signal?: AbortSignal,
    release?: PinnedDecoder,
): Promise<DecoderArchive> {
    const client = release?.client ?? getChainClient();
    logInfo("Decoder", `Fetching chain ZIP at ${settings.txHash}:${settings.index}…`);
    progress("Loading the decoder transaction…");
    if ((await client.getHeaderByNumber(0))?.hash !== TESTNET_GENESIS)
        throw new Error("The decoder must be loaded through a CKB testnet connection.");
    signal?.throwIfAborted();
    const request = client.getTransactionNoCache(settings.txHash);
    const response = signal ? await abortable(request, signal) : await request;
    if (!response || response.status !== "committed")
        throw new Error(
            "Decoder transaction is not yet verified as committed. Wait for synchronization and retry.",
        );
    if (response.transaction.hash() !== settings.txHash)
        throw new Error("Decoder transaction hash mismatch.");
    const data = response.transaction.outputsData[settings.index];
    if (data === undefined) throw new Error("The decoder transaction has no output at this index.");
    progress(
        chainTransport(client) === "rpc"
            ? "Checking decoder Cell availability…"
            : "Synchronizing the decoder script to check Cell liveness…",
    );
    const live = await client.getCellLive(
        { txHash: settings.txHash, index: settings.index },
        false,
    );
    signal?.throwIfAborted();
    if (!live) throw new Error("The synchronized decoder Cell is spent or unavailable.");
    logInfo("Decoder", `Decoder Cell verified live; ZIP size ${ccc.bytesFrom(data).length} bytes.`);
    return {
        source: "chain",
        expected: release?.expected,
        archive: Uint8Array.from(ccc.bytesFrom(data)),
        reference: {
            source: "chain",
            transport: chainTransport(client),
            txHash: settings.txHash,
            index: settings.index,
            genesisHash: TESTNET_GENESIS,
        },
    };
}
