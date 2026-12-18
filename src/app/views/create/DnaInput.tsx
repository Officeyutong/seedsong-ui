import { Stack, TextField } from "@mui/material";
import { ContentCopyRounded, RefreshRounded } from "@mui/icons-material";
import BusyButton from "../../common/BusyButton";
interface Props {
    value: string;
    error: string | null;
    onChange: (value: string) => void;
    onRandom: () => void;
    onCopy: () => void;
    busy: boolean;
    copying: boolean;
    disabled: boolean;
}
export default function DnaInput({
    value,
    error,
    onChange,
    onRandom,
    onCopy,
    busy,
    copying,
    disabled,
}: Props) {
    return (
        <Stack spacing={2.5}>
            <TextField
                label="32-byte DNA"
                multiline
                minRows={3}
                value={value}
                onChange={(event) => onChange(event.target.value)}
                error={!!error}
                helperText={error || "Accepts a 0x prefix, spaces, hyphens, and underscores."}
                fullWidth
                slotProps={{
                    htmlInput: {
                        spellCheck: false,
                        "aria-label": "DNA input",
                        style: {
                            fontFamily: "var(--mono)",
                            fontSize: 14,
                            lineHeight: 1.9,
                            wordBreak: "break-all",
                        },
                    },
                }}
            />
            <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: "wrap" }}>
                <BusyButton
                    variant="outlined"
                    onClick={onRandom}
                    busy={busy}
                    busyLabel="Generating DNA…"
                    disabled={disabled}
                    startIcon={<RefreshRounded />}
                >
                    Random DNA
                </BusyButton>
                <BusyButton
                    onClick={onCopy}
                    busy={copying}
                    disabled={!!error}
                    startIcon={<ContentCopyRounded fontSize="small" />}
                >
                    Copy DNA
                </BusyButton>
            </Stack>
        </Stack>
    );
}
