import { connectionMode, readRpcUrl } from "./connection";
import { ccc } from "@ckb-ccc/core";
import {
    JsonRpcTransformers,
    TESTNET_SCRIPTS,
    type ClientCollectableSearchKeyLike,
} from "@ckb-ccc/core/advancedBarrel";
import { logInfo, logWarn } from "../diagnostics/logs";
import { mintSubscriptions } from "./mintScripts";
import { LIGHT_CLIENT_URL } from "./config";
import { pause, deadline, chainRuntime } from "./runtime";
type Runtime = Pick<typeof chainRuntime, "start" | "syncScript" | "transaction" | "dependencies">;
/** Wallet/transaction interfaces backed exclusively by the local P2P node. */
export class LightClientCkb extends ccc.Client {
    private runtime: Runtime;
    constructor(runtime: Runtime = chainRuntime) {
        super();
        this.runtime = runtime;
        if (runtime === chainRuntime)
            chainRuntime.subscribe(() => {
                if (chainRuntime.getSnapshot().phase === "idle")
                    this.cache = new ccc.ClientCacheMemory();
            });
    }
    async prepareMintScripts(locks: ccc.Script[], signal?: AbortSignal) {
        // The concrete singleton owns the shared subscriptions and cancellation.
        if (this.runtime !== chainRuntime) return;
        await chainRuntime.waitForScripts(mintSubscriptions(locks), signal);
    }
    get url() {
        return LIGHT_CLIENT_URL;
    }
    get addressPrefix() {
        return "ckt";
    }
    async getKnownScript(script: ccc.KnownScript) {
        const value = TESTNET_SCRIPTS[script];
        if (!value) throw new Error(`No testnet deployment registered for ${script}.`);
        return ccc.ScriptInfo.from(value);
    }
    async getFeeRateStatistics() {
        return { mean: 1000n, median: 1000n };
    }
    async getTip() {
        return (await this.getTipHeader()).number;
    }
    async getTipHeader() {
        return deadline((await this.runtime.start()).getTipHeader());
    }
    async getBlockByNumber(number: ccc.NumLike): Promise<ccc.ClientBlock | undefined> {
        if (ccc.numFrom(number) === 0n)
            return deadline((await this.runtime.start()).getGenesisBlock());
        throw new Error(
            "Use verified headers and transactions; complete arbitrary blocks are unavailable through the light-client interface.",
        );
    }
    async getBlockByHash(hash: ccc.HexLike) {
        const genesis = await deadline((await this.runtime.start()).getGenesisBlock());
        if (genesis.header.hash === ccc.hexFrom(hash)) return genesis;
        throw new Error(
            "Complete non-genesis blocks are unavailable through the light-client interface.",
        );
    }
    async getHeaderByNumber(number: ccc.NumLike) {
        if (ccc.numFrom(number) === 0n)
            return (await deadline((await this.runtime.start()).getGenesisBlock())).header;
        const tip = await this.getTipHeader();
        if (tip.number === ccc.numFrom(number)) return tip;
        throw new Error("Look up non-tip headers by hash through the light client.");
    }
    async getHeaderByHash(hash: ccc.HexLike) {
        const node = await this.runtime.start();
        const known = await deadline(node.getHeader(hash));
        if (known) return known;
        for (let attempt = 0; attempt < 120; attempt++) {
            const response = await deadline(node.fetchHeader(hash));
            if (response.status === "fetched") {
                if (response.data.hash !== ccc.hexFrom(hash))
                    throw new Error("Fetched header hash mismatch.");
                return response.data;
            }
            await pause();
        }
        throw new Error("Header proof is still unavailable. Wait for peers, then retry.");
    }
    async estimateCycles(value: ccc.TransactionLike) {
        const tx = ccc.Transaction.from(value);
        logInfo("LC transaction", `Loading dependencies before cycle estimation for ${tx.hash()}…`);
        await this.runtime.dependencies(tx);
        logInfo("LC transaction", "Estimating transaction cycles…");
        const cycles = await deadline((await this.runtime.start()).estimateCycles(tx), 60_000);
        logInfo("LC transaction", `Cycle estimation complete: ${cycles}.`);
        return cycles;
    }
    async sendTransactionDry(value: ccc.TransactionLike) {
        return this.estimateCycles(value);
    }
    async sendTransactionNoCache(value: ccc.TransactionLike) {
        const tx = ccc.Transaction.from(value);
        await this.runtime.dependencies(tx);
        logInfo("LC transaction", `Adding ${tx.hash()} to the local P2P relay queue…`);
        const hash = await deadline((await this.runtime.start()).sendTransaction(tx), 60_000);
        if (hash !== tx.hash())
            throw new Error("Light client returned a different transaction hash.");
        logInfo(
            "LC transaction",
            `Local relay queue accepted ${hash}; remote acceptance is not confirmed.`,
        );
        return hash;
    }
    async fetchTransactionStatus(hash: ccc.HexLike, hint?: ccc.TransactionLike) {
        // fetchTransaction can return local pending data without requesting a proof.
        // A synchronized recipient lock indexes the mint itself if it was confirmed.
        const known = hint ? ccc.Transaction.from(hint) : undefined;
        if (known && known.hash() !== ccc.hexFrom(hash))
            throw new Error("Transaction hint hash mismatch.");
        if (known) {
            const lock =
                known.outputs.find((output) => output.type)?.lock ?? known.outputs[0]?.lock;
            if (lock) await this.runtime.syncScript(lock, "lock");
        }
        return this.runtime.transaction(hash, undefined, 0);
    }
    async getTransactionNoCache(hash: ccc.HexLike) {
        return this.runtime.transaction(hash);
    }
    async getCellLiveNoCache(pointLike: ccc.OutPointLike): Promise<ccc.Cell | undefined> {
        const point = ccc.OutPoint.from(pointLike);
        if (await this.cache.isUnusable(point)) return undefined;
        return this.getCellLiveOnChain(point);
    }
    /** Check verified script indexes, ignoring our own local pending reservations. */
    async getCellLiveOnChain(
        pointLike: ccc.OutPointLike,
        indexByOwner = false,
    ): Promise<ccc.Cell | undefined> {
        const point = ccc.OutPoint.from(pointLike);
        const response = await this.getTransactionNoCache(point.txHash);
        const output = response?.transaction.outputs[Number(point.index)];
        if (!output) return undefined;
        // A verified creation transaction alone does not prove an unspent output.
        const scriptType = output.type && !indexByOwner ? "type" : "lock";
        const script = scriptType === "type" ? output.type! : output.lock;
        const node = await this.runtime.syncScript(script, scriptType);
        let after: ccc.Hex | undefined;
        do {
            const page = await deadline(
                node.getCells(
                    { script, scriptType, scriptSearchMode: "exact", withData: true },
                    "asc",
                    100,
                    after,
                ),
            );
            const found = page.cells.find((cell) => ccc.OutPoint.from(cell.outPoint).eq(point));
            if (found) return ccc.Cell.from(found);
            if (!page.cells.length || page.lastCursor === after) return undefined;
            after = page.lastCursor as ccc.Hex;
        } while (after);
        return undefined;
    }
    async *findCells(
        key: ClientCollectableSearchKeyLike,
        order?: "asc" | "desc",
        limit = 10,
    ): AsyncGenerator<ccc.Cell> {
        // Never yield stale cached funding Cells ahead of synchronization.
        for await (const cell of this.findCellsOnChain(key, order, limit)) {
            if (!(await this.cache.isUnusable(cell.outPoint))) yield cell;
        }
    }
    async findCellsPagedNoCache(
        key: ccc.ClientIndexerSearchKeyLike,
        order?: "asc" | "desc",
        limit?: ccc.NumLike,
        after?: string,
    ): Promise<ccc.ClientFindCellsResponse> {
        if (key.scriptSearchMode && key.scriptSearchMode !== "exact")
            throw new Error("Light-client subscriptions require an exact lock or type script.");
        const node = await this.runtime.syncScript(key.script, key.scriptType);
        const result = await deadline(
            node.getCells(
                { ...key, scriptSearchMode: "exact" },
                order,
                limit,
                after as ccc.Hex | undefined,
            ),
        );
        return {
            lastCursor: result.lastCursor,
            cells: result.cells.map((cell) => ccc.Cell.from(cell)),
        };
    }
    async findTransactionsPaged(
        key: ccc.ClientIndexerSearchKeyTransactionLike & { groupByTransaction: true },
        order?: "asc" | "desc",
        limit?: ccc.NumLike,
        after?: string,
    ): Promise<ccc.ClientFindTransactionsGroupedResponse>;
    async findTransactionsPaged(
        key: ccc.ClientIndexerSearchKeyTransactionLike & { groupByTransaction?: false | null },
        order?: "asc" | "desc",
        limit?: ccc.NumLike,
        after?: string,
    ): Promise<ccc.ClientFindTransactionsResponse>;
    async findTransactionsPaged(
        key: ccc.ClientIndexerSearchKeyTransactionLike,
        order?: "asc" | "desc",
        limit?: ccc.NumLike,
        after?: string,
    ): Promise<ccc.ClientFindTransactionsResponse | ccc.ClientFindTransactionsGroupedResponse>;
    async findTransactionsPaged(
        key: ccc.ClientIndexerSearchKeyTransactionLike,
        order?: "asc" | "desc",
        limit?: ccc.NumLike,
        after?: string,
    ): Promise<ccc.ClientFindTransactionsResponse | ccc.ClientFindTransactionsGroupedResponse> {
        if (key.scriptSearchMode && key.scriptSearchMode !== "exact")
            throw new Error("Light-client subscriptions require an exact lock or type script.");
        const node = await this.runtime.syncScript(key.script, key.scriptType);
        const page = await deadline(
            node.getTransactions(
                { ...key, scriptSearchMode: "exact" },
                order,
                limit,
                after as ccc.Hex | undefined,
            ),
        );
        if (key.groupByTransaction)
            return {
                lastCursor: page.lastCursor,
                transactions: page.transactions.map((item) => ({
                    txHash: item.transaction.hash(),
                    blockNumber: item.blockNumber,
                    txIndex: item.txIndex,
                    cells:
                        "cells" in item
                            ? item.cells.map(([type, index]) => ({
                                  isInput: type === "input",
                                  cellIndex: BigInt(index),
                              }))
                            : [{ isInput: item.ioType === "input", cellIndex: item.ioIndex }],
                })),
            };
        return {
            lastCursor: page.lastCursor,
            transactions: page.transactions.flatMap((item) =>
                "cells" in item
                    ? item.cells.map(([type, index]) => ({
                          txHash: item.transaction.hash(),
                          blockNumber: item.blockNumber,
                          txIndex: item.txIndex,
                          isInput: type === "input",
                          cellIndex: BigInt(index),
                      }))
                    : [
                          {
                              txHash: item.transaction.hash(),
                              blockNumber: item.blockNumber,
                              txIndex: item.txIndex,
                              isInput: item.ioType === "input",
                              cellIndex: item.ioIndex,
                          },
                      ],
            ),
        };
    }
    async getCellsCapacity(key: ccc.ClientIndexerSearchKeyLike) {
        if (key.scriptSearchMode && key.scriptSearchMode !== "exact")
            throw new Error("Light-client subscriptions require an exact lock or type script.");
        const node = await this.runtime.syncScript(key.script, key.scriptType);
        return deadline(node.getCellsCapacity({ ...key, scriptSearchMode: "exact" }));
    }
}

/** Fast mode queries the selected full node and indexer; it does not start a local scan. */
export class RpcCkb extends ccc.ClientPublicTestnet {
    // CCC tracks unusable outpoints but not which submission reserved each one.
    private readonly reservations = new Map<ccc.Hex, ccc.Hex>();
    constructor(url = readRpcUrl()) {
        super({ url, timeout: 30000 });
    }
    async sendTransaction(...args: Parameters<ccc.Client["sendTransaction"]>) {
        const tx = ccc.Transaction.from(args[0]);
        const hash = await this.sendTransactionNoCache(tx, args[1]);
        if (hash !== tx.hash()) throw new Error("The node returned a different transaction hash.");
        for (const input of tx.inputs)
            this.reservations.set(ccc.hexFrom(input.previousOutput.toBytes()), hash);
        await this.cache.markTransactions(tx);
        return hash;
    }
    async releaseRejected(tx: ccc.Transaction, knownLive?: ccc.Cell[]) {
        const hash = tx.hash();
        await this.cache.markUnusable(tx.outputs.map((_, index) => ({ txHash: hash, index })));
        for (const { previousOutput } of tx.inputs) {
            const key = ccc.hexFrom(previousOutput.toBytes());
            if (this.reservations.get(key) !== hash) continue;
            try {
                const live = knownLive
                    ? knownLive.find((cell) => cell.outPoint.eq(previousOutput))
                    : await this.getCellLiveOnChain(previousOutput);
                // Another submission may have reserved this input during the lookup.
                if (this.reservations.get(key) !== hash) continue;
                this.reservations.delete(key);
                if (live) await this.cache.markUsable(live);
            } catch {
                logWarn(
                    "RPC",
                    "Could not verify a rejected transaction input. Check its status again to retry.",
                );
            }
        }
    }
    async getCellLiveOnChain(point: ccc.OutPointLike, _indexByOwner = false) {
        return this.getCellLiveNoCache(point, true, false);
    }
    async fetchTransactionStatus(
        hash: ccc.HexLike,
        hint?: ccc.TransactionLike,
    ): Promise<
        | ccc.ClientTransactionResponse
        | { status: "rejected"; reason?: string; transaction?: never }
        | undefined
    > {
        const known = hint && ccc.Transaction.from(hint);
        if (known && known.hash() !== ccc.hexFrom(hash))
            throw new Error("Transaction hint hash mismatch.");
        // CCC's normal transformer drops tx_status when transaction is null.
        // A node can still report a rejection and its reason in that case.
        const result = (await this.send(
            this.buildPayload("get_transaction", [ccc.hexFrom(hash)]),
        )) as Parameters<typeof JsonRpcTransformers.transactionResponseTo>[0] | null;
        if (!result) return undefined;
        const { status, reason } = result.tx_status;
        if (
            !["unknown", "pending", "proposed", "committed", "rejected", "sent"].includes(status) ||
            (reason != null && typeof reason !== "string")
        )
            throw new Error("Invalid transaction status from the testnet node.");
        if (!result.transaction) {
            if (status === "unknown") return undefined;
            if (status === "rejected") {
                if (known) await this.releaseRejected(known);
                return { status, reason };
            }
            throw new Error("Incomplete transaction response from the testnet node.");
        }
        const response = JsonRpcTransformers.transactionResponseTo(result);
        if (response?.transaction.hash() !== ccc.hexFrom(hash))
            throw new Error("The testnet node returned a different transaction.");
        if (status === "rejected") await this.releaseRejected(response.transaction);
        if (status === "committed") {
            for (const { previousOutput } of response.transaction.inputs) {
                const key = ccc.hexFrom(previousOutput.toBytes());
                if (this.reservations.get(key) === ccc.hexFrom(hash)) this.reservations.delete(key);
            }
        }
        return response;
    }
    async *findCells(
        key: ClientCollectableSearchKeyLike,
        order?: "asc" | "desc",
        limit = 10,
    ): AsyncGenerator<ccc.Cell> {
        for await (const cell of this.findCellsOnChain(key, order, limit))
            if (!(await this.cache.isUnusable(cell.outPoint))) yield cell;
    }
}
export function chainTransport(client: ccc.Client): "rpc" | "light-client" {
    return client instanceof RpcCkb ? "rpc" : "light-client";
}
let singleton: LightClientCkb | RpcCkb | undefined;
export function getChainClient(): LightClientCkb | RpcCkb {
    return (singleton ??= connectionMode() === "rpc" ? new RpcCkb() : new LightClientCkb());
}
