import { connectionMode, connectionLabel } from "../chain/connection";
import { useEffect, useState, type CSSProperties } from "react";
import { Alert, Container, Box, useTheme } from "@mui/material";
import { ccc } from "@ckb-ccc/connector-react";
import { getChainClient } from "../chain/client";
import { closeSession, type DecoderSession } from "../decoder/engine";
import MintView from "../mint/MintView";
import GalleryView from "../gallery/GalleryView";

/** One wallet connection shared by Mint and Gallery. */
export default function WalletViews(props: {
    tab: number;
    dna: string;
    onDnaChange: (dna: string) => void;
    decoder: DecoderSession | null;
    sourceBusy: boolean;
    mintBusy: boolean;
    onBusy: (busy: boolean) => void;
}) {
    const theme = useTheme();
    const [client] = useState(getChainClient);
    // The collection release is shared by minting and playback, independently
    // of the user's default decoder for Create and Listening room.
    const [release, setRelease] = useState<DecoderSession | null>(null);
    useEffect(
        () => () => {
            if (release) closeSession(release);
        },
        [release],
    );
    return (
        <ccc.Provider
            name="Seedsong"
            defaultClient={client}
            clientOptions={[{ name: connectionLabel(), client }]}
            signerFilter={async (info, wallet) =>
                wallet.name.toLowerCase().includes("joy")
                    ? connectionMode() !== "light-client" && info.name === "CKB"
                    : true
            }
            connectorProps={{
                style: {
                    zIndex: 1500,
                    color: theme.palette.text.primary,
                    "--background": theme.palette.background.paper,
                } as CSSProperties,
            }}
        >
            {!window.isSecureContext && [2, 3, 5].includes(props.tab) && (
                <Container maxWidth="xl" sx={{ pt: 2 }}>
                    <Alert severity="warning">
                        This HTTP address is not a secure context. For wallet testing, open Seedsong
                        using HTTPS or localhost, through an SSH tunnel if the server is remote.
                    </Alert>
                </Container>
            )}
            {connectionMode() === "light-client" && [2, 3, 5].includes(props.tab) && (
                <Container maxWidth="xl" sx={{ pt: 2 }}>
                    <Alert severity="info">
                        For JoyID, switch to Fast connection in Settings. P2P mode uses an extension
                        wallet.
                    </Alert>
                </Container>
            )}
            <Box
                role="tabpanel"
                id="panel-mint"
                aria-label="Mint a record"
                hidden={props.tab !== 2}
            >
                <MintView
                    dna={props.dna}
                    onDnaChange={props.onDnaChange}
                    decoder={props.decoder}
                    release={release}
                    onDecoderReady={setRelease}
                    sourceBusy={props.sourceBusy}
                    onBusy={props.onBusy}
                />
            </Box>
            <Box
                role="tabpanel"
                id="panel-gallery"
                aria-labelledby="tab-gallery"
                hidden={props.tab !== 3}
            >
                {props.tab === 3 && (
                    <GalleryView
                        decoder={release ?? props.decoder}
                        onDecoderReady={setRelease}
                        sourceBusy={props.sourceBusy}
                        mintBusy={props.mintBusy}
                    />
                )}
            </Box>
            {props.tab === 5 && (
                <Box role="tabpanel" id="panel-ensemble" aria-labelledby="tab-ensemble">
                    <GalleryView
                        ensemble
                        decoder={release ?? props.decoder}
                        onDecoderReady={setRelease}
                        sourceBusy={props.sourceBusy}
                        mintBusy={props.mintBusy}
                    />
                </Box>
            )}
        </ccc.Provider>
    );
}
