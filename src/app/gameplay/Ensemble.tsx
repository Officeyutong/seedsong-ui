import { useEffect, useRef, useState } from "react";
import { Button, MenuItem, Stack, TextField, Typography } from "@mui/material";
import type { RenderedWav, RenderOptions, Participants } from "seedsong-js";
import type { GalleryRecord } from "../gallery/api";
import { archive as release, clusterId } from "../../../tools/seedsong-deploy/cluster-receipt.json";
import { CLUSTER_ID } from "../mint/api";
import { logInfo, logError } from "../diagnostics/logs";
import type { DecoderSession, DecoderEngine } from "../decoder/engine";
import MusicPlayer from "../views/create/MusicPlayer";
import BusyButton from "../common/BusyButton";
import { parseDna } from "../common/dna";
import { download } from "../common/download";
import { errorMessage } from "../common/errors";

const roles = ["melody", "bass", "pad", "drums"] as const;
const role = (r: GalleryRecord) => roles[parseDna(r.dna)[16] % 4];
export default function Ensemble({
    records,
    decoder,
    loadingDecoder,
}: {
    records: GalleryRecord[];
    decoder: DecoderSession | null;
    loadingDecoder: boolean;
}) {
    const [id, setId] = useState(records[0].id);
    const [selection, setSelection] = useState<Record<string, string>>({});
    const [audio, setAudio] = useState<{ wav: RenderedWav; decoderId: string } | null>(null);
    const wav = audio && audio.decoderId === decoder?.id ? audio.wav : null;
    const [step, setStep] = useState("");
    const busy = Boolean(step);
    const [error, setError] = useState("");
    const engine = useRef<DecoderEngine | null>(null);
    const conductor = records.find((r) => r.id === id)!;
    const participants: Participants = {};
    for (const part of roles) {
        const match = records.find((r) => r.id === selection[part] && role(r) === part);
        if (match && part !== role(conductor)) participants[part] = match.dna;
    }
    const options: RenderOptions = {
        dna: conductor.dna,
        musicVersion: 2,
        sampleRate: 44100,
        timbre: "spec",
        reverb: 0.18,
        loop: false,
        participants,
    };
    useEffect(
        () => () => {
            engine.current?.dispose();
            engine.current = null;
            setStep("");
        },
        [decoder],
    );
    function cancel() {
        engine.current?.dispose();
        engine.current = null;
        setStep("");
    }
    async function render() {
        if (!decoder) return;
        const worker = decoder.engine.fork();
        engine.current = worker;
        const report = (message: string) => {
            setStep(message);
            logInfo("Ensemble", message);
        };
        setAudio(null);
        setError("");
        try {
            const reference = decoder.info.package.reference;
            if (
                clusterId !== CLUSTER_ID ||
                reference.wasmHash !== release.wasmSha256 ||
                (reference.source === "chain" && reference.archiveHash !== release.dataHash)
            )
                throw new Error(
                    "This decoder differs from the deployed Seedsong release. Load the collection decoder in Settings.",
                );
            report("Starting the local music Worker…");
            await worker.initialize();
            if (engine.current !== worker) return;
            report("Synthesizing ensemble audio…");
            const result = await worker.renderWav(options);
            if (engine.current === worker) {
                setAudio({ wav: result, decoderId: decoder.id });
                logInfo("Ensemble", "WAV ready for playback.");
            }
        } catch (e) {
            if (engine.current === worker) {
                setError(errorMessage(e));
                logError("Ensemble", errorMessage(e));
            }
        } finally {
            worker.dispose();
            if (engine.current === worker) {
                engine.current = null;
                setStep("");
            }
        }
    }
    return (
        <Stack spacing={2}>
            <TextField
                select
                disabled={busy}
                label="Conductor"
                value={id}
                onChange={(e) => {
                    setId(e.target.value);
                    setAudio(null);
                }}
            >
                {records.map((r) => (
                    <MenuItem value={r.id} key={r.id}>
                        {r.sporeId} · {role(r)}
                    </MenuItem>
                ))}
            </TextField>
            {roles.map((part) => (
                <TextField
                    key={part}
                    select
                    label={part}
                    disabled={busy || part === role(conductor)}
                    value={part === role(conductor) ? "conductor" : selection[part] || "conductor"}
                    onChange={(e) => {
                        setSelection({ ...selection, [part]: e.target.value });
                        setAudio(null);
                    }}
                >
                    <MenuItem value="conductor">
                        {part === role(conductor) ? "Played by the conductor" : "Use conductor DNA"}
                    </MenuItem>
                    {records
                        .filter((r) => role(r) === part && r.id !== id)
                        .map((r) => (
                            <MenuItem key={r.id} value={r.id}>
                                {r.sporeId}
                            </MenuItem>
                        ))}
                </TextField>
            ))}
            <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: "wrap" }}>
                <BusyButton
                    variant="contained"
                    busy={busy || loadingDecoder}
                    disabled={!decoder}
                    busyLabel={loadingDecoder ? "Loading decoder…" : step}
                    onClick={() => void render()}
                >
                    Generate ensemble
                </BusyButton>
                {busy && <Button onClick={cancel}>Cancel render</Button>}
            </Stack>
            {error && <Typography role="alert">{error}</Typography>}
            <MusicPlayer wav={wav} stale={false} loop={false} />
            <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: "wrap" }}>
                <Button
                    variant="outlined"
                    disabled={!wav}
                    onClick={() => wav && download(wav.data, "audio/wav", "ensemble.wav")}
                >
                    Download WAV
                </Button>
                <Button
                    variant="outlined"
                    onClick={() =>
                        download(
                            JSON.stringify(options, null, 2),
                            "application/json",
                            "ensemble.json",
                        )
                    }
                >
                    Export render options
                </Button>
            </Stack>
        </Stack>
    );
}
