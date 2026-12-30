import { isAddress, isHex, keccak256, stringToHex, type Address, type Hex } from "viem";

export type ProofPurpose = "premium-claim" | "agent-chat";
export type WalletProof = { address: Address; issuedAt: number; nonce: string; signature: Hex };
export const PROOF_MAX_AGE_MS = 5 * 60_000;

export function proofMessage(purpose: ProofPurpose, address: Address, issuedAt: number, nonce: string, payload: unknown) {
  return [
    "Based Oracle — wallet authorization",
    "Application: mini.basedoracle.space",
    "Chain: Base (8453)",
    `Action: ${purpose}`,
    `Wallet: ${address.toLowerCase()}`,
    `Issued at: ${new Date(issuedAt).toISOString()}`,
    `Nonce: ${nonce}`,
    `Request digest: ${keccak256(stringToHex(JSON.stringify(payload)))}`,
    "This message authorizes this request only; it is not a transaction or token approval.",
  ].join("\n");
}

export function parseProof(value: unknown, now = Date.now()): WalletProof | null {
  if (!value || typeof value !== "object") return null;
  const { address, issuedAt, nonce, signature } = value as Partial<WalletProof>;
  if (
    typeof address !== "string" || !isAddress(address, { strict: false }) ||
    typeof issuedAt !== "number" || !Number.isSafeInteger(issuedAt) ||
    issuedAt > now + 30_000 || now - issuedAt > PROOF_MAX_AGE_MS ||
    typeof nonce !== "string" || !/^[a-zA-Z0-9-]{16,80}$/.test(nonce) ||
    typeof signature !== "string" || signature.length > 32_770 || !isHex(signature) || signature.length < 4
  ) return null;
  return { address, issuedAt, nonce, signature };
}
