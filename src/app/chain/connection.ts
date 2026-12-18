export type ConnectionMode = "rpc" | "light-client";
export function connectionMode(
    pathname = typeof location === "undefined" ? "/" : location.pathname,
): ConnectionMode {
    return /^\/p2p(?:\/|$)/.test(pathname) ? "light-client" : "rpc";
}
export const DEFAULT_RPC_URL = "https://testnet.ckb.dev/";
export function validateRpcUrl(input: string) {
    const url = new URL(input.trim());
    if (!["https:", "http:"].includes(url.protocol) || url.username || url.password)
        throw new Error("Enter an HTTP or HTTPS RPC endpoint without embedded credentials.");
    return url.toString();
}
export function readRpcUrl() {
    try {
        return validateRpcUrl(localStorage.getItem("seedsong.rpc") ?? DEFAULT_RPC_URL);
    } catch {
        return DEFAULT_RPC_URL;
    }
}
export function connectionLabel() {
    return connectionMode() === "rpc" ? "Fast · Testnet RPC" : "P2P · Browser light client";
}
