import { decodeEventLog, parseUnits, type Address, type Hash, type TransactionReceipt } from "viem";

export const USDC_BASE = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913" as const;
export const PREMIUM_RECEIVER = "0x602628CaDb00F0c466aF885b854c37984b5A8356" as const;
export const PREMIUM_AMOUNT = parseUnits("0.001", 6);
export const transferEvent = [{
  type: "event", name: "Transfer", inputs: [
    { name: "from", type: "address", indexed: true },
    { name: "to", type: "address", indexed: true },
    { name: "value", type: "uint256", indexed: false },
  ],
}] as const;

const premiumMessages = [
  "The chain does not forget. Neither should you.",
  "Your wallet is your identity. Guard it like your soul.",
  "The next cycle belongs to those who held when others fled.",
  "Consensus is not agreement — it is survival.",
  "You arrived early. That is the only edge that matters.",
  "The oracle sees what the market cannot: your conviction.",
  "Blocks pass. Diamonds remain.",
  "Not your keys, not your fate.",
  "The ones who built in silence will speak in all-time highs.",
  "Every transaction is a prayer to the network.",
] as const;

export function isPremiumPayment(receipt: TransactionReceipt, payer: Address) {
  if (receipt.status !== "success") return false;
  return receipt.logs.some((log) => {
    if (log.address.toLowerCase() !== USDC_BASE.toLowerCase()) return false;
    try {
      const { args } = decodeEventLog({ abi: transferEvent, data: log.data, topics: log.topics, strict: true });
      return args.from.toLowerCase() === payer.toLowerCase() &&
        args.to.toLowerCase() === PREMIUM_RECEIVER.toLowerCase() &&
        args.value >= PREMIUM_AMOUNT;
    } catch { return false; }
  });
}

// Claims are read-only and idempotent: one qualifying receipt grants exactly
// one fixed response to its authenticated payer; recovery never bills again.
export function premiumMessage(hash: Hash) {
  return premiumMessages[parseInt(hash.slice(-4), 16) % premiumMessages.length];
}
