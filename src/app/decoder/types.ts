import { archive } from "../../../tools/seedsong-deploy/cluster-receipt.json";
import type { Dob0Pattern, Dob1Pattern, Traits } from "../common/types";
export interface DecoderSettings {
    source: "bundled" | "chain";
    txHash: string;
    index: number;
}
export const DEFAULT_SETTINGS: DecoderSettings = {
    source: "bundled",
    txHash: archive.outPoint.tx_hash,
    index: Number(archive.outPoint.index),
};
export interface DecoderDocuments {
    pattern: string;
    music: string;
    legacy: string;
}
export interface DecoderReference {
    source: "bundled" | "chain";
    transport?: "light-client" | "rpc";
    txHash?: string;
    index?: number;
    genesisHash?: string;
    archiveHash?: string;
    wasmHash?: string;
}
/** Retained in memory to restart a cancelled Worker without refetching the Cell. */
export interface DecoderPackage {
    source: "bundled" | "chain";
    documents: DecoderDocuments;
    reference: DecoderReference;
    wasm?: Uint8Array<ArrayBuffer>;
    loader?: string;
}
export interface DecoderHashes {
    dataHash: string;
    wasmSha256: string;
}
export interface DecoderArchive {
    source: "chain";
    archive: Uint8Array<ArrayBuffer>;
    reference: DecoderReference;
    expected?: DecoderHashes;
}
export interface DecoderInfo {
    package: DecoderPackage;
    patterns: { dob0Pattern: Dob0Pattern; dob1Pattern: Dob1Pattern };
}
export interface CoverResult {
    dna: string;
    traits: Traits;
    svg: string;
}
export function normalizeSettings(value: DecoderSettings): DecoderSettings {
    if (value.source !== "chain" && value.source !== "bundled")
        throw new Error("Choose a decoder source.");
    if (value.source === "bundled")
        return { source: "bundled", txHash: value.txHash, index: value.index };
    const match = /^(0x[0-9a-f]{64})(?::(0x[0-9a-f]+|\d+))?$/i.exec(value.txHash.trim());
    if (!match)
        throw new Error("Enter a 0x-prefixed transaction hash, optionally followed by :index.");
    const index = match[2] === undefined ? value.index : Number(match[2]);
    if (!Number.isSafeInteger(index) || index < 0 || index > 0xffffffff)
        throw new Error("Output index must be an integer from 0 to 4294967295.");
    return { source: "chain", txHash: match[1].toLowerCase(), index };
}
export function readSettings(): DecoderSettings {
    try {
        const saved = JSON.parse(localStorage.getItem("seedsong.decoder") ?? "null");
        return saved
            ? normalizeSettings({ ...DEFAULT_SETTINGS, ...saved })
            : { ...DEFAULT_SETTINGS };
    } catch {
        return { ...DEFAULT_SETTINGS };
    }
}
