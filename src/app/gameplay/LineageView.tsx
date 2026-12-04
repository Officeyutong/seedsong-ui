import { useState } from "react";
import { ccc } from "@ckb-ccc/core";
import {
    Alert,
    Box,
    Button,
    Container,
    LinearProgress,
    Paper,
    Stack,
    TextField,
    Typography,
} from "@mui/material";
import {
    CheckCircleOutlineRounded,
    ContentCopyRounded,
    OpenInNewRounded,
} from "@mui/icons-material";
import BusyButton from "../common/BusyButton";
import { errorMessage } from "../common/errors";
import { verifyLineageDetails, type LineageResult } from "./lineage";

function Reference({
    label,
    value,
    transaction,
}: {
    label: string;
    value: string;
    transaction?: string;
}) {
    const [copying, setCopying] = useState(false);
    const [copied, setCopied] = useState(false);
    const [error, setError] = useState("");
    return (
        <Stack spacing={1} sx={{ minWidth: 0 }}>
            <Typography variant="overline" color="text.secondary">
                {label}
            </Typography>
            <Typography
                component="code"
                variant="body2"
                sx={{
                    fontFamily: "var(--mono, monospace)",
                    overflowWrap: "anywhere",
                    userSelect: "all",
                    lineHeight: 1.8,
                }}
            >
                {value}
            </Typography>
            <Stack direction="row" spacing={1}>
                <BusyButton
                    size="small"
                    busy={copying}
                    startIcon={<ContentCopyRounded />}
                    onClick={async () => {
                        setCopying(true);
                        setError("");
                        try {
                            await navigator.clipboard.writeText(value);
                            setCopied(true);
                        } catch (e) {
                            setError(errorMessage(e));
                        } finally {
                            setCopying(false);
                        }
                    }}
                >
                    {copied ? "Copied" : "Copy"}
                </BusyButton>
                {transaction && (
                    <Button
                        size="small"
                        endIcon={<OpenInNewRounded />}
                        href={`https://testnet.explorer.nervos.org/transaction/${transaction}`}
                        target="_blank"
                        rel="noreferrer"
                    >
                        View transaction
                    </Button>
                )}
            </Stack>
            {error && (
                <Typography role="alert" variant="body2">
                    {error}
                </Typography>
            )}
        </Stack>
    );
}
export default function LineageView() {
    const [point, setPoint] = useState("");
    const [busy, setBusy] = useState(false);
    const [progress, setProgress] = useState("");
    const [error, setError] = useState("");
    const [result, setResult] = useState<LineageResult | null>(null);
    async function check() {
        setResult(null);
        setError("");
        const match = /^(0x[0-9a-f]{64}):(\d+)$/i.exec(point.trim());
        if (!match || BigInt(match[2]) > 0xffffffffn) {
            setError("Enter a transaction hash followed by : and its decimal output index.");
            return;
        }
        setBusy(true);
        setProgress("Loading the record and its creation history…");
        try {
            setResult(
                await verifyLineageDetails(
                    ccc.OutPoint.from({ txHash: match[1], index: BigInt(match[2]) }),
                    setProgress,
                ),
            );
        } catch (e) {
            setError(errorMessage(e));
        } finally {
            setBusy(false);
        }
    }
    return (
        <Container maxWidth="md" sx={{ py: { xs: 3, sm: 5 } }}>
            <Stack spacing={3}>
                <Box>
                    <Typography variant="h4" component="h1">
                        Verify lineage
                    </Typography>
                    <Typography color="text.secondary" sx={{ mt: 1 }}>
                        Check a record’s creation transaction and inherited DNA.
                    </Typography>
                </Box>
                <Paper
                    component="form"
                    variant="outlined"
                    onSubmit={(e) => {
                        e.preventDefault();
                        if (!busy) void check();
                    }}
                    sx={{ p: { xs: 2, sm: 3 } }}
                >
                    <Stack spacing={2}>
                        <TextField
                            fullWidth
                            label="Record OutPoint"
                            helperText="Paste the child OutPoint from Receipt details (transaction hash:index)."
                            value={point}
                            disabled={busy}
                            onChange={(e) => {
                                setPoint(e.target.value);
                                setResult(null);
                                setError("");
                            }}
                            slotProps={{
                                htmlInput: { spellCheck: false },
                                input: {
                                    sx: { fontFamily: "var(--mono, monospace)", fontSize: 14 },
                                },
                            }}
                        />
                        <BusyButton
                            type="submit"
                            variant="contained"
                            sx={{ alignSelf: "flex-start" }}
                            busy={busy}
                            busyLabel="Verifying lineage…"
                            disabled={!point.trim()}
                        >
                            Verify lineage
                        </BusyButton>
                        {busy && (
                            <>
                                <LinearProgress />
                                <Typography
                                    role="status"
                                    variant="body2"
                                    sx={{ overflowWrap: "anywhere" }}
                                >
                                    {progress}
                                </Typography>
                            </>
                        )}
                    </Stack>
                </Paper>
                {error && (
                    <Alert severity="warning">
                        <strong>Verification unavailable</strong>
                        <br />
                        {error}
                    </Alert>
                )}
                {result?.status === "invalid" && (
                    <Alert severity="error">
                        <strong>Lineage does not match remix/1</strong>
                        <br />
                        {result.message}
                    </Alert>
                )}
                {result?.status === "valid" && (
                    <Paper
                        variant="outlined"
                        sx={{ overflow: "hidden" }}
                        aria-label="Lineage verification result"
                    >
                        <Stack
                            direction="row"
                            spacing={1.5}
                            sx={{ p: 3, bgcolor: "action.hover", alignItems: "center" }}
                        >
                            <CheckCircleOutlineRounded color="success" />
                            <Box>
                                <Typography variant="h6" component="h2">
                                    Verified remix
                                </Typography>
                                <Typography variant="body2" color="text.secondary">
                                    Both parents were consumed and the child DNA matches remix/1.
                                </Typography>
                            </Box>
                        </Stack>
                        <Box sx={{ p: 3 }}>
                            <Reference
                                label="Creation transaction"
                                value={result.creation}
                                transaction={result.creation}
                            />
                        </Box>
                        <Box
                            sx={{
                                borderTop: 1,
                                borderColor: "divider",
                                p: 3,
                                display: "grid",
                                gridTemplateColumns: { xs: "1fr", sm: "repeat(2,minmax(0,1fr))" },
                                gap: 3,
                            }}
                        >
                            {result.parents.map((parent, i) => (
                                <Reference
                                    key={parent.sporeId}
                                    label={`Parent ${i + 1} · Spore ID`}
                                    value={parent.sporeId}
                                    transaction={parent.outPoint.split(":")[0]}
                                />
                            ))}
                        </Box>
                    </Paper>
                )}
            </Stack>
        </Container>
    );
}
