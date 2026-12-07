import { randomBytes, createHash } from "node:crypto";
import { readFile, writeFile, mkdir, access } from "node:fs/promises";
import { loadSeedsong } from "../vendor/seedsong-base/wasm/seedsong-js/dist/loader.js";

const root = new URL("../", import.meta.url);
const output = new URL("public/listening/m4-100/", root);
await mkdir(output, { recursive: true });
const manifest = new URL("manifest.json", output);
try {
    await access(manifest);
    throw new Error("The fixed listening collection already exists. Preserve its DNA and ratings.");
} catch (e) {
    if (e.code !== "ENOENT") throw e;
}
const wasm = await readFile(
    new URL("vendor/seedsong-base/wasm/seedsong-js/dist/decoder.wasm", root),
);
const music = await loadSeedsong(wasm);
const hash = (data) => createHash("sha256").update(data).digest("hex");
const pattern = (await readFile(new URL("vendor/seedsong-base/pattern.md", root), "utf8")).matchAll(
    /```json[^\S\r\n]*\r?\n([\s\S]*?)\r?\n```/g,
);
const [dob0, dob1] = [...pattern].map((m) => JSON.parse(m[1])).filter(Array.isArray);
const tracks = [];
for (let i = 1; i <= 100; i++) {
    const id = String(i).padStart(3, "0"),
        dna = randomBytes(32).toString("hex");
    const traits = music.decodeDob0({ dna, pattern: dob0 });
    const svg = music.decodeDob1({ traits, pattern: dob1 }).find((t) => t.name === "IMAGE")
        .traits[0].SVG;
    const options = {
        dna,
        musicVersion: 2,
        sampleRate: 44100,
        timbre: "spec",
        reverb: 0.18,
        loop: false,
    };
    const wav = music.renderWav(options);
    const events = music.generateMusic({ dna, musicVersion: 2 });
    tracks.push({
        id,
        dna,
        durationSeconds: wav.durationSeconds,
        traits,
        options,
        eventCount: events.events.length,
        sng1Sha256: hash(events.sng1),
        wavSha256: hash(wav.data),
        coverSha256: hash(svg),
    });
    if (i % 10 === 0) console.log("Generated", i, "/100");
}
const data = {
    schema: "seedsong-listening/1",
    id: "m4-100",
    createdAt: new Date().toISOString(),
    musicVersion: 2,
    wasmSha256: hash(wasm),
    randomSource: "node:crypto randomBytes(32), generated once without filtering",
    tracks,
};
await writeFile(manifest, JSON.stringify(data, null, 2) + "\n");
console.log("Saved fixed listening collection.");
