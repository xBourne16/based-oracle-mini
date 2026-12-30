import { createPublicClient, http } from "viem";
import { base } from "viem/chains";
import { proofMessage, type ProofPurpose, type WalletProof } from "./walletProof";

export const baseClient = createPublicClient({
  chain: base,
  transport: http(process.env.BASE_RPC_URL || "https://mainnet.base.org", { timeout: 12_000, retryCount: 1 }),
});

export async function verifyProof(proof: WalletProof, purpose: ProofPurpose, payload: unknown) {
  return baseClient.verifyMessage({
    address: proof.address,
    message: proofMessage(purpose, proof.address, proof.issuedAt, proof.nonce, payload),
    signature: proof.signature,
  });
}
