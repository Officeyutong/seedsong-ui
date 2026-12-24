import { useEffect, useRef, useState } from "react";
import { ccc } from "@ckb-ccc/connector-react";
import {
    Box,
    Button,
    Paper,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    Stack,
    Typography,
} from "@mui/material";
import { unpackToRawSporeData } from "@ckb-ccc/spore/advanced";
import { download, nextPaint } from "../common/download";
import type { BurnReceipt } from "./transactions";
import type { GalleryRecord } from "../gallery/api";
import { errorMessage } from "../common/errors";
import BusyButton from "../common/BusyButton";
import { prepareBurn, signBurn, type BurnPlan, receipts } from "./transactions";
import { transactionFromBytes } from "../chain/codec";
import MintOperationStatus from "../mint/MintOperationStatus";
import { getChainClient } from "../chain/client";

export function BurnHistory({ onConfirmed }: { onConfirmed: () => void }) {
    const [busy, setBusy] = useState("");
    const [result, setResult] = useState<{ hash: string; message: string } | null>(null);
    let saved;
    try {
        saved = receipts();
    } catch (e) {
        return (
            <Typography role="alert">
                Cannot read saved gameplay receipts: {errorMessage(e)}
            </Typography>
        );
    }
    if (!saved.length) return null;
    return (
        <Stack spacing={1}>
            {busy && <MintOperationStatus step={"Checking confirmation for " + busy} />}
            <Typography variant="h6" component="h2">
                Melt and remix receipts
            </Typography>
            {saved.map((r) => (
                <Paper key={r.hash} component="article" variant="outlined" sx={{ p: 2 }}>
                    <Stack
                        direction={{ xs: "column", sm: "row" }}
                        spacing={2}
                        sx={{
                            alignItems: { xs: "flex-start", sm: "center" },
                            justifyContent: "space-between",
                        }}
                    >
                        <Stack spacing={0.5} sx={{ minWidth: 0, maxWidth: "100%" }}>
                            <Typography variant="subtitle2" component="h3">
                                {r.child ? "Remix" : "Melt"}
                            </Typography>
                            <Typography
                                variant="body2"
                                component="code"
                                aria-label="Transaction hash"
                                sx={{
                                    fontFamily: "var(--mono, monospace)",
                                    fontSize: "0.8125rem",
                                    lineHeight: 1.6,
                                    color: "text.secondary",
                                    overflowWrap: "anywhere",
                                    userSelect: "all",
                                }}
                            >
                                {r.hash}
                            </Typography>
                        </Stack>
                        <BusyButton
                            variant="contained"
                            sx={{ flexShrink: 0 }}
                            busy={busy === r.hash}
                            disabled={!!busy}
                            onClick={async () => {
                                setBusy(r.hash);
                                try {
                                    const tx = transactionFromBytes(r.signed);
                                    const response = await getChainClient().fetchTransactionStatus(
                                        r.hash,
                                        tx,
                                    );
                                    const committed = response?.status === "committed";
                                    setResult({
                                        hash: r.hash,
                                        message: committed
                                            ? "Committed"
                                            : response?.status === "rejected"
                                              ? `Rejected by the node. ${response.reason ?? "Check the saved transaction before retrying."}`
                                              : "Awaiting verified confirmation",
                                    });
                                    if (committed) onConfirmed();
                                } catch (e) {
                                    setResult({ hash: r.hash, message: errorMessage(e) });
                                } finally {
                                    setBusy("");
                                }
                            }}
                        >
                            Check confirmation
                        </BusyButton>
                    </Stack>
                    <ReceiptDetails receipt={r} />
                    {result?.hash === r.hash && (
                        <Typography
                            role="status"
                            variant="body2"
                            sx={{ mt: 1.5, overflowWrap: "anywhere" }}
                        >
                            {result.message}
                        </Typography>
                    )}
                </Paper>
            ))}
        </Stack>
    );
}

function ReceiptDetails({ receipt }: { receipt: BurnReceipt }) {
    const [exporting, setExporting] = useState(false);
    const [error, setError] = useState("");
    const fields: [string, string][] = receipt.parents.map((id, i) => [
        `Parent ${i + 1} Spore ID`,
        id,
    ]);
    let decodeError = "";
    try {
        const tx = transactionFromBytes(receipt.signed);
        if (tx.hash() !== receipt.hash) throw new Error("Saved transaction hash mismatch.");
        fields.push(["Recipient", receipt.recipient]);
        if (receipt.child) {
            const index = tx.outputs.findIndex((output) => output.type?.args === receipt.child);
            if (index < 0) throw new Error("Child output missing from saved transaction.");
            const data = unpackToRawSporeData(tx.outputsData[index]);
            const content = JSON.parse(ccc.bytesTo(data.content, "utf8"));
            if (typeof content.dna !== "string") throw new Error("Child DNA missing.");
            fields.push(
                ["Child Spore ID", receipt.child],
                ["Child DNA", content.dna],
                ["Child OutPoint", `${receipt.hash}:${index}`],
            );
        }
    } catch (e) {
        decodeError = errorMessage(e);
    }
    return (
        <Box component="details" sx={{ mt: 2 }}>
            <Typography
                component="summary"
                variant="body2"
                sx={{ cursor: "pointer", width: "fit-content", fontWeight: 600 }}
            >
                Receipt details
            </Typography>
            <Box
                component="dl"
                sx={{
                    display: "grid",
                    gridTemplateColumns: { xs: "1fr", sm: "max-content minmax(0,1fr)" },
                    gap: 1,
                    columnGap: 3,
                    my: 2,
                }}
            >
                {fields.map(([label, value]) => (
                    <Box key={label} sx={{ display: "contents" }}>
                        <Typography component="dt" variant="body2" color="text.secondary">
                            {label}
                        </Typography>
                        <Typography
                            component="dd"
                            variant="body2"
                            sx={{
                                m: 0,
                                fontFamily: "var(--mono, monospace)",
                                overflowWrap: "anywhere",
                                userSelect: "all",
                            }}
                        >
                            {value}
                        </Typography>
                    </Box>
                ))}
            </Box>
            {decodeError && (
                <Typography role="alert" variant="body2">
                    {decodeError}
                </Typography>
            )}
            <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: "wrap" }}>
                <Button
                    variant="outlined"
                    href={`https://testnet.explorer.nervos.org/transaction/${receipt.hash}`}
                    target="_blank"
                    rel="noreferrer"
                >
                    View transaction
                </Button>
                <BusyButton
                    busy={exporting}
                    onClick={async () => {
                        setExporting(true);
                        setError("");
                        try {
                            await nextPaint();
                            download(
                                JSON.stringify(receipt, null, 2),
                                "application/json",
                                `seedsong-receipt-${receipt.hash}.json`,
                            );
                        } catch (e) {
                            setError(errorMessage(e));
                        } finally {
                            setExporting(false);
                        }
                    }}
                >
                    Export receipt
                </BusyButton>
            </Stack>
            {error && (
                <Typography role="alert" variant="body2">
                    {error}
                </Typography>
            )}
        </Box>
    );
}

export function BurnActions({
    action,
    parents,
    onQueued,
    disabled,
    onSaved,
}: {
    action: "Melt" | "Remix";
    parents: GalleryRecord[];
    onQueued?: () => void;
    disabled: boolean;
    onSaved: () => void;
}) {
    const { signerInfo } = ccc.useCcc();
    const signer = signerInfo?.signer;
    const ready = parents.length === (action === "Melt" ? 1 : 2);
    const [busy, setBusy] = useState(false);
    const [status, setStatus] = useState("");
    const [plan, setPlan] = useState<BurnPlan | null>(null);
    const activeSigner = useRef(signer);
    useEffect(() => {
        activeSigner.current = signer;
        return () => {
            activeSigner.current = undefined;
        };
    }, [signer]);
    async function prepare() {
        if (!signer || !ready) return;
        setBusy(true);
        setStatus("Preparing transaction…");
        try {
            const preview = await prepareBurn(signer, parents, setStatus);
            if (activeSigner.current === signer) {
                setPlan(preview);
                setStatus("");
            }
        } catch (e) {
            setStatus(errorMessage(e));
        } finally {
            setBusy(false);
        }
    }
    async function submit() {
        if (!plan || !signer) return;
        setBusy(true);
        setStatus("Rechecking inputs and waiting for wallet approval…");
        try {
            const r = await signBurn(signer, plan, () => activeSigner.current === signer);
            setStatus(
                (r.transport === "rpc" ? "Submitted to node · " : "Queued locally · ") + r.hash,
            );
            if (activeSigner.current === signer) onQueued?.();
        } catch (e) {
            setStatus(errorMessage(e));
        } finally {
            setPlan(null);
            setBusy(false);
            onSaved();
        }
    }
    return (
        <Stack
            spacing={action === "Melt" ? 1 : 0}
            sx={action === "Remix" ? { display: "contents" } : undefined}
        >
            <BusyButton
                variant={action === "Melt" ? "outlined" : "contained"}
                color={action === "Melt" ? "error" : "primary"}
                sx={{ alignSelf: "flex-start", justifySelf: "start" }}
                disabled={disabled || !signer || !ready}
                busy={busy}
                onClick={() => void prepare()}
            >
                Review {action.toLowerCase()}
            </BusyButton>
            {status && (
                <Typography
                    role="status"
                    variant="body2"
                    color="text.secondary"
                    sx={{
                        overflowWrap: "anywhere",
                        ...(action === "Remix" && {
                            gridColumn: "1 / -1",
                            borderTop: 1,
                            borderColor: "divider",
                            pt: 1.5,
                        }),
                    }}
                >
                    {status}
                </Typography>
            )}
            {busy && !plan && <MintOperationStatus step={status} />}
            <Dialog
                open={!!plan}
                onClose={() => {
                    if (!busy) setPlan(null);
                }}
            >
                <DialogTitle>
                    {action === "Melt" ? "Melt this record?" : "Remix these two records?"}
                </DialogTitle>
                {plan && (
                    <DialogContent sx={{ overflowWrap: "anywhere" }}>
                        <Stack spacing={1}>
                            <Typography>
                                Signing permanently destroys {plan.parents.length} record(s).
                            </Typography>
                            {plan.parents.map((id) => (
                                <Typography key={id}>{id}</Typography>
                            ))}
                            {plan.child && (
                                <Typography>
                                    New Spore {plan.child.sporeId} · DNA {plan.child.dna}
                                </Typography>
                            )}
                            <Typography>
                                Released {ccc.fixedPointToString(plan.released)} CKB · Fee{" "}
                                {ccc.fixedPointToString(plan.fee)} CKB
                            </Typography>
                            <Typography>
                                Returned to {plan.recipient}:{" "}
                                {ccc.fixedPointToString(plan.returned)} CKB
                            </Typography>
                            {busy && <Typography role="status">{status}</Typography>}
                        </Stack>
                    </DialogContent>
                )}
                <DialogActions>
                    <Button disabled={busy} onClick={() => setPlan(null)}>
                        Cancel
                    </Button>
                    <BusyButton
                        variant="contained"
                        color="error"
                        busy={busy}
                        busyLabel="Waiting for wallet…"
                        onClick={() => void submit()}
                    >
                        Sign and {action.toLowerCase()}
                    </BusyButton>
                </DialogActions>
            </Dialog>
        </Stack>
    );
}
