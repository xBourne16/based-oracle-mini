import { type Hash } from "viem";
import { oracleDrops } from "../quotes.ts";
import { selectOracleDrop } from "./oracle.ts";
import { directActivity, DAILY_ACTIONS } from "./progress.ts";
import { BUILDER_CODE_DATA_SUFFIX } from "../builderCode.ts";

export type SignalProof = { status: "verified"; block: string; day: string } | { status: "unverified" };
type Reader = {
  getChainId:()=>Promise<number>;
  getTransaction:(args:{hash:Hash})=>Promise<Parameters<typeof directActivity>[1]>;
  getTransactionReceipt:(args:{hash:Hash})=>Promise<Parameters<typeof directActivity>[2] & {blockNumber:bigint}>;
  getBlock:(args:{blockHash:Hash})=>Promise<Parameters<typeof directActivity>[3]>;
};
export async function verifySignalReference(client: Reader, id: number, hash: Hash): Promise<SignalProof> {
  const [chain, tx, receipt] = await Promise.all([client.getChainId(), client.getTransaction({hash}), client.getTransactionReceipt({hash})]);
  if (chain !== 8453) throw new Error("Wrong verification network");
  if (!oracleDrops[id] || tx.hash.toLowerCase() !== hash.toLowerCase() ||
    receipt.transactionHash.toLowerCase() !== hash.toLowerCase() || receipt.status !== "success" ||
    tx.to?.toLowerCase() !== DAILY_ACTIONS.oracle.contract.toLowerCase() ||
    selectOracleDrop(oracleDrops, tx.from, hash) !== oracleDrops[id]) return {status:"unverified"};
  const block = await client.getBlock({blockHash: receipt.blockHash});
  try {
    const entry = directActivity(tx.from, tx, receipt, block, BUILDER_CODE_DATA_SUFFIX);
    if (entry.kind !== "oracle") return {status:"unverified"};
    return {status:"verified",block:receipt.blockNumber.toString(),day:entry.day};
  } catch { return {status:"unverified"}; }
}
