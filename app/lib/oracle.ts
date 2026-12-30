import { decodeEventLog, keccak256, stringToHex, type Address, type Hash, type TransactionReceipt } from "viem";

export type OracleDrop = { rarity: string; text: string; category: string; title: string; source: string };

// This is an entertainment-only deterministic draw, not unbiasable randomness.
export function selectOracleDrop<T extends OracleDrop>(drops: readonly T[], address: Address, hash: Hash): T {
  if (!drops.length) throw new Error("Oracle collection is empty");
  const seed = `based-oracle:draw:v1:${address.toLowerCase()}:${hash.toLowerCase()}`;
  const roll = Number(BigInt(keccak256(stringToHex(seed + ":rarity"))) % BigInt(100));
  const rarity = roll < 45 ? "COMMON" : roll < 75 ? "RARE" : roll < 90 ? "EPIC" : roll < 98 ? "LEGENDARY" : "MYTHIC";
  const matching = drops.filter((drop) => drop.rarity === rarity);
  const pool = matching.length ? matching : drops;
  const index = Number(BigInt(keccak256(stringToHex(seed + ":card"))) % BigInt(pool.length));
  return pool[index];
}

export function requireSuccess<T extends { status: "success" | "reverted" }>(receipt: T): T {
  if (receipt.status !== "success") throw new Error("Transaction reverted on Base.");
  return receipt;
}

export const IDENTITY_REGISTRY = "0x8004A169FB4a3325136EB29fA0ceB6D2e539a432" as const;
export const registeredEvent = [{
  type: "event", name: "Registered", inputs: [
    { name: "agentId", type: "uint256", indexed: true },
    { name: "agentURI", type: "string", indexed: false },
    { name: "owner", type: "address", indexed: true },
  ],
}] as const;

export function registeredAgentId(receipt: TransactionReceipt, owner: Address): string {
  requireSuccess(receipt);
  for (const log of receipt.logs) {
    if (log.address.toLowerCase() !== IDENTITY_REGISTRY.toLowerCase()) continue;
    try {
      const event = decodeEventLog({ abi: registeredEvent, data: log.data, topics: log.topics, strict: true });
      if (event.args.owner.toLowerCase() === owner.toLowerCase()) return event.args.agentId.toString();
    } catch { /* Ignore unrelated registry events. */ }
  }
  throw new Error("The confirmed transaction did not contain a matching ERC-8004 registration.");
}
