import { ccc } from "@ckb-ccc/core";
import { getChainClient } from "../chain/client";
import { decodeGalleryRecord } from "../gallery/api";
import { requireTestnet } from "../mint/api";
import { remix } from "./remix";

export type LineageResult =
    | { status: "valid"; creation: string; parents: { sporeId: string; outPoint: string }[] }
    | { status: "invalid"; message: string };

export async function verifyLineageDetails(
    point: ccc.OutPoint,
    progress: (message: string) => void,
    client: Pick<
        ReturnType<typeof getChainClient>,
        "getHeaderByNumber" | "getTransactionNoCache"
    > = getChainClient(),
): Promise<LineageResult> {
    await requireTestnet(client);
    const cache = new Map<ccc.Hex, ccc.Transaction>();
    async function transaction(hash: ccc.Hex) {
        const cached = cache.get(hash);
        if (cached) return cached;
        progress("Fetching committed transaction " + hash + "…");
        const result = await client.getTransactionNoCache(hash);
        if (result?.status !== "committed" || result.transaction.hash() !== hash)
            throw new Error("Committed proof unavailable for " + hash);
        cache.set(hash, result.transaction);
        return result.transaction;
    }
    class InvalidRecord extends Error {}
    function record(tx: ccc.Transaction, i: number) {
        const out = tx.outputs[i];
        if (!out) return null;
        const cell = ccc.Cell.from({
            outPoint: { txHash: tx.hash(), index: i },
            cellOutput: out,
            outputData: tx.outputsData[i],
        });
        try {
            return decodeGalleryRecord(cell, ccc.Address.from({ prefix: "ckt", script: out.lock }));
        } catch {
            throw new InvalidRecord("Malformed record at " + cell.outPoint.txHash + ":" + i);
        }
    }
    try {
        let tx = await transaction(point.txHash);
        let index = Number(point.index);
        for (;;) {
            const child = record(tx, index);
            if (!child)
                return {
                    status: "invalid",
                    message: "The selected output is not a Seedsong record.",
                };
            const parents = [];
            for (const input of tx.inputs) {
                const previous = input.previousOutput;
                const source = await transaction(previous.txHash);
                const parent = record(source, Number(previous.index));
                if (parent) parents.push(parent);
            }
            const transfer = parents.find((p) => p.sporeId === child.sporeId);
            if (transfer) {
                tx = await transaction(transfer.outPoint.txHash);
                index = Number(transfer.outPoint.index);
                continue;
            }
            const children = tx.outputs.map((_, i) => record(tx, i)).filter(Boolean);
            if (
                parents.length !== 2 ||
                parents[0].sporeId === parents[1].sporeId ||
                children.length !== 1 ||
                ccc.hashTypeId(tx.inputs[0], index) !== child.sporeId
            )
                return {
                    status: "invalid",
                    message:
                        "Creation must burn two distinct Seedsong records and mint one new record.",
                };
            if (remix(parents, tx.inputs[0].previousOutput) !== child.dna)
                return {
                    status: "invalid",
                    message: "Child DNA differs from the remix/1 derivation.",
                };
            return {
                status: "valid",
                creation: tx.hash(),
                parents: parents.map((p) => ({
                    sporeId: p.sporeId,
                    outPoint: `${p.outPoint.txHash}:${p.outPoint.index}`,
                })),
            };
        }
    } catch (error) {
        if (error instanceof InvalidRecord) return { status: "invalid", message: error.message };
        throw error;
    }
}

// Preserve the text API used by existing CLI consumers and regression fixtures.
export async function verifyLineage(
    ...args: Parameters<typeof verifyLineageDetails>
): Promise<string> {
    const result = await verifyLineageDetails(...args);
    return result.status === "valid"
        ? "Valid remix/1 · Creation " +
              result.creation +
              " · Parents " +
              result.parents.map((p) => p.sporeId).join(", ")
        : "Invalid · " + result.message;
}
