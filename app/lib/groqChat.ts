// Groq retired Llama 3.3 70B for non-enterprise users on 2026-08-16.
// Use its documented replacement, with bounded reasoning and output.
export const DEFAULT_GROQ_MODEL = "openai/gpt-oss-120b";

export type ChatMessage = { role: "user" | "assistant"; content: string };

export function groqChatRequest(systemPrompt: string, messages: ChatMessage[], configuredModel?: string) {
  const model = configuredModel?.trim() || DEFAULT_GROQ_MODEL;
  const gptOss = model === "openai/gpt-oss-120b" || model === "openai/gpt-oss-20b";
  return {
    model,
    messages: [{ role: "system" as const, content: systemPrompt }, ...messages],
    max_completion_tokens: gptOss ? 768 : 350,
    temperature: 0.8,
    // GPT-OSS consumes completion tokens for reasoning, too. Preserve space
    // for the user-facing answer and never return reasoning to the client.
    ...(gptOss ? { reasoning_effort: "low" as const, include_reasoning: false } : {}),
  };
}

export function classifyGroqFailure(status: number) {
  if (status === 429) return { status: 429, error: "The AI usage limit is busy. Please try again later.", code: "AI_RATE_LIMIT" };
  if (status === 401) return { status: 502, error: "AI service credentials need attention. Please contact the app administrator.", code: "AI_AUTH" };
  if (status === 403 || status === 404 || status === 400 || status === 422) {
    return { status: 502, error: "The AI model or its configuration is unavailable. Please try again later.", code: "AI_MODEL" };
  }
  return { status: 502, error: "The agent could not answer right now. Please try again later.", code: "AI_UPSTREAM" };
}

export function extractGroqAnswer(data: unknown) {
  if (!data || typeof data !== "object") return null;
  const reply = (data as { choices?: { message?: { content?: unknown } }[] }).choices?.[0]?.message?.content;
  return typeof reply === "string" && reply.trim() ? reply.trim() : null;
}
