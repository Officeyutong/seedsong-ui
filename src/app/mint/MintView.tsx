import { connectionLabel } from "../chain/connection";
import { logInfo, logWarn, logError } from "../diagnostics/logs";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ccc } from "@ckb-ccc/connector-react";
import {
    Alert,
    Box,
    Button,
    Chip,
    Container,
    Divider,
    Link,
    MenuItem,
    Paper,
    Stack,
    Snackbar,
    AlertTitle,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    TextField,
    ToggleButton,
    ToggleButtonGroup,
    Typography,
} from "@mui/material";
import BusyButton from "../common/BusyButton";
import { download, nextPaint } from "../common/download";
import { abortable } from "../chain/runtime";
import { chainRuntime } from "../chain/runtime";
import { mintSubscriptions } from "../chain/mintScripts";
import { getChainClient, LightClientCkb } from "../chain/client";
import type { DecoderSession } from "../decoder/engine";
import {
    CLUSTER_ID,
    CLUSTER_TYPE_HASH,
    MAX_BATCH,
    checkMint,
    generateBatchDna,
    normalizeDnas,
    prepareMint,
    readMintHistory,
    recordCapacity,
    resubmitMint,
    saveMintReceipt,
    signAndSubmitMint,
} from "./api";
import type { MintReceipt } from "./api";
import { resolveMintPreview, type MintPreview } from "./preview";
import ErrorNotice from "../common/ErrorNotice";
import { errorMessage, isAbortError } from "../common/errors";
import MintOperationStatus from "./MintOperationStatus";
interface StatusCheckResult {
    severity: "success" | "info" | "error";
    title: string;
    message: string;
    checkedAt: string;
}
interface Props {
    dna: string;
    onDnaChange: (dna: string) => void;
    decoder: DecoderSession | null;
    release: DecoderSession | null;
    onDecoderReady: (decoder: DecoderSession) => void;
    sourceBusy: boolean;
    onBusy: (busy: boolean) => void;
}
export default function MintView(props: Props) {
    return <MintStudio {...props} />;
}
function amount(value: bigint | string) {
    return ccc.fixedPointToString(BigInt(value));
}
function Records({ records }: { records: { dna: string; sporeId: string }[] }) {
    return (
        <TableContainer sx={{ maxHeight: 330 }}>
            <Table size="small" stickyHeader aria-label="Mint record list">
                <TableHead>
                    <TableRow>
                        <TableCell>#</TableCell>
                        <TableCell>DNA</TableCell>
                        <TableCell>Spore ID</TableCell>
                    </TableRow>
                </TableHead>
                <TableBody>
                    {records.map((record, index) => (
                        <TableRow key={record.sporeId}>
                            <TableCell>{index + 1}</TableCell>
                            <TableCell
                                sx={{
                                    fontFamily: "var(--mono)",
                                    fontSize: 11,
                                    overflowWrap: "anywhere",
                                    minWidth: 180,
                                }}
                            >
                                {record.dna}
                            </TableCell>
                            <TableCell
                                sx={{
                                    fontFamily: "var(--mono)",
                                    fontSize: 11,
                                    overflowWrap: "anywhere",
                                    minWidth: 180,
                                }}
                            >
                                {record.sporeId}
                            </TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </TableContainer>
    );
}
function MintStudio({
    dna,
    onDnaChange,
    decoder,
    release,
    onDecoderReady,
    sourceBusy,
    onBusy,
}: Props) {
    const { open, close, disconnect, client, signerInfo, wallet, isOpen } = ccc.useCcc();
    const signer = signerInfo?.signer;
    useEffect(() => {
        if (
            !signer ||
            signer.client !== getChainClient() ||
            !(signer.client instanceof LightClientCkb)
        )
            return;
        let active = true;
        void signer
            .getAddressObjs()
            .then((addresses) => {
                if (active)
                    return chainRuntime.registerScripts(
                        mintSubscriptions(addresses.map((a) => a.script)),
                    );
            })
            .catch((error) => {
                if (active)
                    logWarn(
                        "Mint",
                        "Could not prepare subscriptions early: " + errorMessage(error),
                    );
            });
        return () => {
            active = false;
        };
    }, [signer]);

    const [mode, setMode] = useState<"single" | "batch">("single");
    const [count, setCount] = useState(50);
    const [batch, setBatch] = useState("");
    const [feeRate, setFeeRate] = useState("1000");
    const [phase, setPhase] = useState("");
    const [progress, setProgress] = useState("");
    const [error, setError] = useState("");
    const [checkResults, setCheckResults] = useState<Record<string, StatusCheckResult>>({});
    const [checkNotice, setCheckNotice] = useState<StatusCheckResult | null>(null);
    const showCheckResult = (hash: string, result: StatusCheckResult) => {
        setCheckResults((previous) => ({ ...previous, [hash]: result }));
        setCheckNotice(result);
    };
    const [preview, setPreview] = useState<MintPreview | null>(null);
    const [journal, setJournal] = useState(() => {
        try {
            return { entries: readMintHistory(), error: "" };
        } catch (error) {
            return { entries: [] as MintReceipt[], error: (error as Error).message };
        }
    });
    const [account, setAccount] = useState<{
        signer: ccc.Signer;
        address?: string;
        capacity?: bigint;
    } | null>(null);
    const identity = useRef({ signer, client });
    const inflight = useRef(false);
    const controller = useRef<AbortController | null>(null);
    const busy = !!phase;
    useLayoutEffect(() => {
        identity.current = { signer, client };
    }, [signer, client]);
    useEffect(() => {
        let active = true;
        if (signer)
            void signer
                .getRecommendedAddressObj()
                .then((address) => {
                    if (active)
                        setAccount({
                            signer,
                            address: address.toString(),
                            capacity: recordCapacity(address.script),
                        });
                })
                .catch(() => {
                    if (active) setAccount({ signer });
                });
        return () => {
            active = false;
        };
    }, [signer]);
    useEffect(
        () => () => {
            controller.current?.abort();
            onBusy(false);
        },
        [onBusy],
    );
    let dnas: string[] = [];
    let validation = "";
    try {
        dnas = normalizeDnas(
            mode === "single"
                ? [dna]
                : batch
                      .split(/\r?\n/)
                      .map((line) => line.trim())
                      .filter(Boolean),
        );
    } catch (error) {
        validation = (error as Error).message;
    }
    const key = JSON.stringify([mode, dnas, feeRate, decoder?.id]);
    const activeAccount = signer && account?.signer === signer ? account : null;
    const readingAddress = !!signer && !activeAccount;
    const candidate = preview?.key === key ? preview : null;
    const plan =
        candidate &&
        resolveMintPreview(candidate, {
            walletName: wallet?.name,
            signerName: signerInfo?.name,
            signer,
            client,
            address: activeAccount?.address,
        });
    const recorded =
        !!plan &&
        journal.entries.some(
            (entry) => entry.txHash === plan.txHash && entry.status !== "rejected",
        );
    async function run(name: string, task: (signal: AbortSignal) => Promise<void>) {
        if (inflight.current) return;
        inflight.current = true;
        onBusy(true);
        setPhase(name);
        logInfo("Mint", `Operation started: ${name}.`);
        setProgress("");
        setError("");
        setCheckNotice(null);
        const abort = new AbortController();
        controller.current = abort;
        try {
            await abortable(task(abort.signal), abort.signal);
            logInfo("Mint", `Operation completed: ${name}.`);
        } catch (error) {
            if (isAbortError(error))
                logWarn(
                    "Mint",
                    `Operation cancelled: ${name}. Background chain synchronization may continue.`,
                );
            else {
                logError("Mint", `${name}: ${errorMessage(error)}`);
                setError(errorMessage(error));
            }
        } finally {
            controller.current = null;
            inflight.current = false;
            setPhase("");
            setProgress("");
            onBusy(false);
        }
    }
    const update = (receipt: MintReceipt) => {
        setCheckResults((previous) => {
            if (!previous[receipt.txHash]) return previous;
            const next = { ...previous };
            delete next[receipt.txHash];
            return next;
        });
        if (receipt.status === "rejected")
            setPreview((previous) => (previous?.plan.txHash === receipt.txHash ? null : previous));
        setJournal((previous) => ({
            ...previous,
            entries: [
                receipt,
                ...previous.entries.filter((entry) => entry.txHash !== receipt.txHash),
            ],
        }));
    };
    const submitOptions = { persist: saveMintReceipt, onUpdate: update, onProgress: setProgress };
    const exportJson = (value: unknown, name: string) =>
        run(`export-${name}`, async () => {
            await nextPaint();
            download(JSON.stringify(value, null, 2), "application/json", name);
        });
    return (
        <Container maxWidth="lg" sx={{ py: 4 }}>
            <Snackbar
                open={checkNotice !== null}
                autoHideDuration={8000}
                anchorOrigin={{ vertical: "top", horizontal: "center" }}
                onClose={() => setCheckNotice(null)}
            >
                <Alert
                    severity={checkNotice?.severity ?? "info"}
                    onClose={() => setCheckNotice(null)}
                    variant="filled"
                >
                    {checkNotice?.title}: {checkNotice?.message}
                </Alert>
            </Snackbar>
            <Stack spacing={3}>
                <Box>
                    <Typography variant="h4">Mint a record</Typography>
                    <Typography color="text.secondary" sx={{ mt: 1 }}>
                        Review your record, then approve it in your wallet.
                    </Typography>
                </Box>
                <Paper variant="outlined" sx={{ p: 3 }}>
                    <Stack spacing={2}>
                        <Stack
                            direction="row"
                            spacing={1}
                            useFlexGap
                            sx={{ flexWrap: "wrap", alignItems: "center" }}
                        >
                            <Chip label="CKB Testnet" color="primary" variant="outlined" />
                            <BusyButton
                                variant="contained"
                                disabled={busy || client !== getChainClient()}
                                busy={isOpen}
                                busyLabel="Choose a wallet…"
                                onClick={() => open()}
                            >
                                {wallet ? `Wallet: ${wallet.name}` : "Connect wallet"}
                            </BusyButton>
                            {isOpen && <Button onClick={() => close()}>Close wallet picker</Button>}
                            {wallet && (
                                <BusyButton
                                    busy={phase === "disconnect"}
                                    disabled={busy}
                                    onClick={() =>
                                        void run("disconnect", async () => {
                                            await Promise.resolve(disconnect());
                                            setPreview(null);
                                        })
                                    }
                                >
                                    Disconnect
                                </BusyButton>
                            )}
                        </Stack>
                        {signer && (
                            <Typography variant="body2" sx={{ overflowWrap: "anywhere" }}>
                                {readingAddress
                                    ? "Reading wallet address…"
                                    : (activeAccount?.address ??
                                      "Could not read the address. Reconnect your wallet and try again.")}
                            </Typography>
                        )}
                        <Typography variant="body2" color="text.secondary">
                            {activeAccount?.capacity
                                ? `Testnet · Each record locks ${amount(activeAccount.capacity)} CKB. A network fee applies per transaction.`
                                : "Testnet · Review the locked capacity and network fee before signing."}
                        </Typography>
                        <Box component="details">
                            <Typography
                                component="summary"
                                variant="body2"
                                sx={{ cursor: "pointer" }}
                            >
                                Mint details
                            </Typography>
                            <Typography variant="body2" sx={{ mt: 1 }}>
                                Any funded testnet wallet can mint. The wallet signs your
                                transaction. Melt a record to recover its capacity, less the fee.
                            </Typography>
                            <Typography
                                variant="caption"
                                component="p"
                                sx={{ overflowWrap: "anywhere" }}
                            >
                                Cluster · {CLUSTER_ID}
                            </Typography>
                            <Typography variant="caption">
                                Connection · {connectionLabel()} · Music v2
                            </Typography>
                        </Box>
                    </Stack>
                </Paper>
                <Paper variant="outlined" sx={{ p: 3 }}>
                    <Stack spacing={2}>
                        <ToggleButtonGroup
                            exclusive
                            value={mode}
                            onChange={(_, value) => {
                                if (value) setMode(value);
                            }}
                            disabled={busy}
                        >
                            <ToggleButton value="single">Current DNA</ToggleButton>
                            <ToggleButton value="batch">Batch mint</ToggleButton>
                        </ToggleButtonGroup>
                        {mode === "single" ? (
                            <TextField
                                multiline
                                minRows={2}
                                label="DNA to mint"
                                value={dna}
                                disabled={busy}
                                onChange={(e) => onDnaChange(e.target.value)}
                                helperText="32 bytes, or 64 hexadecimal characters."
                            />
                        ) : (
                            <>
                                <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
                                    <TextField
                                        type="number"
                                        label="Batch size"
                                        value={count}
                                        disabled={busy}
                                        onChange={(e) => setCount(Number(e.target.value))}
                                        slotProps={{
                                            htmlInput: { min: 1, max: MAX_BATCH, step: 1 },
                                        }}
                                    />
                                    <BusyButton
                                        variant="outlined"
                                        busy={phase === "generate"}
                                        busyLabel={progress || "Generating DNA…"}
                                        disabled={busy || sourceBusy}
                                        onClick={() =>
                                            void run("generate", async (signal) => {
                                                const generated = await generateBatchDna(count, {
                                                    signal,
                                                    randomDna:
                                                        release || decoder
                                                            ? () =>
                                                                  (release ??
                                                                      decoder)!.engine.randomDna()
                                                            : undefined,
                                                    onProgress: setProgress,
                                                });
                                                setBatch(generated.join("\n"));
                                            })
                                        }
                                    >
                                        Generate random DNA
                                    </BusyButton>
                                </Stack>
                                <TextField
                                    multiline
                                    minRows={5}
                                    maxRows={12}
                                    label="Batch DNA list"
                                    value={batch}
                                    disabled={busy}
                                    onChange={(e) => setBatch(e.target.value)}
                                    helperText={`One DNA per line. Up to ${MAX_BATCH} unique records in one transaction.`}
                                />
                            </>
                        )}
                        {validation && (
                            <Typography variant="body2" color="text.secondary">
                                {validation}
                            </Typography>
                        )}
                        <TextField
                            select
                            label="Fee rate"
                            value={feeRate}
                            disabled={busy}
                            onChange={(e) => setFeeRate(e.target.value)}
                        >
                            {[1000, 2000, 5000].map((value) => (
                                <MenuItem key={value} value={String(value)}>
                                    {value} shannons / 1000 bytes
                                </MenuItem>
                            ))}
                        </TextField>
                        {busy && (
                            <MintOperationStatus
                                key={phase}
                                onCancel={
                                    phase === "prepare"
                                        ? () => controller.current?.abort()
                                        : undefined
                                }
                                step={progress || `Running ${phase}…`}
                            />
                        )}
                        <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: "wrap" }}>
                            <BusyButton
                                variant="contained"
                                busy={phase === "prepare" || readingAddress}
                                busyLabel={
                                    readingAddress
                                        ? "Reading wallet address…"
                                        : progress || "Preparing mint…"
                                }
                                disabled={
                                    busy ||
                                    !!validation ||
                                    !activeAccount?.address ||
                                    !wallet ||
                                    sourceBusy ||
                                    isOpen
                                }
                                onClick={() =>
                                    void run("prepare", async (signal) => {
                                        if (
                                            !signer ||
                                            !wallet ||
                                            !signerInfo ||
                                            !activeAccount?.address
                                        )
                                            return;
                                        setPreview(null);
                                        if (signer.client !== client)
                                            throw new Error(
                                                "Reconnect your wallet to the selected testnet connection before preparing.",
                                            );
                                        const result = await prepareMint(
                                            signer,
                                            dnas,
                                            (release ?? decoder)?.info.package.reference,
                                            {
                                                signal,
                                                onDecoderReady,
                                                feeRate: BigInt(feeRate),
                                                onProgress: setProgress,
                                            },
                                        );
                                        signal.throwIfAborted();
                                        if (result.recipient !== activeAccount.address)
                                            throw new Error(
                                                "Wallet account changed. Prepare again.",
                                            );
                                        setPreview({
                                            key,
                                            walletName: wallet.name,
                                            signerName: signerInfo.name,
                                            plan: result,
                                        });
                                    })
                                }
                            >
                                Prepare {dnas.length || ""} record{dnas.length === 1 ? "" : "s"}
                            </BusyButton>
                            <BusyButton
                                busy={phase === "export-seedsong-dnas.json"}
                                disabled={busy || !!validation}
                                onClick={() =>
                                    void exportJson(
                                        {
                                            schema: "seedsong-dna-batch/1",
                                            clusterId: CLUSTER_ID,
                                            dnas,
                                        },
                                        "seedsong-dnas.json",
                                    )
                                }
                            >
                                Export DNA list
                            </BusyButton>
                        </Stack>
                        {sourceBusy && (
                            <Typography variant="caption">
                                Wait for the decoder source to finish loading.
                            </Typography>
                        )}
                        {candidate && !plan && !readingAddress && !busy && !error && (
                            <Alert severity="warning">
                                The wallet or connection changed. Check the account and prepare
                                again.
                            </Alert>
                        )}
                        {error && (
                            <ErrorNotice
                                error={error}
                                context="Mint operation could not be completed"
                                onClose={() => setError("")}
                            />
                        )}
                        {journal.error && (
                            <Alert severity="error">
                                {journal.error} Minting is disabled until receipt storage is
                                available.
                            </Alert>
                        )}
                    </Stack>
                </Paper>
                {plan && (
                    <Paper variant="outlined" sx={{ p: 3 }}>
                        <Stack spacing={2}>
                            <Typography variant="h6">Review before signing</Typography>
                            <Chip
                                label={
                                    plan.publicProof
                                        ? "Public mint · Any wallet"
                                        : "Owner-authorized mint"
                                }
                                color="primary"
                                variant="outlined"
                            />
                            <Typography>
                                {plan.records.length} record{plan.records.length === 1 ? "" : "s"} ·{" "}
                                {amount(plan.recordCapacity)} CKB locked in records ·{" "}
                                {amount(plan.fee)} CKB fee
                            </Typography>
                            <Typography variant="body2" sx={{ overflowWrap: "anywhere" }}>
                                Recipient: {plan.recipient}
                            </Typography>
                            <Typography variant="caption" sx={{ overflowWrap: "anywhere" }}>
                                Collection authorization address: {plan.clusterOwner}
                            </Typography>
                            <Typography variant="body2" color="text.secondary">
                                All records are minted atomically in one transaction. The public
                                authorization Cell is returned with its full capacity. If another
                                mint uses it first, prepare a fresh transaction.
                            </Typography>
                            <Records records={plan.records} />
                            <BusyButton
                                variant="contained"
                                sx={{ alignSelf: "flex-start" }}
                                busy={phase === "sign"}
                                busyLabel={progress || "Waiting for wallet…"}
                                disabled={
                                    busy || isOpen || sourceBusy || !!journal.error || recorded
                                }
                                onClick={() =>
                                    void run("sign", async (signal) => {
                                        if (
                                            readMintHistory().some(
                                                (entry) =>
                                                    entry.txHash === plan.txHash &&
                                                    entry.status !== "rejected",
                                            )
                                        )
                                            throw new Error(
                                                "This transaction is already saved. Check its status below instead of minting again.",
                                            );
                                        await signAndSubmitMint(plan, {
                                            ...submitOptions,
                                            isCurrent: () =>
                                                !signal.aborted &&
                                                identity.current.signer === plan.signer &&
                                                identity.current.client === plan.client,
                                        });
                                    })
                                }
                            >
                                Sign and mint {plan.records.length} record
                                {plan.records.length === 1 ? "" : "s"}
                            </BusyButton>
                            {recorded && (
                                <Alert severity="info">
                                    This mint already has a saved receipt. Use its status and
                                    recovery controls below.
                                </Alert>
                            )}
                        </Stack>
                    </Paper>
                )}
                <Divider />
                <Stack
                    direction="row"
                    sx={{ justifyContent: "space-between", gap: 1, flexWrap: "wrap" }}
                >
                    <Typography variant="h6">Mint receipts</Typography>
                    <BusyButton
                        busy={phase === "export-seedsong-mints.json"}
                        disabled={busy || !journal.entries.length}
                        onClick={() => void exportJson(journal.entries, "seedsong-mints.json")}
                    >
                        Export all receipts
                    </BusyButton>
                </Stack>
                {!journal.entries.length && (
                    <Typography color="text.secondary">
                        No signed mint transactions saved in this browser yet.
                    </Typography>
                )}
                {journal.entries.slice(0, 20).map((receipt) => (
                    <Paper key={receipt.txHash} variant="outlined" sx={{ p: 3 }}>
                        <Stack spacing={2}>
                            <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                                <Chip
                                    label={receipt.status}
                                    color={
                                        receipt.status === "committed"
                                            ? "success"
                                            : receipt.status === "rejected"
                                              ? "error"
                                              : "default"
                                    }
                                />
                                <Typography variant="body2">
                                    {receipt.records.length} records
                                </Typography>
                            </Stack>
                            <Link
                                href={`https://testnet.explorer.nervos.org/transaction/${receipt.txHash}`}
                                target="_blank"
                                rel="noreferrer"
                                sx={{ overflowWrap: "anywhere" }}
                            >
                                {receipt.txHash}
                            </Link>
                            <Typography variant="caption" sx={{ overflowWrap: "anywhere" }}>
                                Transport:{" "}
                                {receipt.transport === "rpc"
                                    ? "Testnet RPC"
                                    : receipt.transport === "light-client"
                                      ? "Light-client P2P"
                                      : "Legacy receipt"}
                            </Typography>
                            {checkResults[receipt.txHash] && (
                                <Alert severity={checkResults[receipt.txHash].severity}>
                                    <AlertTitle>{checkResults[receipt.txHash].title}</AlertTitle>
                                    {checkResults[receipt.txHash].message}
                                    <Typography variant="caption" component="div" sx={{ mt: 1 }}>
                                        Checked at:{" "}
                                        <time dateTime={checkResults[receipt.txHash].checkedAt}>
                                            {new Date(
                                                checkResults[receipt.txHash].checkedAt,
                                            ).toLocaleString("en-US")}
                                        </time>
                                    </Typography>
                                </Alert>
                            )}
                            {receipt.message &&
                                receipt.message !== checkResults[receipt.txHash]?.message && (
                                    <Alert
                                        severity={receipt.status === "rejected" ? "error" : "info"}
                                    >
                                        {receipt.message}
                                    </Alert>
                                )}
                            {["signed", "queued", "submitted", "unknown"].includes(
                                receipt.status,
                            ) && (
                                <Typography variant="body2">
                                    Check status before retrying. Recovery resends the exact signed
                                    transaction and cannot create another batch.
                                </Typography>
                            )}
                            <Records records={receipt.records} />
                            {receipt.status === "committed" && (
                                <Link
                                    href={`https://testnet.explorer.nervos.org/nft-info/${CLUSTER_TYPE_HASH}/${receipt.records[0].sporeId}`}
                                    target="_blank"
                                    rel="noreferrer"
                                >
                                    View first record in Explorer
                                </Link>
                            )}
                            <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: "wrap" }}>
                                <BusyButton
                                    variant="contained"
                                    busy={phase === `check-${receipt.txHash}`}
                                    disabled={busy}
                                    onClick={() =>
                                        void run(`check-${receipt.txHash}`, async () => {
                                            setProgress("Checking transaction confirmation…");
                                            let next: MintReceipt;
                                            try {
                                                next = await checkMint(receipt);
                                            } catch (error) {
                                                showCheckResult(receipt.txHash, {
                                                    severity: "error",
                                                    title: "Status check failed",
                                                    message: errorMessage(error),
                                                    checkedAt: new Date().toISOString(),
                                                });
                                                throw error;
                                            }
                                            update(next);
                                            showCheckResult(receipt.txHash, {
                                                severity:
                                                    next.status === "committed"
                                                        ? "success"
                                                        : next.status === "rejected"
                                                          ? "error"
                                                          : "info",
                                                title:
                                                    next.status === "committed"
                                                        ? "Transaction confirmed"
                                                        : next.status === "rejected"
                                                          ? "Transaction cannot be accepted"
                                                          : next.status === "queued"
                                                            ? "Queued locally"
                                                            : next.status === "submitted"
                                                              ? "Awaiting chain confirmation"
                                                              : "Status not yet verified",
                                                message:
                                                    next.status === "committed"
                                                        ? "The transaction is confirmed on CKB testnet."
                                                        : (next.message ??
                                                          "A verified transaction proof is not available yet. Check again later."),
                                                checkedAt: new Date().toISOString(),
                                            });
                                            saveMintReceipt(next);
                                        })
                                    }
                                >
                                    Check transaction status
                                </BusyButton>
                                {["signed", "queued", "submitted", "unknown"].includes(
                                    receipt.status,
                                ) && (
                                    <BusyButton
                                        busy={phase === `resubmit-${receipt.txHash}`}
                                        disabled={busy}
                                        onClick={() =>
                                            void run(
                                                `resubmit-${receipt.txHash}`,
                                                async (signal) => {
                                                    await resubmitMint(receipt, {
                                                        ...submitOptions,
                                                        isCurrent: () =>
                                                            !signal.aborted &&
                                                            identity.current.client === client,
                                                    });
                                                },
                                            )
                                        }
                                    >
                                        Resubmit signed transaction
                                    </BusyButton>
                                )}
                                <BusyButton
                                    busy={phase === `export-${receipt.txHash}.json`}
                                    disabled={busy}
                                    onClick={() =>
                                        void exportJson(receipt, `${receipt.txHash}.json`)
                                    }
                                >
                                    Export receipt
                                </BusyButton>
                            </Stack>
                        </Stack>
                    </Paper>
                ))}
                {journal.entries.length > 20 && (
                    <Typography variant="caption">
                        Showing the latest 20 receipts. Export all receipts to save the complete
                        history.
                    </Typography>
                )}
            </Stack>
        </Container>
    );
}
