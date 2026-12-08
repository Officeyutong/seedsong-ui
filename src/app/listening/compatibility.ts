import type { Seedsong, Dob0Pattern, Dob1Pattern } from "seedsong-js";
import type { Track } from "./model";

/** Match the published deterministic outputs across different WASM builds. */
export async function verifyListeningTracks(
    music: Seedsong,
    patterns: { dob0Pattern: Dob0Pattern; dob1Pattern: Dob1Pattern },
    tracks: Pick<Track, "id" | "dna" | "sng1Sha256" | "coverSha256">[],
) {
    async function hash(bytes: Uint8Array<ArrayBuffer>) {
        const digest = await crypto.subtle.digest("SHA-256", bytes);
        return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
    }
    for (const track of tracks) {
        const events = music.generateMusic({ dna: track.dna, musicVersion: 2 });
        const traits = music.decodeDob0({ dna: track.dna, pattern: patterns.dob0Pattern });
        const svg = music
            .decodeDob1({ traits, pattern: patterns.dob1Pattern })
            .find((t) => t.name === "IMAGE")?.traits[0]?.SVG;
        if (
            (await hash(events.sng1)) !== track.sng1Sha256 ||
            typeof svg !== "string" ||
            (await hash(new TextEncoder().encode(svg))) !== track.coverSha256
        )
            throw new Error(
                "The loaded decoder produces different music or artwork for track " +
                    track.id +
                    ". Select the published collection decoder in Settings.",
            );
    }
}
