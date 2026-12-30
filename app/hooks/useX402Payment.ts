// Legacy filename kept for compatibility. This is a direct Base USDC transfer,
// NOT a facilitator-based x402 implementation.
import { useWriteContract } from "wagmi";
import { base } from "wagmi/chains";
import { BUILDER_CODE_DATA_SUFFIX } from "../builderCode";
import { USDC_BASE, PREMIUM_RECEIVER, PREMIUM_AMOUNT } from "../lib/premium";

export function useX402Payment() {
  const { writeContractAsync } = useWriteContract();

  // Return immediately so the caller records the hash before waiting/claiming.
  const pay = () => writeContractAsync({
    chainId: base.id,
    address: USDC_BASE,
    abi: [{
      name: "transfer", type: "function", stateMutability: "nonpayable",
      inputs: [{ name: "to", type: "address" }, { name: "amount", type: "uint256" }],
      outputs: [{ type: "bool" }],
    }],
    functionName: "transfer",
    args: [PREMIUM_RECEIVER, PREMIUM_AMOUNT],
    dataSuffix: BUILDER_CODE_DATA_SUFFIX,
  });

  return { pay };
}
