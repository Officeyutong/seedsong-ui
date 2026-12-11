import { ccc } from "@ckb-ccc/core";

/** Published testnet scripts. Refresh with a collection or permission release. */
export const MINT_DEPLOYMENT_SCRIPTS = [
    {
        script: ccc.Script.from({
            codeHash: "0x0bbe768b519d8ea7b96d58f1182eb7e6ef96c541fbd9526975077ee09f049058",
            hashType: "data1",
            args: "0xcac704319425b5ba589b62fb4df55307909c77db8a9ee5ead5d3e8bfaaa27abe",
        }),
        scriptType: "type" as const,
    },
    {
        script: ccc.Script.from({
            codeHash: "0x3419a1c09eb2567f6552ee7a8ecffd64155cffe0f1796e6e61ec088d740c1356",
            hashType: "type",
            args: "0x341617eed3628cfdaee64428f551bf0195154099",
        }),
        scriptType: "lock" as const,
    },
];
export interface ScriptSubscription {
    script: ccc.Script;
    scriptType: "type" | "lock";
}
export function mintSubscriptions(walletLocks: ccc.Script[]): ScriptSubscription[] {
    return [
        ...new Map(
            [
                ...MINT_DEPLOYMENT_SCRIPTS,
                ...walletLocks.map((script) => ({ script, scriptType: "lock" as const })),
            ].map((entry) => [entry.scriptType + ":" + entry.script.hash(), entry]),
        ).values(),
    ];
}
