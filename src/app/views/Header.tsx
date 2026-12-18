import { Box, Container, IconButton, Stack, Tooltip, Typography } from "@mui/material";
import {
    DarkModeOutlined,
    LightModeOutlined,
    GitHub,
    GraphicEqRounded,
    SettingsOutlined,
    HelpOutlineRounded,
} from "@mui/icons-material";
interface Props {
    dark: boolean;
    onToggleTheme: () => void;
    onSettings: () => void;
    onHelp: () => void;
}
export default function Header({ dark, onToggleTheme, onSettings, onHelp }: Props) {
    return (
        <Box
            component="header"
            sx={{ bgcolor: "background.paper", borderBottom: 1, borderColor: "divider" }}
        >
            <Container maxWidth="xl">
                <Stack
                    direction="row"
                    sx={{
                        alignItems: "center",
                        justifyContent: "space-between",
                        ...{ height: 76 },
                    }}
                >
                    <Stack direction="row" spacing={1.5} sx={{ alignItems: "center" }}>
                        <Box
                            sx={{
                                bgcolor: "primary.main",
                                color: "background.paper",
                                width: 38,
                                height: 38,
                                borderRadius: "12px 12px 12px 3px",
                                display: "grid",
                                placeItems: "center",
                            }}
                        >
                            <GraphicEqRounded />
                        </Box>
                        <Typography variant="h6" sx={{ letterSpacing: "-.04em", fontSize: 23 }}>
                            seedsong<span style={{ color: "#91a58a" }}>.</span>
                        </Typography>
                    </Stack>
                    <Stack direction="row" spacing={0.5}>
                        <Tooltip title="Guide">
                            <IconButton
                                id="tab-help"
                                aria-label="Open guide"
                                aria-controls="panel-help"
                                onClick={onHelp}
                            >
                                <HelpOutlineRounded />
                            </IconButton>
                        </Tooltip>
                        <Tooltip title="Settings">
                            <IconButton
                                id="tab-settings"
                                aria-label="Open settings"
                                aria-controls="panel-settings"
                                onClick={onSettings}
                            >
                                <SettingsOutlined />
                            </IconButton>
                        </Tooltip>
                        <Tooltip title={dark ? "Switch to light mode" : "Switch to dark mode"}>
                            <IconButton aria-label="Toggle theme" onClick={onToggleTheme}>
                                {dark ? <LightModeOutlined /> : <DarkModeOutlined />}
                            </IconButton>
                        </Tooltip>
                        <Tooltip title="View the music engine source">
                            <IconButton
                                aria-label="GitHub"
                                component="a"
                                href="https://github.com/Officeyutong/seedsong-base"
                                target="_blank"
                                rel="noreferrer"
                            >
                                <GitHub fontSize="small" />
                            </IconButton>
                        </Tooltip>
                    </Stack>
                </Stack>
            </Container>
        </Box>
    );
}
