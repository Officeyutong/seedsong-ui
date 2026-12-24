import type { ccc } from "@ckb-ccc/core";
import type { MintPlan } from "./api";

export interface MintPreview {
    key: string;
    walletName: string;
    signerName: string;
    plan: MintPlan;
}

// CCC rediscovers wallet plugins after startup. A restored signer may be
// replaced while Prepare is in flight, even though its account is unchanged.
export function resolveMintPreview(
    preview: MintPreview,
    current: {
        walletName?: string;
        signerName?: string;
        signer?: ccc.Signer;
        client: ccc.Client;
        address?: string;
    },
): MintPlan | null {
    const { plan } = preview;
    if (
        !current.signer ||
        current.client !== plan.client ||
        current.signer.client !== plan.client ||
        current.walletName !== preview.walletName ||
        current.signerName !== preview.signerName ||
        current.address !== plan.recipient
    )
        return null;

    // Keep the reviewed bytes and use only the active signer for approval.
    return current.signer === plan.signer ? plan : { ...plan, signer: current.signer };
}
