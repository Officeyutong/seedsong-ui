import { useEffect, useMemo, useRef, useState } from "react";
import {
    Box,
    Button,
    Card,
    CardActionArea,
    Chip,
    LinearProgress,
    Pagination,
    Paper,
    Stack,
    Tab,
    Tabs,
    Typography,
} from "@mui/material";
import type { RenderedWav, RenderOptions, Participants } from "seedsong-js";
import type { GalleryRecord } from "../gallery/api";
import { archive as release, clusterId } from "../../../tools/seedsong-deploy/cluster-receipt.json";
import { CLUSTER_ID } from "../mint/api";
import { logInfo, logError } from "../diagnostics/logs";
import type { DecoderSession, DecoderEngine } from "../decoder/engine";
import { useObjectUrl } from "../hooks/useObjectUrl";
import type { CoverResult } from "../decoder/types";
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
    const [part, setPart] = useState<string>("conductor");
    const [page, setPage] = useState(1);
    const [artwork, setArtwork] = useState<{
        decoderId: string;
        covers: Record<string, CoverResult>;
    } | null>(null);
    const [coverBusy, setCoverBusy] = useState(false);
    const [coverError, setCoverError] = useState("");
    const [coverRetry, setCoverRetry] = useState(0);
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
    const candidates = useMemo(
        () => records.filter((r) => part === "conductor" || role(r) === part),
        [records, part],
    );
    const visible = useMemo(() => candidates.slice((page - 1) * 12, page * 12), [candidates, page]);
    const covers = artwork && artwork.decoderId === decoder?.id ? artwork.covers : {};
    useEffect(() => {
        if (!decoder) return;
        const worker = decoder.engine.fork();
        let active = true;
        void Promise.resolve()
            .then(async () => {
                if (!active) return;
                setCoverBusy(true);
                setCoverError("");
                for (const record of visible) {
                    const cover = await worker.cover(record.dna);
                    if (!active) return;
                    setArtwork((current) => ({
                        decoderId: decoder.id,
                        covers: {
                            ...(current?.decoderId === decoder.id ? current.covers : {}),
                            [record.id]: cover,
                        },
                    }));
                }
            })
            .catch((e) => {
                if (active) setCoverError(errorMessage(e));
            })
            .finally(() => {
                worker.dispose();
                if (active) setCoverBusy(false);
            });
        return () => {
            active = false;
            worker.dispose();
        };
    }, [decoder, visible, coverRetry]);
    function choose(record: GalleryRecord) {
        if (part === "conductor") setId(record.id);
        else setSelection((current) => ({ ...current, [part]: record.id }));
        setAudio(null);
    }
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
            <Paper variant="outlined" sx={{ p: 2 }}>
                <Typography variant="h6" component="h2">
                    Your ensemble
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, mb: 2 }}>
                    Choose a conductor, then select a record for each part. Unfilled parts use the
                    conductor’s DNA.
                </Typography>
                <Box
                    sx={{
                        display: "grid",
                        gridTemplateColumns: {
                            xs: "1fr",
                            sm: "repeat(2,minmax(0,1fr))",
                            lg: "repeat(4,minmax(0,1fr))",
                        },
                        gap: 1.5,
                    }}
                >
                    {roles.map((name) => {
                        const player =
                            name === role(conductor)
                                ? conductor
                                : (records.find((r) => r.id === selection[name]) ?? conductor);
                        return (
                            <Box
                                key={name}
                                sx={{ p: 1.5, border: 1, borderColor: "divider", borderRadius: 2 }}
                            >
                                <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                                    <Box sx={{ width: 48, flexShrink: 0 }}>
                                        <RecordCover
                                            cover={covers[player.id]}
                                            label={`Record ${player.sporeId}`}
                                        />
                                    </Box>
                                    <Box sx={{ minWidth: 0 }}>
                                        <Typography
                                            variant="subtitle2"
                                            sx={{ textTransform: "capitalize" }}
                                        >
                                            {name}
                                        </Typography>
                                        <Typography variant="caption" color="text.secondary">
                                            {player.id === id ? "Conductor" : "Selected record"}
                                        </Typography>
                                    </Box>
                                </Stack>
                                <Typography
                                    component="code"
                                    variant="caption"
                                    title={player.sporeId}
                                    sx={{
                                        display: "block",
                                        mt: 1,
                                        fontFamily: "var(--mono,monospace)",
                                    }}
                                >
                                    {player.sporeId.slice(0, 12)}…{player.sporeId.slice(-6)}
                                </Typography>
                                {name !== role(conductor) && player.id !== id && (
                                    <Button
                                        size="small"
                                        disabled={busy}
                                        onClick={() => {
                                            setSelection((current) => ({ ...current, [name]: "" }));
                                            setAudio(null);
                                        }}
                                    >
                                        Remove
                                    </Button>
                                )}
                            </Box>
                        );
                    })}
                </Box>
            </Paper>
            <Box>
                <Tabs
                    value={part}
                    variant="scrollable"
                    scrollButtons="auto"
                    aria-label="Choose an ensemble part"
                    onChange={(_, value: string) => {
                        setPart(value);
                        setPage(1);
                    }}
                >
                    <Tab label="Choose conductor" value="conductor" disabled={busy} />
                    {roles.map((name) => (
                        <Tab
                            key={name}
                            value={name}
                            label={name}
                            disabled={busy || name === role(conductor)}
                        />
                    ))}
                </Tabs>
                <Stack
                    direction="row"
                    spacing={1}
                    sx={{ py: 2, alignItems: "center", flexWrap: "wrap" }}
                >
                    <Typography variant="body2" color="text.secondary">
                        {part === "conductor"
                            ? "The conductor sets the key, tempo and chords."
                            : `Choose a ${part} record to join the conductor.`}
                    </Typography>
                    {part !== "conductor" && (
                        <Button
                            size="small"
                            variant="outlined"
                            disabled={busy}
                            onClick={() => {
                                setSelection((current) => ({ ...current, [part]: "" }));
                                setAudio(null);
                            }}
                        >
                            Use conductor DNA
                        </Button>
                    )}
                </Stack>
                {coverBusy && <LinearProgress aria-label="Loading record covers" sx={{ mb: 2 }} />}
                {coverError && (
                    <Stack direction="row" spacing={1} sx={{ mb: 2, alignItems: "center" }}>
                        <Typography role="alert" variant="body2">
                            {coverError}
                        </Typography>
                        <BusyButton busy={coverBusy} onClick={() => setCoverRetry((n) => n + 1)}>
                            Retry artwork
                        </BusyButton>
                    </Stack>
                )}
                <Box
                    sx={{
                        display: "grid",
                        gridTemplateColumns: {
                            xs: "repeat(2,minmax(0,1fr))",
                            sm: "repeat(3,minmax(0,1fr))",
                            md: "repeat(4,minmax(0,1fr))",
                            lg: "repeat(6,minmax(0,1fr))",
                        },
                        gap: 2,
                    }}
                >
                    {visible.map((record) => {
                        const chosen =
                            part === "conductor" ? record.id === id : record.id === selection[part];
                        return (
                            <Card
                                key={record.id}
                                variant="outlined"
                                sx={{
                                    borderColor: chosen ? "primary.main" : "divider",
                                    boxShadow: chosen
                                        ? (theme) => `0 0 0 1px ${theme.palette.primary.main}`
                                        : undefined,
                                }}
                            >
                                <CardActionArea
                                    disabled={busy}
                                    aria-pressed={chosen}
                                    aria-label={`Select ${part} record ${record.sporeId}`}
                                    onClick={() => choose(record)}
                                >
                                    <RecordCover
                                        cover={covers[record.id]}
                                        label={`Cover of ${record.sporeId}`}
                                    />
                                    <Box sx={{ p: 1.5 }}>
                                        <Typography variant="subtitle2">
                                            Record {record.sporeId.slice(2, 10)}
                                        </Typography>
                                        <Typography variant="caption" color="text.secondary">
                                            {role(record)}
                                            {covers[record.id]
                                                ? ` · ${covers[record.id].traits.Tempo} BPM`
                                                : ""}
                                        </Typography>
                                        <Box sx={{ mt: 1 }}>
                                            <Chip
                                                size="small"
                                                color={chosen ? "primary" : "default"}
                                                variant={chosen ? "filled" : "outlined"}
                                                label={
                                                    chosen
                                                        ? "Selected"
                                                        : part === "conductor"
                                                          ? "Set conductor"
                                                          : "Select"
                                                }
                                            />
                                        </Box>
                                    </Box>
                                </CardActionArea>
                            </Card>
                        );
                    })}
                </Box>
                {!candidates.length && (
                    <Typography sx={{ py: 2 }} color="text.secondary">
                        No records for this part. The conductor will play it.
                    </Typography>
                )}
                {candidates.length > 12 && (
                    <Pagination
                        sx={{ mt: 2 }}
                        count={Math.ceil(candidates.length / 12)}
                        page={page}
                        disabled={busy}
                        onChange={(_, value) => setPage(value)}
                        aria-label="Ensemble record pages"
                    />
                )}
            </Box>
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

function RecordCover({ cover, label }: { cover?: CoverResult; label: string }) {
    const blob = useMemo(
        () => (cover ? new Blob([cover.svg], { type: "image/svg+xml" }) : null),
        [cover],
    );
    const url = useObjectUrl(blob);
    return (
        <Box
            sx={{
                aspectRatio: "1",
                bgcolor: "action.hover",
                borderRadius: 1,
                overflow: "hidden",
                display: "grid",
                placeItems: "center",
            }}
        >
            {url ? (
                <Box
                    component="img"
                    src={url}
                    alt={label}
                    sx={{ display: "block", width: "100%", height: "100%" }}
                />
            ) : (
                <Typography variant="caption" color="text.secondary">
                    Cover
                </Typography>
            )}
        </Box>
    );
}
