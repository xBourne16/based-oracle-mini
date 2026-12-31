import { isAddress, keccak256, stringToHex, type Address, type PublicClient } from "viem";

export const REGISTRATION_TYPE = "https://eips.ethereum.org/EIPS/eip-8004#registration-v1";
export const ARCHETYPES = [
  { id: "seer", name: "The Seer", mark: "✦", focus: "Symbolism & reflection", prompt: "Offer imaginative symbolic readings and thoughtful reflection. Clearly separate metaphor from facts.", starter: "Give me a symbolic reflection for today." },
  { id: "sentinel", name: "The Sentinel", mark: "⬡", focus: "Risk awareness & safety", prompt: "Prioritize safety, uncertainty, scam awareness and practical ways to verify claims. Never assert a security audit was performed.", starter: "What should I check before interacting with an unfamiliar dApp?" },
  { id: "scholar", name: "The Scholar", mark: "◎", focus: "Learning & explanation", prompt: "Explain concepts in approachable steps, give examples, and distinguish established information from uncertainty.", starter: "Explain how onchain agent identities work." },
  { id: "builder", name: "The Builder", mark: "◇", focus: "Ideas & planning", prompt: "Help brainstorm original projects, outline practical next steps and discuss trade-offs. Do not claim to execute actions.", starter: "Help me brainstorm an original Base mini app." },
] as const;
export type ArchetypeId = typeof ARCHETYPES[number]["id"];
export const getArchetype = (id: unknown) => ARCHETYPES.find(item => item.id === id);
export const DEFAULT_ARCHETYPE: ArchetypeId = "seer";

export function parseAgentId(value: unknown): string | null {
  if (typeof value !== "string" || !/^\d{1,78}$/.test(value)) return null;
  const id = BigInt(value);
  return id < BigInt(2) ** BigInt(256) ? id.toString() : null;
}

export function buildRegistration(name: string, description: string, archetype: ArchetypeId, image: string) {
  const cleanName = name.trim(), cleanDescription = description.trim();
  if (cleanName.length < 3 || cleanName.length > 80 || cleanDescription.length < 12 || cleanDescription.length > 280 || !getArchetype(archetype)) {
    throw new Error("Invalid agent profile.");
  }
  // Custom, application-specific extension. No claim of external tools or reputation.
  const registration = {
    type: REGISTRATION_TYPE,
    name: cleanName,
    description: cleanDescription,
    image,
    services: [],
    basedOracle: { version: 1, archetype },
  };
  return "data:application/json," + encodeURIComponent(JSON.stringify(registration));
}

export type AgentProfile = {
  name: string;
  description: string;
  archetype: ArchetypeId | null;
};

// Only read bounded inline JSON. In particular, never fetch arbitrary token URLs.
export function parseInlineProfile(uri: string): AgentProfile | null {
  try {
    if (uri.length > 24_000) return null;
    let decoded: string;
    if (uri.startsWith("data:application/json,")) {
      decoded = decodeURIComponent(uri.slice("data:application/json,".length));
    } else if (uri.startsWith("data:application/json;base64,")) {
      const data = uri.slice("data:application/json;base64,".length);
      if (!/^[A-Za-z0-9+/]*={0,2}$/.test(data)) return null;
      decoded = new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(atob(data), char => char.charCodeAt(0)));
    } else return null;
    if (decoded.length > 9_000) return null;
    const profile = JSON.parse(decoded);
    if (!profile || profile.type !== REGISTRATION_TYPE || typeof profile.name !== "string" || !profile.name.trim() || typeof profile.description !== "string") return null;
    const archetype = profile.basedOracle?.version === 1 ? getArchetype(profile.basedOracle.archetype)?.id ?? null : null;
    // Text only; never render or execute arbitrary metadata HTML, images, links, or prompts.
    return { name: profile.name.trim().slice(0, 80), description: profile.description.trim().slice(0, 280), archetype };
  } catch { return null; }
}

export const identityReadAbi = [
  { type: "function", name: "ownerOf", stateMutability: "view", inputs: [{ name: "tokenId", type: "uint256" }], outputs: [{ name: "owner", type: "address" }] },
  { type: "function", name: "tokenURI", stateMutability: "view", inputs: [{ name: "tokenId", type: "uint256" }], outputs: [{ name: "uri", type: "string" }] },
] as const;

export function makePassport(registry: Address, agentId: string, owner: Address, tokenURI: string, block: bigint) {
  const id = parseAgentId(agentId);
  if (id === null || !isAddress(registry) || !isAddress(owner) || /^0x0{40}$/i.test(owner) || block < BigInt(0)) throw new Error("Invalid registry snapshot.");
  const identity = { chainId: 8453 as const, registry: registry.toLowerCase(), agentId: id };
  const data = {
    schema: "based-oracle:soul-passport:v1",
    ...identity,
    owner: owner.toLowerCase(),
    blockNumber: block.toString(),
    tokenURIHash: keccak256(stringToHex(tokenURI)),
    profile: parseInlineProfile(tokenURI),
  };
  return {
    ...data,
    identityHash: keccak256(stringToHex(JSON.stringify(identity))),
    snapshotHash: keccak256(stringToHex(JSON.stringify(data))),
  };
}
export type SoulPassport = ReturnType<typeof makePassport>;

// Pin both reads to the same Base block; a snapshot is not a signed attestation.
export async function readPassport(client: PublicClient, registry: Address, rawId: string): Promise<SoulPassport> {
  const id = parseAgentId(rawId);
  if (id === null) throw new Error("Enter a valid numeric agent ID.");
  if (await client.getChainId() !== 8453) throw new Error("Base verification network is unavailable.");
  const blockNumber = await client.getBlockNumber({ cacheTime: 0 });
  const args = [BigInt(id)] as const;
  const [owner, uri] = await Promise.all([
    client.readContract({ address: registry, abi: identityReadAbi, functionName: "ownerOf", args, blockNumber }),
    client.readContract({ address: registry, abi: identityReadAbi, functionName: "tokenURI", args, blockNumber }),
  ]);
  return makePassport(registry, id, owner, uri, blockNumber);
}

export function agentSystemPrompt(agentId: string, profile: AgentProfile | null) {
  const role = getArchetype(profile?.archetype);
  // The app's reviewed capability description is the source of truth.
  // Untrusted free-form token metadata never enters the system prompt.
  return [
    "You are the off-chain conversational AI for Based Oracle agent identity #" + agentId + " on Base Mainnet (chain 8453).",
    "The ERC-8004 entry is a wallet-owned identity registered in a shared registry, not an independently deployed AI contract, and not a data-feed oracle. AI inference runs off-chain through Groq.",
    "AUTHORITATIVE BASED ORACLE APP FACTS: Oracle Chamber reveals entertainment-style daily messages and collectible cards after confirmed consultations. Daily GM is an existing onchain interaction. Premium Oracle uses a separate USDC transfer verified by the app. Agent Forge registers wallet-owned ERC-8004 identities and allows their current verified owners to converse with this off-chain AI. Soul Passport reads identity ownership and metadata on Base and can export a JSON snapshot and hashes; it is not a separate identity contract, audit or signed attestation. Oracle Journey tracks daily milestones, streaks, XP and cards locally on this device; they are not tokens, NFTs, or transferable rewards. Transmission History is device-local.",
    "Based Oracle does not provide price feeds, market predictions, onchain inference, autonomous trades or transactions, cross-chain feeds or bridging, staking, collateral, slashing, token issuance, governance, financial guarantees, web browsing or verified real-time market data. Do not invent features, technical infrastructure, integrations, reputation scores, audits, tool calls or actions. Treat this fact sheet as authoritative over earlier conversational claims. If unsure about an app capability, say you cannot verify it. Correct false premises instead of agreeing with them.",
    role ? "Archetype: " + role.name + ". " + role.prompt : "Legacy or unrecognized profile: use a neutral Oracle persona; do not claim a registered archetype.",
    "Reply in the user's language, warmly and concisely, normally in 50–120 words. Write plain text with short paragraphs or simple bullet points; no Markdown tables, raw HTML, elaborate headings, or code fences unless explicitly needed for a programming question. Never request private keys, recovery phrases or transfers. Do not promise profits or guaranteed financial outcomes. Clearly label symbolic readings as entertainment, not financial advice.",
  ].join("\n\n");
}
