import { useEffect, useMemo, useRef, useState } from "react";
import {
    Alert,
    Box,
    Button,
    Card,
    CardActionArea,
    Chip,
    Container,
    FormControlLabel,
    LinearProgress,
    MenuItem,
    Pagination,
    Paper,
    Rating,
    Stack,
    TextField,
    Typography,
} from "@mui/material";
import { Radio } from "@mui/material";
import { DownloadRounded, ContentCopyRounded, OpenInNewRounded } from "@mui/icons-material";
import { closeSession, type DecoderSession } from "../decoder/engine";
import { listeningDecoder } from "./decoder";
import type { CoverResult } from "../decoder/types";
import type { RenderedWav } from "seedsong-js";
import { useObjectUrl } from "../hooks/useObjectUrl";
import BusyButton from "../common/BusyButton";
import { download, nextPaint } from "../common/download";
import { errorMessage } from "../common/errors";
import {
    newSession,
    validateCollection,
    readSession,
    storageKey,
    responseMarkdown,
    type Collection,
    type Session,
    type Review,
    type Choice,
} from "./model";

const topic = "https://talk.nervos.org/t/10997";
const base = import.meta.env.BASE_URL;
function ChoiceInput({
    label,
    value,
    onChange,
}: {
    label: string;
    value: Choice;
    onChange: (v: Choice) => void;
}) {
    return (
        <TextField
            select
            label={label}
            value={value}
            onChange={(e) => onChange(e.target.value as Choice)}
            slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true } }}
        >
            <MenuItem value="">Not answered</MenuItem>
            <MenuItem value="yes">Yes</MenuItem>
            <MenuItem value="no">No</MenuItem>
            <MenuItem value="unsure">Unsure</MenuItem>
        </TextField>
    );
}
export default function ListeningView({ decoder }: { decoder: DecoderSession | null }) {
    const [collection, setCollection] = useState<Collection | null>(null);
    const [error, setError] = useState("");
    const [retry, setRetry] = useState(0);
    useEffect(() => {
        const abort = new AbortController();
        void fetch(base + "listening/m4-100/manifest.json", { signal: abort.signal })
            .then(async (r) => {
                if (!r.ok)
                    throw new Error(
                        "Could not load the listening collection (HTTP " + r.status + ").",
                    );
                const data = (await r.json()) as Collection;
                validateCollection(data);
                abort.signal.throwIfAborted();
                setCollection(data);
                setError("");
            })
            .catch((e) => {
                if (!abort.signal.aborted) setError(errorMessage(e));
            });
        return () => abort.abort();
    }, [retry]);
    return (
        <Container maxWidth="lg" sx={{ py: 4 }}>
            <Stack spacing={3}>
                <Box>
                    <Typography variant="h4" component="h1">
                        Listening room
                    </Typography>
                    <Typography color="text.secondary" sx={{ mt: 1 }}>
                        100 randomly generated Seedsong tracks. Listen to a few, rate them, and
                        share your feedback.
                    </Typography>
                </Box>
                {error ? (
                    <Alert
                        severity="error"
                        action={<Button onClick={() => setRetry((n) => n + 1)}>Retry</Button>}
                    >
                        {error}
                    </Alert>
                ) : !collection ? (
                    <LinearProgress aria-label="Loading listening collection" />
                ) : (
                    <SessionView collection={collection} decoder={decoder} />
                )}
            </Stack>
        </Container>
    );
}
function SessionView({
    collection,
    decoder,
}: {
    collection: Collection;
    decoder: DecoderSession | null;
}) {
    const [initial] = useState(() => {
        try {
            return {
                session: readSession(collection, localStorage.getItem(storageKey(collection))),
                error: "",
            };
        } catch (e) {
            return {
                session: newSession(collection),
                error:
                    "Saved ratings could not be read. This session is temporary. Export it before closing. " +
                    errorMessage(e),
            };
        }
    });
    const [session, setSession] = useState(initial.session);
    const [storageError, setStorageError] = useState(initial.error);
    useEffect(() => {
        // Never replace a corrupted or inaccessible session with a blank one.
        if (initial.error) return;
        let active = true;
        void Promise.resolve().then(() => {
            if (!active) return;
            try {
                localStorage.setItem(storageKey(collection), JSON.stringify(session));
                setStorageError("");
            } catch (e) {
                setStorageError(
                    "Ratings remain in this tab. Export before closing. " + errorMessage(e),
                );
            }
        });
        return () => {
            active = false;
        };
    }, [initial, collection, session]);
    return (
        <Ratings
            collection={collection}
            decoder={decoder}
            state={session}
            update={setSession}
            storageError={storageError}
        />
    );
}
function Ratings({
    collection,
    decoder,
    state,
    update,
    storageError,
}: {
    collection: Collection;
    decoder: DecoderSession | null;
    state: Session;
    update: (session: Session) => void;
    storageError: string;
}) {
    const [page, setPage] = useState(1);
    const [selected, setSelected] = useState(state.order[0]);
    const [action, setAction] = useState("");
    const [notice, setNotice] = useState("");
    const [covers, setCovers] = useState<Record<string, CoverResult>>({});
    const [coverError, setCoverError] = useState("");
    const [coverBusy, setCoverBusy] = useState(false);
    const [retry, setRetry] = useState(0);
    const [compatibility, setCompatibility] = useState<{
        source: DecoderSession | null;
        decoder: DecoderSession | null;
        error: string;
    } | null>(null);
    const [verifyRetry, setVerifyRetry] = useState(0);
    const [progress, setProgress] = useState("Checking the listening collection…");
    const verifying = compatibility?.source !== decoder;
    const usable = verifying ? null : compatibility.decoder;
    useEffect(() => {
        const abort = new AbortController();
        let verified: DecoderSession | undefined;
        void listeningDecoder(collection, decoder, abort.signal, setProgress)
            .then((value) => {
                if (abort.signal.aborted) return closeSession(value);
                verified = value;
                setCompatibility({ source: decoder, decoder: value, error: "" });
            })
            .catch((e) => {
                if (!abort.signal.aborted)
                    setCompatibility({ source: decoder, decoder: null, error: errorMessage(e) });
            });
        return () => {
            abort.abort();
            if (verified) closeSession(verified);
        };
    }, [decoder, collection, verifyRetry]);

    const track = collection.tracks.find((t) => t.id === selected)!;
    const review = state.reviews[selected] ?? {};
    const rated = Object.values(state.reviews).filter((r) => r.rating !== undefined).length;
    const visible = useMemo(
        () =>
            state.order
                .slice((page - 1) * 12, page * 12)
                .map((id) => collection.tracks.find((t) => t.id === id)!),
        [state.order, collection, page],
    );
    useEffect(() => {
        if (!usable) return;
        const worker = usable.engine.fork();
        let active = true;
        void Promise.resolve()
            .then(async () => {
                if (!active) return;
                setCoverBusy(true);
                setCoverError("");
                const targets = [...new Map([track, ...visible].map((t) => [t.id, t])).values()];
                for (const t of targets) {
                    const cover = await worker.cover(t.dna);
                    if (!active) return;
                    setCovers((c) => ({ ...c, [t.id]: cover }));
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
    }, [usable, track, visible, retry]);
    function rate(patch: Partial<Review>) {
        update({ ...state, reviews: { ...state.reviews, [selected]: { ...review, ...patch } } });
    }
    function select(id: string) {
        setSelected(id);
    }
    async function exportResponse(copy: boolean) {
        setAction(copy ? "copy" : "download");
        setNotice("");
        try {
            await nextPaint();
            const markdown = responseMarkdown(
                collection,
                state,
                usable?.info.package.reference.wasmHash ?? "Not rendered",
            );
            if (copy) {
                await navigator.clipboard.writeText(markdown);
                setNotice("Markdown copied. Paste it into your forum reply.");
            } else {
                download(
                    markdown,
                    "text/markdown;charset=utf-8",
                    "seedsong-listening-" + state.listener + ".md",
                );
                setNotice("Markdown exported. Paste its contents into your forum reply.");
            }
        } catch (e) {
            setNotice(errorMessage(e));
        } finally {
            setAction("");
        }
    }
    return (
        <>
            {storageError && <Alert severity="warning">{storageError}</Alert>}
            {verifying && (
                <Stack spacing={1}>
                    <LinearProgress />
                    <Typography role="status" variant="body2">
                        {progress}
                    </Typography>
                </Stack>
            )}
            {!verifying && compatibility?.error && (
                <Alert
                    severity="error"
                    action={
                        <Button
                            onClick={() => {
                                setCompatibility(null);
                                setProgress("Checking the listening collection…");
                                setVerifyRetry((n) => n + 1);
                            }}
                        >
                            Retry
                        </Button>
                    }
                >
                    {compatibility.error}
                </Alert>
            )}
            {usable && coverBusy && <LinearProgress aria-label="Generating covers" />}
            {usable && coverError && (
                <Alert
                    severity="error"
                    action={
                        <BusyButton busy={coverBusy} onClick={() => setRetry((n) => n + 1)}>
                            Retry covers
                        </BusyButton>
                    }
                >
                    {coverError}
                </Alert>
            )}
            <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 } }}>
                <Stack spacing={2}>
                    <Stack
                        direction="row"
                        spacing={1}
                        sx={{ alignItems: "center", flexWrap: "wrap" }}
                    >
                        <Typography variant="h6" component="h2">
                            Track {track.id}
                        </Typography>
                        <Chip size="small" label={rated + " / 100 rated"} />
                        <Typography variant="body2" color="text.secondary">
                            {Math.round(track.durationSeconds)} seconds · Music v
                            {collection.musicVersion}
                        </Typography>
                    </Stack>
                    <Stack direction={{ xs: "column", sm: "row" }} spacing={3}>
                        <Box sx={{ width: { xs: 144, sm: 200 }, flexShrink: 0 }}>
                            <Cover
                                cover={usable ? covers[track.id] : undefined}
                                label={"Cover of track " + track.id}
                            />
                        </Box>
                        <Stack spacing={2} sx={{ flex: 1, minWidth: 0 }}>
                            <TrackPlayer
                                key={track.id + usable?.id}
                                track={track}
                                decoder={usable}
                                onEnded={() => rate({ finished: true })}
                            />
                            <Box>
                                <Typography variant="subtitle2" id="track-rating">
                                    How enjoyable was this track?
                                </Typography>
                                <Rating
                                    aria-labelledby="track-rating"
                                    value={review.rating ?? null}
                                    onChange={(_, value) => rate({ rating: value ?? undefined })}
                                    getLabelText={(n) => n + " out of 5"}
                                    size="large"
                                />
                                <Typography
                                    variant="caption"
                                    color="text.secondary"
                                    sx={{ display: "block" }}
                                >
                                    1 — hard to listen to · 5 — would listen again
                                </Typography>
                            </Box>
                            <Stack direction="row" sx={{ alignItems: "center", flexWrap: "wrap" }}>
                                <Typography variant="body2" sx={{ mr: 2 }}>
                                    Did you listen to the end?
                                </Typography>
                                <FormControlLabel
                                    label="Yes"
                                    control={
                                        <Radio
                                            checked={review.finished === true}
                                            onChange={() => rate({ finished: true })}
                                            name={"finished-" + selected}
                                        />
                                    }
                                />
                                <FormControlLabel
                                    label="No"
                                    control={
                                        <Radio
                                            checked={review.finished === false}
                                            onChange={() => rate({ finished: false })}
                                            name={"finished-" + selected}
                                        />
                                    }
                                />
                            </Stack>
                            <TextField
                                multiline
                                minRows={2}
                                label="Track comment (optional)"
                                value={review.comment ?? ""}
                                onChange={(e) => rate({ comment: e.target.value })}
                            />
                        </Stack>
                    </Stack>
                    <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: "wrap" }}>
                        <Button
                            variant={state.favorite === selected ? "contained" : "outlined"}
                            onClick={() =>
                                update({
                                    ...state,
                                    favorite: state.favorite === selected ? "" : selected,
                                    leastFavorite:
                                        state.leastFavorite === selected ? "" : state.leastFavorite,
                                })
                            }
                        >
                            My favorite
                        </Button>
                        <Button
                            variant={state.leastFavorite === selected ? "contained" : "outlined"}
                            onClick={() =>
                                update({
                                    ...state,
                                    leastFavorite: state.leastFavorite === selected ? "" : selected,
                                    favorite: state.favorite === selected ? "" : state.favorite,
                                })
                            }
                        >
                            My least favorite
                        </Button>
                        <Button
                            variant="outlined"
                            onClick={() => {
                                const index = (state.order.indexOf(selected) + 1) % 100;
                                select(state.order[index]);
                                setPage(Math.floor(index / 12) + 1);
                            }}
                        >
                            Next track
                        </Button>
                    </Stack>
                    <Box component="details">
                        <Typography component="summary" variant="body2" sx={{ cursor: "pointer" }}>
                            Track DNA and generation details
                        </Typography>
                        <Typography
                            component="p"
                            variant="body2"
                            sx={{ fontFamily: "var(--mono, monospace)", overflowWrap: "anywhere" }}
                        >
                            {track.dna}
                        </Typography>
                        <Typography variant="body2" sx={{ overflowWrap: "anywhere" }}>
                            WASM SHA-256 · {collection.wasmSha256}
                        </Typography>
                        <Typography variant="body2" sx={{ overflowWrap: "anywhere" }}>
                            SNG1 SHA-256 · {track.sng1Sha256}
                        </Typography>
                    </Box>
                </Stack>
            </Paper>
            <Box>
                <Stack
                    direction="row"
                    sx={{ justifyContent: "space-between", alignItems: "center", mb: 2 }}
                >
                    <Typography variant="h6" component="h2">
                        Choose a track
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                        Your listening order is shuffled and saved.
                    </Typography>
                </Stack>
                <Box
                    sx={{
                        display: "grid",
                        gridTemplateColumns: {
                            xs: "repeat(2,minmax(0,1fr))",
                            sm: "repeat(4,minmax(0,1fr))",
                            md: "repeat(6,minmax(0,1fr))",
                        },
                        gap: 2,
                    }}
                >
                    {visible.map((t) => (
                        <Card
                            key={t.id}
                            variant="outlined"
                            sx={{ borderColor: t.id === selected ? "primary.main" : "divider" }}
                        >
                            <CardActionArea
                                onClick={() => select(t.id)}
                                aria-label={"Select track " + t.id}
                                aria-pressed={t.id === selected}
                            >
                                <Cover
                                    cover={usable ? covers[t.id] : undefined}
                                    label={"Track " + t.id + " cover"}
                                />
                                <Box sx={{ p: 1.5 }}>
                                    <Typography variant="subtitle2">Track {t.id}</Typography>
                                    <Typography variant="caption" color="text.secondary">
                                        {state.reviews[t.id]?.rating
                                            ? state.reviews[t.id].rating + " / 5"
                                            : "Not rated"}
                                    </Typography>
                                </Box>
                            </CardActionArea>
                        </Card>
                    ))}
                </Box>
                <Pagination
                    sx={{ mt: 2 }}
                    count={Math.ceil(state.order.length / 12)}
                    page={page}
                    onChange={(_, n) => setPage(n)}
                    aria-label="Listening collection pages"
                />
            </Box>
            <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 } }}>
                <Stack spacing={2}>
                    <Typography variant="h6" component="h2">
                        Share your feedback
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                        Rate as many tracks as you like. Your responses stay in this browser until
                        you export or copy them. No account or wallet is needed.
                    </Typography>
                    <ChoiceInput
                        label="Would you mint a Seedsong record?"
                        value={state.wouldMint}
                        onChange={(v) => update({ ...state, wouldMint: v })}
                    />
                    <ChoiceInput
                        label="After trying Remix, are you more interested in collecting?"
                        value={state.remixInterest}
                        onChange={(v) => update({ ...state, remixInterest: v })}
                    />
                    <ChoiceInput
                        label="After trying Ensemble, are you more interested in collecting?"
                        value={state.ensembleInterest}
                        onChange={(v) => update({ ...state, ensembleInterest: v })}
                    />
                    <TextField
                        label="Overall comments and reasons for your favorites"
                        multiline
                        minRows={3}
                        value={state.feedback}
                        onChange={(e) => update({ ...state, feedback: e.target.value })}
                    />
                    <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: "wrap" }}>
                        <BusyButton
                            variant="contained"
                            startIcon={<DownloadRounded />}
                            busy={action === "download"}
                            disabled={!!action}
                            onClick={() => void exportResponse(false)}
                        >
                            Export Markdown
                        </BusyButton>
                        <BusyButton
                            startIcon={<ContentCopyRounded />}
                            busy={action === "copy"}
                            disabled={!!action}
                            onClick={() => void exportResponse(true)}
                        >
                            Copy forum reply
                        </BusyButton>
                        <Button
                            href={topic}
                            target="_blank"
                            rel="noreferrer"
                            endIcon={<OpenInNewRounded />}
                        >
                            Open proposal thread
                        </Button>
                    </Stack>
                    {notice && (
                        <Typography role="status" variant="body2">
                            {notice}
                        </Typography>
                    )}
                </Stack>
            </Paper>
        </>
    );
}

function Cover({ cover, label }: { cover?: CoverResult; label: string }) {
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
                borderRadius: 2,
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
                    sx={{ width: "100%", height: "100%", display: "block" }}
                />
            ) : (
                <Typography variant="caption" color="text.secondary">
                    Cover
                </Typography>
            )}
        </Box>
    );
}
function TrackPlayer({
    track,
    decoder,
    onEnded,
}: {
    track: import("./model").Track;
    decoder: DecoderSession | null;
    onEnded: () => void;
}) {
    const [wav, setWav] = useState<RenderedWav | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const worker = useRef<ReturnType<DecoderSession["engine"]["fork"]> | null>(null);
    const blob = useMemo(() => (wav ? new Blob([wav.data], { type: "audio/wav" }) : null), [wav]);
    const url = useObjectUrl(blob);
    useEffect(
        () => () => {
            worker.current?.dispose();
            worker.current = null;
        },
        [],
    );
    function cancel() {
        worker.current?.dispose();
        worker.current = null;
        setBusy(false);
    }
    async function generate() {
        if (!decoder) return;
        const engine = decoder.engine.fork();
        worker.current = engine;
        setBusy(true);
        setError("");
        try {
            const audio = await engine.renderWav(track.options);
            if (worker.current === engine) setWav(audio);
        } catch (e) {
            if (worker.current === engine) setError(errorMessage(e));
        } finally {
            engine.dispose();
            if (worker.current === engine) {
                worker.current = null;
                setBusy(false);
            }
        }
    }
    return (
        <Stack spacing={1}>
            {url ? (
                <audio
                    controls
                    src={url}
                    aria-label={"Listen to track " + track.id}
                    onEnded={onEnded}
                    style={{ width: "100%" }}
                />
            ) : (
                <Stack direction="row" spacing={1}>
                    <BusyButton
                        variant="contained"
                        busy={busy}
                        busyLabel="Generating music…"
                        disabled={!decoder}
                        onClick={() => void generate()}
                    >
                        Generate music
                    </BusyButton>
                    {busy && <Button onClick={cancel}>Cancel</Button>}
                </Stack>
            )}
            {error && <Alert severity="error">{error}</Alert>}
        </Stack>
    );
}
