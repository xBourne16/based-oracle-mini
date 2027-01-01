// Fixed public messages and safe diagnostic stages. Never expose raw upstream
// exceptions: RPC errors can include signed calldata and provider URLs.
const failures = {
  request: { code: "CHAT_REQUEST", error: "The chat request could not be processed. Please try again." },
  chain: { code: "BASE_CHAIN", error: "Base network verification is temporarily unavailable. Please retry." },
  proof: { code: "BASE_PROOF", error: "Wallet signature verification is temporarily unavailable. Please retry." },
  owner: { code: "BASE_OWNER", error: "Agent ownership verification on Base is temporarily unavailable. Please retry." },
  redis: { code: "CHAT_STORE", error: "The chat security service is temporarily unavailable. Please retry." },
  profile: { code: "BASE_PROFILE", error: "The agent profile could not be read from Base. Please retry." },
  ai: { code: "AI_CONNECTION", error: "The AI provider connection failed. Please retry." },
  answer: { code: "AI_RESPONSE", error: "The AI provider returned an unreadable response. Please retry." },
} as const;

export type ChatStage = keyof typeof failures;

export function classifyChatException(stage: ChatStage, error: unknown) {
  const timeout = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
  if (stage === "ai" && timeout) {
    return { code: "AI_TIMEOUT", error: "The AI provider took too long to answer. Please retry." };
  }
  return { ...failures[stage] };
}
