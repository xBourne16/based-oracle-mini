import { createPublicClient, http } from "viem";
import { base } from "viem/chains";
import { proofMessage, type ProofPurpose, type WalletProof } from "./walletProof";

const configuredRpc = process.env.BASE_RPC_URL?.trim();
const primaryRpc = configuredRpc || "https://mainnet.base.org";

export const baseClient = createPublicClient({
  chain: base,
  transport: http(primaryRpc, { timeout: 12_000, retryCount: 1 }),
});

// Independent providers are used only for public registry data, never for
// signatures, prompts, Redis credentials or transaction submission. Operators
// with a dedicated custom RPC can opt into a separate fallback explicitly.
const backupRpc = process.env.BASE_RPC_FALLBACK_URL?.trim() ||
  (configuredRpc ? undefined : "https://base-rpc.publicnode.com");
const registryRpcUrls = [...new Set([primaryRpc, ...(backupRpc ? [backupRpc] : [])])];
export const chatRegistryClients = registryRpcUrls.map(url => createPublicClient({
  chain: base,
  transport: http(url, { timeout: 7000, retryCount: 0 }),
}));

export async function verifyProof(proof: WalletProof, purpose: ProofPurpose, payload: unknown) {
  return baseClient.verifyMessage({
    address: proof.address,
    message: proofMessage(purpose, proof.address, proof.issuedAt, proof.nonce, payload),
    signature: proof.signature,
  });
}
