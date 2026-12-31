import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_GROQ_MODEL, groqChatRequest, classifyGroqFailure, extractGroqAnswer, plainOracleReply } from "../app/lib/groqChat.ts";

test("Groq default uses supported GPT-OSS model and includes bounded private reasoning parameters", () => {
  const messages = [{ role: "user", content: "Hello Oracle" }];
  const request = groqChatRequest("Trusted prompt", messages);
  assert.equal(DEFAULT_GROQ_MODEL, "openai/gpt-oss-120b");
  assert.equal(request.model, DEFAULT_GROQ_MODEL);
  assert.equal(request.reasoning_effort, "low");
  assert.equal(request.include_reasoning, false);
  assert.equal(request.max_completion_tokens, 768);
  assert.deepEqual(request.messages, [{role:"system",content:"Trusted prompt"}, ...messages]);
});

test("explicit active model override is preserved without unsupported reasoning parameters", () => {
  const qwen = groqChatRequest("Prompt", [], "qwen/qwen3.8-27b");
  assert.equal(qwen.model, "qwen/qwen3.8-27b");
  assert.equal("reasoning_effort" in qwen, false);
  assert.equal("include_reasoning" in qwen, false);
  assert.equal(qwen.max_completion_tokens, 350);
  assert.equal(groqChatRequest("Prompt", [], "openai/gpt-oss-20b").include_reasoning, false);
  assert.equal(groqChatRequest("Prompt", [], " ").model, DEFAULT_GROQ_MODEL);
});

test("provider failures are safely classified without returning raw bodies", () => {
  for (const [status, code, publicStatus] of [[401,"AI_AUTH",502],[400,"AI_MODEL",502],[403,"AI_MODEL",502],[404,"AI_MODEL",502],[429,"AI_RATE_LIMIT",429],[500,"AI_UPSTREAM",502]]) {
    const failure = classifyGroqFailure(status);
    assert.equal(failure.code, code);
    assert.equal(failure.status, publicStatus);
    assert.ok(failure.error.length > 10);
  }
});

test("only a nonempty visible answer is returned", () => {
  assert.equal(extractGroqAnswer({ choices: [{ message: { content: " Hello ", reasoning: "internal" } }] }), "Hello");
  assert.equal(extractGroqAnswer({ choices: [{ message: { reasoning: "internal" } }] }), null);
  assert.equal(extractGroqAnswer({ choices: [{ message: { content: " " } }] }), null);
  assert.equal(extractGroqAnswer(null), null);
});


test("incidental provider Markdown becomes readable plain text without interpreting HTML", () => {
  const text = "## **Based Oracle**\n\n| Feature | Description |\n|---|:---:|\n| **Soul Passport** | Identity snapshot |\n\n- **XP** is local.\n<svg onload=alert(1)>";
  assert.equal(plainOracleReply(text), "Based Oracle\n\nFeature — Description\n\nSoul Passport — Identity snapshot\n\n- XP is local.\n<svg onload=alert(1)>");
  assert.equal(plainOracleReply("Simple prose with a | in it."), "Simple prose with a | in it.");
  assert.equal(extractGroqAnswer({choices:[{message:{content:"**Oracle**"}}]}), "Oracle");
});
