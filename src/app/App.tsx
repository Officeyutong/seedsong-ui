import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
    Alert,
    Button,
    Box,
    Container,
    CssBaseline,
    CircularProgress,
    Tab,
    Tabs,
    ThemeProvider,
    Typography,
} from "@mui/material";
import { AutoAwesomeOutlined, CollectionsOutlined } from "@mui/icons-material";
import { makeTheme } from "./theme";
import { setPatterns } from "./common/patterns";
import DecoderPanel from "./decoder/DecoderPanel";
import { DecoderEngine, closeSession, session } from "./decoder/engine";
import type { DecoderSession } from "./decoder/engine";
import { DEFAULT_SETTINGS, normalizeSettings, readSettings } from "./decoder/types";
import type { DecoderSettings } from "./decoder/types";
import BusyButton from "./common/BusyButton";
import Header from "./views/Header";
import CreateView from "./views/create/CreateView";
import HelpView from "./views/help/HelpView";
import { REFERENCE_DNA } from "./common/dna";
import { connectionMode } from "./chain/connection";
import ConnectionPanel from "./chain/ConnectionPanel";
import LightClientPanel from "./chain/LightClientPanel";
import ErrorNotice from "./common/ErrorNotice";
import { errorMessage, isAbortError } from "./common/errors";
import LogPanel from "./diagnostics/LogPanel";
import { logInfo, logError } from "./diagnostics/logs";
import LineageView from "./gameplay/LineageView";
const ListeningView = lazy(() => import("./listening/ListeningView"));
const WalletViews = lazy(() => import("./wallet/WalletViews"));

export default function App() {
    const [dark, setDark] = useState(
        () => window.matchMedia("(prefers-color-scheme: dark)").matches,
    );
    const [tab, setTab] = useState(0);
    const [walletOpened, setWalletOpened] = useState(false);
    const [mintDna, setMintDna] = useState(REFERENCE_DNA);
    const [mintBusy, setMintBusy] = useState(false);
    const [initial] = useState(readSettings);
    const [decoder, setDecoder] = useState<DecoderSession | null>(null);
    const [loading, setLoading] = useState(true);
    const [progress, setProgress] = useState("Loading decoder…");
    const [loadError, setLoadError] = useState("");
    const [requestedSource, setRequestedSource] = useState(initial);
    const active = useRef<DecoderSession | null>(null);
    const pending = useRef<DecoderEngine | null>(null);
    const sequence = useRef(0);
    const theme = useMemo(() => makeTheme(dark ? "dark" : "light"), [dark]);
    const load = useCallback(async (input: DecoderSettings, startup = false) => {
        setRequestedSource(input);
        const id = ++sequence.current;
        pending.current?.dispose();
        setLoading(true);
        setLoadError("");
        setProgress("Loading decoder…");
        let engine: DecoderEngine | null = null;
        try {
            const settings = normalizeSettings(input);
            const report = (message: string) => {
                if (sequence.current === id) {
                    setProgress(message);
                    logInfo("Decoder", message);
                }
            };
            engine = new DecoderEngine(settings, report);
            pending.current = engine;
            let info;
            try {
                info = await engine.initialize();
            } catch (error) {
                if (
                    !startup ||
                    settings.source !== "chain" ||
                    sequence.current !== id ||
                    isAbortError(error)
                )
                    throw error;
                engine.dispose();
                logError("Decoder", errorMessage(error));
                setLoadError(errorMessage(error));
                engine = new DecoderEngine(DEFAULT_SETTINGS, report);
                pending.current = engine;
                info = await engine.initialize();
            }
            if (sequence.current !== id) {
                engine.dispose();
                return;
            }
            const next = session(engine, info);
            setPatterns(info.patterns);
            const previous = active.current;
            active.current = next;
            pending.current = null;
            setDecoder(next);
            logInfo("Decoder", `Decoder initialized successfully (${info.package.source}).`);
            if (previous) closeSession(previous);
            if (startup) return;
            try {
                localStorage.setItem("seedsong.decoder", JSON.stringify(settings));
            } catch {
                /* Storage is optional. */
            }
        } catch (error) {
            engine?.dispose();
            if (sequence.current === id && !isAbortError(error)) {
                logError("Decoder", errorMessage(error));
                setLoadError(errorMessage(error));
            }
        } finally {
            if (sequence.current === id) {
                pending.current = null;
                setLoading(false);
            }
        }
    }, []);
    const cancelLoading = useCallback(() => {
        logInfo("Decoder", "Decoder loading cancelled.");
        sequence.current++;
        pending.current?.dispose();
        pending.current = null;
        setLoading(false);
        setProgress("");
    }, []);
    const disposeResources = useCallback(() => {
        sequence.current++;
        pending.current?.dispose();
        pending.current = null;
        if (active.current) {
            closeSession(active.current);
            active.current = null;
        }
    }, []);
    useEffect(() => {
        let mounted = true;
        void Promise.resolve().then(() => {
            if (mounted) return load(initial, true);
        });
        return () => {
            mounted = false;
            disposeResources();
        };
    }, [initial, load, disposeResources]);

    const loadingStatus = (
        <Container maxWidth="sm" sx={{ py: 8, textAlign: "center" }}>
            {loadError && <ErrorNotice error={loadError} context="Could not load the decoder" />}
            <BusyButton
                sx={{ mt: 2 }}
                busy={loading}
                busyLabel={progress || "Loading decoder…"}
                onClick={() => void load(requestedSource)}
            >
                Retry loading decoder
            </BusyButton>
            {requestedSource.source === "chain" && (
                <Button sx={{ mt: 2 }} onClick={() => void load(DEFAULT_SETTINGS)}>
                    Use bundled decoder
                </Button>
            )}
        </Container>
    );
    return (
        <ThemeProvider theme={theme}>
            <CssBaseline />
            <LogPanel />
            <Header
                dark={dark}
                onToggleTheme={() => setDark(!dark)}
                onSettings={() => setTab(4)}
                onHelp={() => setTab(1)}
            />
            <Box sx={{ bgcolor: "background.paper", borderBottom: 1, borderColor: "divider" }}>
                <Container maxWidth="xl">
                    <Tabs
                        value={
                            tab === 2
                                ? 0
                                : tab === 5 || tab === 6
                                  ? 3
                                  : [0, 3, 7].includes(tab)
                                    ? tab
                                    : false
                        }
                        onChange={(_, value: number) => {
                            setTab(value);
                            if (value === 2 || value === 3 || value === 5) setWalletOpened(true);
                        }}
                        variant="scrollable"
                        scrollButtons="auto"
                        aria-label="Main navigation"
                    >
                        <Tab
                            value={0}
                            id="tab-create"
                            aria-controls="panel-create"
                            icon={<AutoAwesomeOutlined sx={{ fontSize: 18 }} />}
                            iconPosition="start"
                            label="Create"
                        />
                        <Tab
                            value={3}
                            id="tab-gallery"
                            aria-controls="panel-gallery"
                            icon={<CollectionsOutlined sx={{ fontSize: 18 }} />}
                            iconPosition="start"
                            label="Collection"
                        />
                        <Tab
                            value={7}
                            id="tab-listening"
                            aria-controls="panel-listening"
                            label="Listening room"
                        />
                    </Tabs>
                </Container>
            </Box>
            <Box component="main">
                {[3, 5, 6].includes(tab) && (
                    <Container maxWidth="xl" sx={{ pt: 2 }}>
                        <Tabs
                            value={tab}
                            onChange={(_, next: number) => {
                                setTab(next);
                                setWalletOpened(true);
                            }}
                            aria-label="Collection navigation"
                            variant="scrollable"
                        >
                            <Tab value={3} label="Records" id="tab-records" />
                            <Tab value={5} label="Ensemble" id="tab-ensemble" />
                            <Tab value={6} label="Lineage" id="tab-lineage" />
                        </Tabs>
                    </Container>
                )}
                {tab === 2 && (
                    <Container maxWidth="xl" sx={{ pt: 2 }}>
                        <Button onClick={() => setTab(0)}>Back to Create</Button>
                    </Container>
                )}

                <Box
                    role="tabpanel"
                    id="panel-create"
                    aria-labelledby="tab-create"
                    hidden={tab !== 0}
                >
                    {loadError && decoder?.info.package.source === "bundled" && (
                        <Container maxWidth="xl" sx={{ pt: 2 }}>
                            <Alert
                                severity="warning"
                                action={<Button onClick={() => setTab(4)}>Settings</Button>}
                            >
                                The selected decoder could not load. Create is using the bundled
                                decoder.
                            </Alert>
                        </Container>
                    )}
                    {decoder !== null ? (
                        <CreateView
                            decoder={decoder}
                            mintBusy={mintBusy}
                            onMint={(dna) => {
                                if (!mintBusy) {
                                    setMintDna(dna);
                                    setWalletOpened(true);
                                    setTab(2);
                                }
                            }}
                        />
                    ) : (
                        loadingStatus
                    )}
                </Box>
                <Box role="tabpanel" id="panel-help" aria-labelledby="tab-help" hidden={tab !== 1}>
                    {tab === 1 && (decoder ? <HelpView decoder={decoder} /> : loadingStatus)}
                </Box>
                {tab === 6 && (
                    <Box role="tabpanel" id="panel-lineage" aria-labelledby="tab-lineage">
                        <LineageView />
                    </Box>
                )}
                {tab === 7 && (
                    <Box role="tabpanel" id="panel-listening" aria-labelledby="tab-listening">
                        <Suspense
                            fallback={
                                <Box sx={{ p: 4 }}>
                                    <CircularProgress aria-label="Loading listening room" />
                                </Box>
                            }
                        >
                            <ListeningView decoder={decoder} />
                        </Suspense>
                    </Box>
                )}
                {walletOpened && (
                    <Suspense
                        fallback={
                            tab === 2 || tab === 3 || tab === 5 ? (
                                <Box sx={{ p: 6, textAlign: "center" }}>
                                    <CircularProgress aria-label="Loading wallet interface" />
                                </Box>
                            ) : null
                        }
                    >
                        <WalletViews
                            tab={tab}
                            dna={mintDna}
                            onDnaChange={setMintDna}
                            decoder={decoder}
                            sourceBusy={loading}
                            mintBusy={mintBusy}
                            onBusy={setMintBusy}
                        />
                    </Suspense>
                )}
                <Box
                    role="tabpanel"
                    id="panel-settings"
                    aria-labelledby="tab-settings"
                    hidden={tab !== 4}
                >
                    <Container maxWidth="lg" sx={{ py: 4 }}>
                        <Typography variant="h4">Settings</Typography>
                        <Typography color="text.secondary" sx={{ mt: 1 }}>
                            Choose your connection and music decoder.
                        </Typography>
                        <ConnectionPanel busy={mintBusy || loading} />
                        {connectionMode() === "light-client" && (
                            <LightClientPanel busy={mintBusy || loading} />
                        )}
                        <Box inert={mintBusy}>
                            <DecoderPanel
                                initial={initial}
                                active={decoder}
                                loading={loading}
                                progress={progress}
                                error={loadError}
                                onLoad={load}
                                onCancel={cancelLoading}
                            />
                        </Box>
                    </Container>
                </Box>
            </Box>
            <Container maxWidth="xl">
                <Box
                    component="footer"
                    sx={{
                        borderTop: 1,
                        borderColor: "divider",
                        py: 3,
                        display: "flex",
                        justifyContent: "space-between",
                        gap: 2,
                        flexWrap: "wrap",
                    }}
                >
                    <Typography variant="caption" color="text.secondary">
                        seedsong. / Turn a seed into a song
                    </Typography>
                    <Typography
                        variant="caption"
                        color="text.secondary"
                        sx={{ fontFamily: "var(--mono)" }}
                    >
                        MUSIC / 2 &nbsp;·&nbsp; PATTERN / 1
                    </Typography>
                </Box>
            </Container>
        </ThemeProvider>
    );
}
