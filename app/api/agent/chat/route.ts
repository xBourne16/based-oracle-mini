import { NextResponse } from "next/server";
import { baseClient, verifyProof } from "../../../lib/serverWallet";
import { parseProof } from "../../../lib/walletProof";
import { IDENTITY_REGISTRY } from "../../../lib/oracle";
import { admitChat, chatLimitsConfigured } from "../../../lib/chatLimits";

export const runtime = "nodejs";

type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};

export async function POST(request: Request) {
  const apiKey = process.env.GROQ_API_KEY;

  if (!apiKey || !chatLimitsConfigured()) {
    return NextResponse.json(
      { error: "AI backend or its security limits are not configured." },
      { status: 503 }
    );
  }

  try {
    const raw = await request.text();
    if (raw.length > 48_000) {
      return NextResponse.json({ error: "Request is too large." }, { status: 413 });
    }
    const body = JSON.parse(raw);
    const agentId = body?.agentId;
    const messages = body?.messages;
    const proof = parseProof(body?.proof);
    if (typeof agentId !== "string" || !/^\d{1,78}$/.test(agentId) || BigInt(agentId) >= (BigInt(2) ** BigInt(256)) ||
        !Array.isArray(messages) || messages.length < 1 || messages.length > 10 ||
        !messages.every((message: ChatMessage) =>
          (message?.role === "user" || message?.role === "assistant") &&
          typeof message.content === "string" && message.content.length <= 1200 && message.content.trim().length > 0
        ) || messages.at(-1)?.role !== "user" || !proof) {
      return NextResponse.json({ error: "Invalid agent request." }, { status: 400 });
    }
    const payload = { agentId, messages: messages.map(({ role, content }: ChatMessage) => ({ role, content })) };
    if (await baseClient.getChainId() !== 8453) throw new Error("Wrong verification network");
    if (!(await verifyProof(proof, "agent-chat", payload))) {
      return NextResponse.json({ error: "Wallet authorization failed." }, { status: 401 });
    }
    const owner = await baseClient.readContract({
      address: IDENTITY_REGISTRY,
      abi: [{ type: "function", name: "ownerOf", stateMutability: "view",
        inputs: [{ name: "tokenId", type: "uint256" }], outputs: [{ name: "owner", type: "address" }] }],
      functionName: "ownerOf",
      args: [BigInt(agentId)],
    });
    if (owner.toLowerCase() !== proof.address.toLowerCase()) {
      return NextResponse.json({ error: "Only the current owner may chat with this agent." }, { status: 403 });
    }
    if (!(await admitChat(proof.address, proof.nonce))) {
      return NextResponse.json({ error: "Request already used or chat limit reached. Please try later." }, { status: 429 });
    }

    const systemPrompt =
      `You are Base Oracle Agent #${agentId}, an ERC-8004 agent on Base. ` +
      "Reply in the same language as the user. Give concise, imaginative but " +
      "responsible guidance. Never promise profits, predict guaranteed financial " +
      "outcomes, or request private keys or seed phrases. Clearly label " +
      "entertainment-style prophecies as non-financial advice.";

    const response = await fetch(
      "https://api.groq.com/openai/v1/chat/completions",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: process.env.GROQ_MODEL || "llama-3.3-70b-versatile",
          messages: [{ role: "system", content: systemPrompt }, ...payload.messages],
          max_completion_tokens: 350,
          temperature: 0.8,
        }),
        signal: AbortSignal.timeout(20_000),
      }
    );

    const data = await response.json();

    if (!response.ok) {
      console.error("Groq API returned status", response.status);
      return NextResponse.json(
        {
          error:
            response.status === 429
              ? "The free AI limit is busy. Please try again shortly."
              : "The agent could not answer right now.",
        },
        { status: response.status === 429 ? 429 : 502 }
      );
    }

    const reply = String(data?.choices?.[0]?.message?.content || "").trim();

    return NextResponse.json({
      reply: reply || "The oracle is silent. Ask again.",
    });
  } catch (error) {
    console.error("Agent chat verification or upstream request failed");
    return NextResponse.json(
      { error: "The agent service is unavailable. Try again later." },
      { status: 503 }
    );
  }
}
