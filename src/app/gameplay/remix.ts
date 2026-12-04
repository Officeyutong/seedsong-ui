import { ccc } from "@ckb-ccc/core";
import { parseDna, formatDna } from "../common/dna";

export type Parent = { sporeId: string; dna: string };

export function remix(parents: readonly Parent[], first: ccc.OutPoint): string {
    if (parents.length !== 2 || parents[0].sporeId === parents[1].sporeId)
        throw new Error("Select two distinct parents.");
    const [a, b] = [...parents]
        .sort((x, y) => (x.sporeId < y.sporeId ? -1 : 1))
        .map((p) => parseDna(p.dna));
    const seed = ccc.bytesFrom(ccc.hashCkb(a, b, first.toBytes()));
    const choices = ccc.bytesFrom(ccc.hashCkb(seed, new TextEncoder().encode("inherit")));
    const mutations = ccc.bytesFrom(ccc.hashCkb(seed, new TextEncoder().encode("mutate")));
    const child = seed.slice();
    for (let i = 0; i < 20; i++) {
        if (i >= 6 && i < 10) continue;
        child[i] = choices[i] >> 4 === 0 ? mutations[i] : (choices[i] & 1 ? b : a)[i];
    }
    return formatDna(child);
}
