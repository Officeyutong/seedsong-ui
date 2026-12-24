export interface Track {
    id: string;
    dna: string;
    durationSeconds: number;
    sng1Sha256: string;
    coverSha256: string;
    options: import("seedsong-js").RenderOptions;
    traits: { name: string; traits: Record<string, unknown>[] }[];
}
export interface Collection {
    schema: string;
    id: string;
    musicVersion: number;
    wasmSha256: string;
    tracks: Track[];
}
export function validateCollection(data: Collection) {
    const digest = (v: unknown) => typeof v === "string" && /^[a-f0-9]{64}$/.test(v);
    if (
        data?.schema !== "seedsong-listening/1" ||
        data.id !== "m4-100" ||
        data.musicVersion !== 2 ||
        !digest(data.wasmSha256) ||
        !Array.isArray(data.tracks) ||
        data.tracks.length !== 100 ||
        data.tracks.some(
            (t) =>
                !t ||
                typeof t.id !== "string" ||
                !/^\d{3}$/.test(t.id) ||
                !digest(t.dna) ||
                !digest(t.sng1Sha256) ||
                !digest(t.coverSha256) ||
                t.options?.dna !== t.dna ||
                t.options.musicVersion !== data.musicVersion ||
                !Array.isArray(t.traits) ||
                !Number.isFinite(t.durationSeconds) ||
                t.durationSeconds <= 0,
        ) ||
        new Set(data.tracks.map((t) => t.id)).size !== data.tracks.length ||
        new Set(data.tracks.map((t) => t.dna)).size !== data.tracks.length
    )
        throw new Error(
            "The listening collection is incomplete or inconsistent. Retry loading the page.",
        );
}
export interface Review {
    rating?: number;
    finished?: boolean;
    comment?: string;
}
export type Choice = "" | "yes" | "no" | "unsure";
export interface Session {
    schema: "seedsong-listening-response/1";
    collectionId: string;
    listener: string;
    createdAt: string;
    order: string[];
    reviews: Record<string, Review>;
    wouldMint: Choice;
    remixInterest: Choice;
    ensembleInterest: Choice;
    favorite: string;
    leastFavorite: string;
    feedback: string;
}
export function newSession(collection: Collection): Session {
    const order = collection.tracks.map((t) => t.id);
    // Rejection sampling avoids modulo bias in the Fisher–Yates shuffle.
    for (let i = order.length - 1; i > 0; i--) {
        const limit = Math.floor(0x100000000 / (i + 1)) * (i + 1);
        let sample: number;
        do {
            sample = crypto.getRandomValues(new Uint32Array(1))[0];
        } while (sample >= limit);
        const j = sample % (i + 1);
        [order[i], order[j]] = [order[j], order[i]];
    }
    return {
        schema: "seedsong-listening-response/1",
        collectionId: collection.id,
        listener:
            crypto.randomUUID?.() ??
            Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
                b.toString(16).padStart(2, "0"),
            ).join(""),
        createdAt: new Date().toISOString(),
        order,
        reviews: {},
        wouldMint: "",
        remixInterest: "",
        ensembleInterest: "",
        favorite: "",
        leastFavorite: "",
        feedback: "",
    };
}
export function storageKey(collection: Collection) {
    return "seedsong.listening." + collection.id + "." + collection.wasmSha256;
}
export function readSession(collection: Collection, text: string | null): Session {
    if (text === null) return newSession(collection);
    const s = JSON.parse(text) as Session;
    const ids = new Set(collection.tracks.map((t) => t.id));
    const choice = (value: unknown) =>
        typeof value === "string" && ["", "yes", "no", "unsure"].includes(value);
    if (
        !s ||
        s.schema !== "seedsong-listening-response/1" ||
        s.collectionId !== collection.id ||
        typeof s.listener !== "string" ||
        typeof s.createdAt !== "string" ||
        !Array.isArray(s.order) ||
        s.order.length !== ids.size ||
        new Set(s.order).size !== ids.size ||
        s.order.some((id) => !ids.has(id)) ||
        !s.reviews ||
        typeof s.reviews !== "object" ||
        Array.isArray(s.reviews) ||
        !choice(s.wouldMint) ||
        !choice(s.remixInterest) ||
        !choice(s.ensembleInterest) ||
        typeof s.favorite !== "string" ||
        (s.favorite && !ids.has(s.favorite)) ||
        typeof s.leastFavorite !== "string" ||
        (s.leastFavorite && !ids.has(s.leastFavorite)) ||
        typeof s.feedback !== "string" ||
        Object.entries(s.reviews).some(
            ([id, r]) =>
                !ids.has(id) ||
                !r ||
                typeof r !== "object" ||
                Array.isArray(r) ||
                (r.rating !== undefined &&
                    (!Number.isInteger(r.rating) || r.rating < 1 || r.rating > 5)) ||
                (r.finished !== undefined && typeof r.finished !== "boolean") ||
                (r.comment !== undefined && typeof r.comment !== "string"),
        )
    )
        throw new Error(
            "Saved ratings could not be read. Existing browser data has been preserved.",
        );
    return s;
}
export function markdownText(value: string): string {
    return value
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/([\\`*_{}[\]()#+.!|~-])/g, "\\$1")
        .replace(/\r?\n/g, "<br>");
}
export function responseMarkdown(
    collection: Collection,
    s: Session,
    rendererHash = collection.wasmSha256,
): string {
    const rated = collection.tracks.filter((t) => s.reviews[t.id]?.rating !== undefined);
    const scores = rated.map((t) => s.reviews[t.id].rating!);
    const answer = (v: Choice) => (v ? v[0].toUpperCase() + v.slice(1) : "Not answered");
    const trackName = (id: string) => (id ? "Track " + id : "Not answered");
    const table = rated
        .map((t) => {
            const r = s.reviews[t.id];
            return `| ${t.id} | ${t.dna} | ${r.rating}/5 | ${r.finished === undefined ? "Not answered" : r.finished ? "Yes" : "No"} | ${markdownText(r.comment ?? "")} |`;
        })
        .join("\n");
    return `## Seedsong listening feedback

- Collection — ${collection.id}
- Music version — ${collection.musicVersion}
- Reference WASM SHA-256 — ${collection.wasmSha256}
- Rendering WASM SHA-256 — ${rendererHash}
- Anonymous listener — ${s.listener}
- Session started — ${s.createdAt}
- Exported — ${new Date().toISOString()}
- Rated — ${rated.length} / ${collection.tracks.length} tracks
- My average rating — ${scores.length ? (scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(2) + " / 5" : "Not available"}
- My ratings at most 2 — ${scores.filter((n) => n <= 2).length} / ${scores.length}
- Would mint — ${answer(s.wouldMint)}
- Remix makes me more interested in collecting — ${answer(s.remixInterest)}
- Ensemble makes me more interested in collecting — ${answer(s.ensembleInterest)}
- Favorite — ${trackName(s.favorite)}
- Least favorite — ${trackName(s.leastFavorite)}

### Track ratings

| Track | DNA | Rating | Listened to the end | Comment |
| --- | --- | --- | --- | --- |
${table || "| — | — | No ratings yet | — | — |"}

### Comments and reasons for my favorites

${markdownText(s.feedback) || "No additional comments."}

This is one listener’s response. Unrated tracks are omitted. Results were exported locally from Seedsong.
`;
}
