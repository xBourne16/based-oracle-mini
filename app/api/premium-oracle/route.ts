import { NextRequest, NextResponse } from "next/server";
import { isHash, TransactionReceiptNotFoundError, type Hash } from "viem";
import { baseClient, verifyProof } from "../../lib/serverWallet";
import { isPremiumPayment, premiumMessage } from "../../lib/premium";
import { parseProof } from "../../lib/walletProof";

export const runtime = "nodejs";

function reply(body: object, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export async function GET() {
  // Never authorize a purchase when the RPC cannot be reached.
  try {
    if (await baseClient.getChainId() !== 8453) throw new Error("Wrong chain");
    return reply({ available: true });
  } catch { return reply({ available: false, error: "Base verification is unavailable. No payment was requested." }, 503); }
}

export async function POST(request: NextRequest) {
  try {
    const raw = await request.text();
    if (raw.length > 36_000) return reply({ error: "Request is too large." }, 413);
    const body = JSON.parse(raw);
    const hash = body?.hash;
    const proof = parseProof(body?.proof);
    if (typeof hash !== "string" || !isHash(hash) || !proof) return reply({ error: "Invalid payment claim." }, 400);
    const payload = { hash: hash.toLowerCase() as Hash };
    if (!(await verifyProof(proof, "premium-claim", payload))) return reply({ error: "Wallet authorization failed." }, 401);
    if (await baseClient.getChainId() !== 8453) throw new Error("Wrong verification network");
    const receipt = await baseClient.getTransactionReceipt({ hash: payload.hash });
    if (receipt.status !== "success") return reply({ error: "The payment transaction reverted.", code: "PAYMENT_FAILED" }, 422);
    if (!isPremiumPayment(receipt, proof.address)) {
      return reply({ error: "No qualifying USDC payment by this wallet.", code: "PAYMENT_INVALID" }, 422);
    }
    return reply({ success: true, paid: true, title: "Premium Oracle Transmission", message: premiumMessage(payload.hash), network: "Base Mainnet", hash: payload.hash });
  } catch (error) {
    if (error instanceof TransactionReceiptNotFoundError) {
      return reply({ error: "Payment is not confirmed yet. Retry the claim, not the payment." }, 409);
    }
    console.error("Premium claim verification failed");
    return reply({ error: "Verification is temporarily unavailable. Retry your existing claim." }, 503);
  }
}
