import test from "node:test";
import { verifyListeningTracks } from "../src/app/listening/compatibility";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import { loadSeedsong } from "../vendor/seedsong-base/wasm/seedsong-js/dist/loader.js";
import { archive } from "../tools/seedsong-deploy/cluster-receipt.json";
import build from "../vendor/seedsong-base/wasm/seedsong-js/dist/decoder.json";
import {
    newSession,
    validateCollection,
    readSession,
    storageKey,
    responseMarkdown,
    type Collection,
} from "../src/app/listening/model";
const collection = JSON.parse(
    await readFile(new URL("../public/listening/m4-100/manifest.json", import.meta.url), "utf8"),
) as Collection;

test("fixed collection has 100 unique DNA and reproducible music events", async () => {
    const wasm = await readFile(
        new URL("../vendor/seedsong-base/wasm/seedsong-js/dist/decoder.wasm", import.meta.url),
    );
    // CI can rebuild the same algorithm with a different compiler. Verify each
    // artifact against its own manifest and compare the actual track outputs.
    assert.equal(createHash("sha256").update(wasm).digest("hex"), build.sha256);
    assert.equal(collection.wasmSha256, archive.wasmSha256);
    const music = await loadSeedsong(wasm);
    const document = await readFile(
        new URL("../vendor/seedsong-base/pattern.md", import.meta.url),
        "utf8",
    );
    const [dob0, dob1] = [...document.matchAll(/```json[^\S\r\n]*\r?\n([\s\S]*?)\r?\n```/g)]
        .map((m) => JSON.parse(m[1]))
        .filter(Array.isArray);
    assert.equal(collection.tracks.length, 100);
    assert.equal(new Set(collection.tracks.map((t) => t.dna)).size, 100);
    assert.deepEqual(await readdir(new URL("../public/listening/m4-100/", import.meta.url)), [
        "manifest.json",
    ]);
    const patterns = { dob0Pattern: dob0, dob1Pattern: dob1 };
    await verifyListeningTracks(music, patterns, collection.tracks);
    await assert.rejects(
        verifyListeningTracks(music, patterns, [
            { ...collection.tracks[0], sng1Sha256: "00".repeat(32) },
        ]),
        /different music or artwork/,
    );
    await assert.rejects(
        verifyListeningTracks(music, patterns, [
            { ...collection.tracks[0], coverSha256: "00".repeat(32) },
        ]),
        /different music or artwork/,
    );
    for (const t of collection.tracks) {
        assert.match(t.dna, /^[0-9a-f]{64}$/);
        assert.equal(t.options.dna, t.dna);
        assert.equal(t.options.musicVersion, 2);
        assert.ok(t.durationSeconds > 0);
        const events = music.generateMusic({ dna: t.dna, musicVersion: 2 });
        assert.equal(createHash("sha256").update(events.sng1).digest("hex"), t.sng1Sha256);
        const traits = music.decodeDob0({ dna: t.dna, pattern: dob0 });
        const svg = music
            .decodeDob1({ traits, pattern: dob1 })
            .find((item) => item.name === "IMAGE")!.traits[0].SVG as string;
        assert.equal(
            createHash("sha256").update(svg).digest("hex"),
            (t as typeof t & { coverSha256: string }).coverSha256,
        );
    }
});

test("the listening manifest cannot mix tracks, ratings or render targets", () => {
    validateCollection(collection);
    const [first, second, ...rest] = collection.tracks;
    for (const change of [
        { id: second.id },
        { dna: second.dna },
        { options: second.options },
        { sng1Sha256: "" },
        { durationSeconds: -1 },
    ]) {
        assert.throws(() =>
            validateCollection({
                ...collection,
                tracks: [{ ...first, ...change }, second, ...rest],
            }),
        );
    }
});

test("local session preserves shuffled ordering, per-track scores and partial responses", () => {
    const session = newSession(collection);
    assert.equal(new Set(session.order).size, 100);
    const id = session.order[0];
    session.reviews[id] = { rating: 5, finished: false, comment: "Needs a longer ending." };
    session.wouldMint = "yes";
    assert.deepEqual(readSession(collection, JSON.stringify(session)), session);
    assert.notEqual(storageKey(collection), storageKey({ ...collection, wasmSha256: "other" }));
    assert.throws(() => readSession(collection, "{"), SyntaxError);
    for (const reviews of [[], { [id]: "bad" }, { [id]: [] }]) {
        assert.throws(() => readSession(collection, JSON.stringify({ ...session, reviews })));
    }
    assert.throws(() =>
        readSession(collection, JSON.stringify({ ...session, order: Array(100).fill(id) })),
    );
    assert.throws(() =>
        readSession(collection, JSON.stringify({ ...session, reviews: { [id]: { rating: 0 } } })),
    );
    assert.throws(() =>
        readSession(
            collection,
            JSON.stringify({ ...session, reviews: { [id]: { finished: "yes" } } }),
        ),
    );
});
test("Markdown statistics exclude unrated tracks and escape forum markup", () => {
    const session = newSession(collection);
    session.reviews["001"] = {
        rating: 2,
        finished: false,
        comment: "bad | table\n<script>alert(1)</script> **bold**",
    };
    session.reviews["002"] = { rating: 5, finished: true };
    session.reviews["003"] = { comment: "Unrated" };
    session.feedback = "<img src=x onerror=alert(1)>\n## hidden";
    session.wouldMint = "no";
    const text = responseMarkdown(collection, session);
    assert.match(text, /Rated — 2 \/ 100/);
    assert.match(text, /3\.50 \/ 5/);
    assert.match(text, /ratings at most 2 — 1 \/ 2/);
    assert.match(text, /Would mint — No/);
    assert.ok(!text.includes("| 003 |"));
    assert.ok(!text.includes("<script>"));
    assert.ok(!text.includes("<img"));
    assert.ok(text.includes("\\|"));
    assert.ok(text.includes("&lt;script&gt;"));
});
