import { NextResponse } from "next/server";
import { baseClient, verifyProof } from "../../../lib/serverWallet";
import { parseProof } from "../../../lib/walletProof";
import { IDENTITY_REGISTRY } from "../../../lib/oracle";
import { admitChat, chatLimitsConfigured } from "../../../lib/chatLimits";
import { agentSystemPrompt, identityReadAbi, parseAgentId, parseInlineProfile } from "../../../lib/agentProfile";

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
    const agentId = parseAgentId(body?.agentId);
    const messages = body?.messages;
    const proof = parseProof(body?.proof);
    if (agentId === null || body.agentId !== agentId ||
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
    const blockNumber = await baseClient.getBlockNumber({ cacheTime: 0 });
    const owner = await baseClient.readContract({
      address: IDENTITY_REGISTRY,
      abi: identityReadAbi,
      functionName: "ownerOf",
      args: [BigInt(agentId)], blockNumber,
    });
    if (owner.toLowerCase() !== proof.address.toLowerCase()) {
      return NextResponse.json({ error: "Only the current owner may chat with this agent." }, { status: 403 });
    }
    if (!(await admitChat(proof.address, proof.nonce))) {
      return NextResponse.json({ error: "Request already used or chat limit reached. Please try later." }, { status: 429 });
    }

    // Resolve personality from the registry, not a client-provided prompt.
    // A legacy/external URI works with the original neutral persona.
    const uri = await baseClient.readContract({
      address: IDENTITY_REGISTRY, abi: identityReadAbi, functionName: "tokenURI", args: [BigInt(agentId)], blockNumber,
    });
    const systemPrompt = agentSystemPrompt(agentId, parseInlineProfile(uri));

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
