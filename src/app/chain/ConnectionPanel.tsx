import { useState } from "react";
import { Alert, Button, MenuItem, Paper, Stack, TextField, Typography } from "@mui/material";
import { connectionMode, readRpcUrl, validateRpcUrl } from "./connection";
export default function ConnectionPanel({ busy }: { busy: boolean }) {
    const [mode, setMode] = useState(connectionMode);
    const [url, setUrl] = useState(readRpcUrl);
    const [error, setError] = useState("");
    function apply() {
        try {
            if (mode === "rpc") localStorage.setItem("seedsong.rpc", validateRpcUrl(url));
            location.assign(mode === "rpc" ? "/" : "/p2p/");
        } catch (e) {
            setError(e instanceof Error ? e.message : String(e));
        }
    }
    return (
        <Paper variant="outlined" sx={{ p: 3 }}>
            <Stack spacing={2}>
                <Typography variant="h6">Connection</Typography>
                <TextField
                    select
                    label="Testnet connection"
                    value={mode}
                    disabled={busy}
                    onChange={(e) => setMode(e.target.value as typeof mode)}
                >
                    <MenuItem value="rpc">Fast · Public RPC</MenuItem>
                    <MenuItem value="light-client">P2P · Browser light client</MenuItem>
                </TextField>
                <Typography variant="body2" color="text.secondary">
                    {mode === "rpc"
                        ? "Uses the selected node to load Cells and submit transactions, without an initial browser history scan. The node supplies chain data."
                        : "Verifies chain data through P2P. First-time history synchronization can take several minutes. Use an extension wallet in this mode; JoyID requires Fast connection."}
                </Typography>
                {mode === "rpc" && (
                    <TextField
                        label="RPC endpoint"
                        value={url}
                        onChange={(e) => setUrl(e.target.value)}
                        disabled={busy}
                    />
                )}
                {error && <Alert severity="error">{error}</Alert>}
                <Button
                    variant="contained"
                    disabled={busy}
                    sx={{ alignSelf: "flex-start" }}
                    onClick={apply}
                >
                    Apply and reload
                </Button>
            </Stack>
        </Paper>
    );
}
