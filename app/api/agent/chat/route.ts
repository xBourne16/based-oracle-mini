import { NextResponse } from "next/server";
import { readBoundedJson } from "../../../lib/requestBody";
import { baseClient, verifyProof } from "../../../lib/serverWallet";
import { parseProof } from "../../../lib/walletProof";
import { IDENTITY_REGISTRY } from "../../../lib/oracle";
import { admitChat, chatLimitsConfigured } from "../../../lib/chatLimits";
import { classifyGroqFailure, extractGroqAnswer, groqChatRequest, type ChatMessage } from "../../../lib/groqChat";
import { classifyChatException, type ChatStage } from "../../../lib/chatFailures";
import { agentSystemPrompt, identityReadAbi, parseAgentId, parseInlineProfile } from "../../../lib/agentProfile";

export const runtime = "nodejs";

const reply = (body: object, init: { status?: number } = {}) => NextResponse.json(body, { ...init, headers: { "Cache-Control": "no-store" } });

// Configuration readiness only; actual providers are verified during signed requests.
export async function GET() {
  const configured = Boolean(process.env.GROQ_API_KEY && chatLimitsConfigured());
  return reply({ configured }, { status: configured ? 200 : 503 });
}

export async function POST(request: Request) {
  const apiKey = process.env.GROQ_API_KEY;

  if (!apiKey || !chatLimitsConfigured()) {
    return reply(
      { error: "AI backend or its security limits are not configured." },
      { status: 503 }
    );
  }

  let stage: ChatStage = "request";
  try {
    const parsed = await readBoundedJson(request, 64_000);
    if (!parsed.ok) return reply({ error: parsed.error }, { status: parsed.status });
    const body = parsed.value as { agentId?: unknown; messages?: unknown; proof?: unknown } | null;
    const agentId = parseAgentId(body?.agentId);
    const messages = body?.messages;
    const proof = parseProof(body?.proof);
    if (agentId === null || body?.agentId !== agentId ||
        !Array.isArray(messages) || messages.length < 1 || messages.length > 10 ||
        !messages.every((message) =>
          (message?.role === "user" || message?.role === "assistant") &&
          typeof message.content === "string" && message.content.length <= 1200 && message.content.trim().length > 0
        ) || messages.at(-1)?.role !== "user" || !proof) {
      return reply({ error: "Invalid agent request." }, { status: 400 });
    }
    const payload = { agentId, messages: messages.map(({ role, content }: ChatMessage) => ({ role, content })) };
    stage = "chain";
    if (await baseClient.getChainId() !== 8453) throw new Error("Wrong verification network");
    stage = "proof";
    if (!(await verifyProof(proof, "agent-chat", payload))) {
      return reply({ error: "Wallet authorization failed." }, { status: 401 });
    }
    stage = "owner";
    const blockNumber = await baseClient.getBlockNumber({ cacheTime: 0 });
    const owner = await baseClient.readContract({
      address: IDENTITY_REGISTRY,
      abi: identityReadAbi,
      functionName: "ownerOf",
      args: [BigInt(agentId)], blockNumber,
    });
    if (owner.toLowerCase() !== proof.address.toLowerCase()) {
      return reply({ error: "Only the current owner may chat with this agent." }, { status: 403 });
    }
    stage = "redis";
    if (!(await admitChat(proof.address, proof.nonce))) {
      return reply({ error: "Request already used or chat limit reached. Please try later." }, { status: 429 });
    }

    // Resolve personality from the registry, not a client-provided prompt.
    // A legacy/external URI works with the original neutral persona.
    stage = "profile";
    const uri = await baseClient.readContract({
      address: IDENTITY_REGISTRY, abi: identityReadAbi, functionName: "tokenURI", args: [BigInt(agentId)], blockNumber,
    });
    const systemPrompt = agentSystemPrompt(agentId, parseInlineProfile(uri));

    stage = "ai";
    const response = await fetch(
      "https://api.groq.com/openai/v1/chat/completions",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(groqChatRequest(systemPrompt, payload.messages, process.env.GROQ_MODEL)),
        signal: AbortSignal.timeout(20_000),
      }
    );

    if (!response.ok) {
      const failure = classifyGroqFailure(response.status);
      // Do not log prompts, keys, wallet proofs, or raw provider bodies.
      console.error("Groq API returned status", response.status, failure.code);
      return reply({ error: failure.error, code: failure.code }, { status: failure.status });
    }

    stage = "answer";
    const answer = extractGroqAnswer(await response.json());
    if (!answer) {
      console.error("Groq API completed without a visible answer");
      return reply({ error: "The AI returned no answer. Please try a shorter question.", code: "AI_EMPTY" }, { status: 502 });
    }
    return reply({ reply: answer });
  } catch (error) {
    const failure = classifyChatException(stage, error);
    console.error("Agent chat failed", failure.code);
    return reply(failure, { status: 503 });
  }
}
