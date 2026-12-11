import { ccc } from "@ckb-ccc/core";
import { needsScanReset, scanCursor } from "./scan";
import type { ScriptSubscription } from "./mintScripts";

/** Preserve scan coverage when adding a batch, rewind only for missing history. */
export function subscriptionUpdates(
    existing: (ScriptSubscription & { blockNumber: bigint })[],
    requested: ScriptSubscription[],
    origins: Record<string, string>,
    start: bigint,
) {
    const updates: (ScriptSubscription & { blockNumber: bigint })[] = [];
    const nextOrigins = { ...origins };
    const unique = new Map(
        requested.map((entry) => [entry.scriptType + ":" + entry.script.hash(), entry]),
    );
    for (const [key, entry] of unique) {
        const previous = existing.find(
            (item) =>
                item.scriptType === entry.scriptType &&
                ccc.Script.from(item.script).eq(entry.script),
        );
        if (!previous || needsScanReset(previous.blockNumber, origins[key], start))
            updates.push({ ...entry, blockNumber: scanCursor(start) });
        nextOrigins[key] = start.toString();
    }
    return { updates, origins: nextOrigins };
}
