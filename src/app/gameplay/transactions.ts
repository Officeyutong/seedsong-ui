import { ccc } from "@ckb-ccc/core";
import * as spore from "@ckb-ccc/spore";
import { assembleMeltSporeAction, prepareSporeTransaction } from "@ckb-ccc/spore/advanced";
import { getChainClient, chainTransport } from "../chain/client";
import { decodeGalleryRecord, type GalleryRecord } from "../gallery/api";
import {
    CLUSTER_ID,
    CLUSTER_TYPE_HASH,
    recordData,
    requireTestnet,
    verifyRecords,
    type MintRecord,
} from "../mint/api";
import { completeMintFee } from "../mint/fee";
import {
    addPublicMintProof,
    findPublicMintCell,
    verifyPublicMintProof,
    type PublicMintProof,
} from "../mint/publicMint";
import { remix } from "./remix";

export async function prepareBurn(
    signer: ccc.Signer,
    parents: GalleryRecord[],
    progress: (s: string) => void,
) {
    const client = getChainClient();
    if (client !== signer.client)
        throw new Error("Reconnect your wallet to the selected testnet connection.");
    await requireTestnet(client);
    if (
        ![1, 2].includes(parents.length) ||
        new Set(parents.map((p) => p.sporeId)).size !== parents.length
    )
        throw new Error("Select one record to melt or two distinct records to remix.");
    const owner = await signer.getRecommendedAddressObj();
    const addresses = await signer.getAddressObjs();
    let tx = ccc.Transaction.from({});
    const scriptInfo = spore.getSporeScriptInfo(client);
    const actions = [];
    for (const record of parents) {
        progress("Checking the selected record against the synchronized wallet lock…");
        const live = await client.getCellLiveOnChain(record.outPoint, true);
        const address = addresses.find((a) => live?.cellOutput.lock.eq(a.script));
        const current = live && address && decodeGalleryRecord(live, address);
        if (
            !live ||
            !current ||
            current.sporeId !== record.sporeId ||
            current.dna !== record.dna ||
            current.capacity !== record.capacity
        )
            throw new Error("This record changed or is unavailable. Refresh the gallery.");
        const type = live.cellOutput.type;
        if (
            type?.codeHash !== scriptInfo.codeHash ||
            type.hashType !== scriptInfo.hashType ||
            !scriptInfo.cobuild
        )
            throw new Error("Unsupported Spore deployment.");
        if (await client.cache.isUnusable(live.outPoint))
            throw new Error("A pending transaction already uses this record.");
        tx.inputs.push(ccc.CellInput.from({ previousOutput: live.outPoint, ...live }));
        actions.push(assembleMeltSporeAction(live.cellOutput));
    }
    await tx.addCellDepInfos(client, scriptInfo.cellDeps);
    tx = await prepareSporeTransaction(signer, tx, actions);
    const first = tx.inputs[0].previousOutput;
    let proof: PublicMintProof | undefined;
    let child: MintRecord | undefined;
    if (parents.length === 2) {
        progress("Verifying Cluster and selecting its public mint authorization…");
        const cluster = await spore.findCluster(client, CLUSTER_ID);
        if (!cluster || cluster.cell.cellOutput.type?.hash() !== CLUSTER_TYPE_HASH)
            throw new Error("Seedsong Cluster unavailable.");
        const live = await client.getCellLiveOnChain(cluster.cell.outPoint);
        if (!live) throw new Error("The Cluster moved. Refresh and retry.");
        const lock = live.cellOutput.lock;
        if (addresses.some((a) => a.script.eq(lock)))
            throw new Error("Use a wallet separate from the public authorization address.");
        proof = addPublicMintProof(
            tx,
            await findPublicMintCell(client, lock, undefined, progress),
            lock,
        );
        const acp = await client.getKnownScript(ccc.KnownScript.AnyoneCanPay);
        await tx.addCellDepInfos(client, acp.cellDeps);
        tx.addCellDeps({ outPoint: live.outPoint, depType: "code" });
        const dna = remix(parents, first);
        const outputIndex = tx.outputs.length;
        const created = await spore.createSpore({
            signer,
            tx,
            to: owner.script,
            clusterMode: "skip",
            data: recordData(dna),
        });
        tx = created.tx;
        child = { dna, sporeId: created.id, outputIndex };
    }
    progress("Calculating the network fee and returned capacity…");
    tx = await completeMintFee(tx, signer, 1000n);
    if (!tx.inputs[0].previousOutput.eq(first))
        throw new Error("The first input changed during fee balancing.");
    if (proof) verifyPublicMintProof(tx, proof, proof.cell.cellOutput.lock);
    if (child) verifyRecords(tx, [child]);
    const expected = parents.map((p) => p.outPoint);
    if (proof) expected.push(proof.cell.outPoint);
    if (
        tx.inputs.length !== expected.length ||
        expected.some((p) => !tx.inputs.some((i) => i.previousOutput.eq(p)))
    )
        throw new Error("Unexpected funding input. The selected records must fund this operation.");
    const returned = tx.outputs.reduce((sum, out, i) => {
        if (i === proof?.outputIndex || i === child?.outputIndex) return sum;
        if (!out.lock.eq(owner.script) || out.type || tx.outputsData[i] !== "0x")
            throw new Error("Unexpected change output.");
        return sum + out.capacity;
    }, 0n);
    const released = parents.reduce((n, p) => n + p.capacity, 0n);
    const fee = released - returned - (child ? tx.outputs[child.outputIndex].capacity : 0n);
    if (
        fee !== (await tx.getInputsCapacity(client)) - tx.getOutputsCapacity() ||
        fee <= 0n ||
        fee > tx.estimateFee(2000n) ||
        returned <= 0n
    )
        throw new Error("Unexpected fee or change. Nothing has been signed.");
    return {
        signer,
        tx,
        hash: tx.hash(),
        fee,
        returned,
        released,
        child,
        recipient: owner.toString(),
        parents: parents.map((p) => p.sporeId),
    };
}
export type BurnPlan = Awaited<ReturnType<typeof prepareBurn>>;
export type BurnReceipt = {
    hash: ccc.Hex;
    signed: string;
    parents: string[];
    child?: string;
    recipient: string;
    transport?: "rpc" | "light-client";
};
export function receipts(): BurnReceipt[] {
    const isHash = (value: unknown) => typeof value === "string" && /^0x[a-f0-9]{64}$/i.test(value);
    const data: unknown = JSON.parse(localStorage.getItem("seedsong.burns.v1") ?? "[]");
    if (
        !Array.isArray(data) ||
        !data.every(
            (r) =>
                r &&
                isHash(r.hash) &&
                typeof r.signed === "string" &&
                /^0x(?:[a-f0-9]{2})+$/i.test(r.signed) &&
                typeof r.recipient === "string" &&
                Array.isArray(r.parents) &&
                r.parents.every(isHash) &&
                (r.child === undefined
                    ? r.parents.length === 1
                    : r.parents.length === 2 && isHash(r.child)),
        )
    )
        throw new Error("Invalid saved gameplay receipt format.");
    return data;
}
export async function signBurn(signer: ccc.Signer, plan: BurnPlan, current: () => boolean) {
    const client = getChainClient();
    const valid = () =>
        current() &&
        signer === plan.signer &&
        signer.client === client &&
        plan.tx.hash() === plan.hash;
    if (!valid()) throw new Error("Wallet or preview changed. Review again.");
    await requireTestnet(client);
    for (const input of plan.tx.inputs) {
        if (
            (await client.cache.isUnusable(input.previousOutput)) ||
            !(await client.getCellLiveOnChain(input.previousOutput, true))
        )
            throw new Error("An input is spent, reserved or unavailable. Refresh your records.");
    }
    if ((await signer.getRecommendedAddress()) !== plan.recipient || !valid())
        throw new Error("Wallet or preview changed. Review again.");
    // Check the existing journal before asking for an irreversible wallet action.
    receipts();
    const signed = await signer.signTransaction(plan.tx.clone());
    if (signed.hash() !== plan.hash) throw new Error("Wallet changed the reviewed transaction.");
    const receipt: BurnReceipt = {
        hash: plan.hash,
        transport: chainTransport(client),
        signed: ccc.hexFrom(signed.toBytes()),
        parents: plan.parents,
        child: plan.child?.sporeId,
        recipient: plan.recipient,
    };
    localStorage.setItem(
        "seedsong.burns.v1",
        JSON.stringify([receipt, ...receipts().filter((r) => r.hash !== plan.hash)]),
    );
    const account = valid()
        ? await signer.getRecommendedAddress().catch(() => undefined)
        : undefined;
    if (account !== plan.recipient || !valid())
        throw new Error("Signed receipt saved. Wallet changed before broadcast.");
    if ((await client.sendTransaction(signed, "passthrough")) !== receipt.hash)
        throw new Error(
            "The node returned a different transaction hash. Check the saved receipt before retrying.",
        );
    return receipt;
}
