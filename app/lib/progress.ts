import { isAddress, isHash, toFunctionSelector, type Address, type Hash, type PublicClient } from "viem";

export const DAILY_ACTIONS = {
  oracle: { contract: "0x10d57710D44e56A76D8CC3Be57879A0131879e3b", selector: toFunctionSelector("consult()"), xp: 100 },
  gm: { contract: "0xC92919f5C886083b6473672b1e1Cef6f97860Ec7", selector: toFunctionSelector("gm()"), xp: 25 },
} as const;
export type DailyAction = keyof typeof DAILY_ACTIONS;
export const ALIGNMENT_XP = 25;
export const MAX_RECORDS = 5000;
export const RARITIES = ["COMMON", "RARE", "EPIC", "LEGENDARY", "MYTHIC"] as const;

export type ActivityRecord = { hash: Hash; kind: DailyAction; day: string; origin: "app" | "recovery" };
type ReceiptEvidence = { transactionHash: Hash; blockHash: Hash; status: "success" | "reverted"; from: Address; to: Address | null };
type BlockEvidence = { hash: Hash | null; timestamp: bigint };
type TransactionEvidence = { hash: Hash; blockHash: Hash | null; from: Address; to: Address | null; input: `0x${string}`; value: bigint };
export type CardInfo = { cardId: number; rarity: string };
export type CollectedCard = CardInfo & { hash: Hash; day: string; copies: number };

const DAY_MS = 86_400_000;
export const utcDay = (now = Date.now()) => new Date(now).toISOString().slice(0, 10);
export const shiftDay = (day: string, by: number) => utcDay(Date.parse(day + "T00:00:00Z") + by * DAY_MS);
const validDay = (day: unknown): day is string => typeof day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(day) &&
  Number.isFinite(Date.parse(day + "T00:00:00Z")) && utcDay(Date.parse(day + "T00:00:00Z")) === day;

export function activityFromReceipt(kind: DailyAction, receipt: ReceiptEvidence, block: BlockEvidence, origin: ActivityRecord["origin"] = "app"): ActivityRecord {
  if (receipt.status !== "success" || !isHash(receipt.transactionHash) || !isHash(receipt.blockHash) || block.hash?.toLowerCase() !== receipt.blockHash.toLowerCase()) {
    throw new Error("A successful receipt and matching block are required.");
  }
  const seconds = Number(block.timestamp);
  if (!Number.isSafeInteger(seconds) || seconds < 0 || seconds > 253402300799) throw new Error("Invalid Base block timestamp.");
  return { hash: receipt.transactionHash.toLowerCase() as Hash, kind, day: utcDay(seconds * 1000), origin };
}

// Strict direct-call recovery. Smart-account bundles and unrelated transfers
// cannot be proved from a top-level receipt alone; never guess their action.
export function directActivity(wallet: Address, tx: TransactionEvidence, receipt: ReceiptEvidence, block: BlockEvidence, suffix: string): ActivityRecord {
  const lower = (address: string | null) => address?.toLowerCase();
  if (!isAddress(wallet, { strict: false }) || lower(tx.from) !== lower(wallet) || lower(receipt.from) !== lower(wallet) ||
      tx.hash.toLowerCase() !== receipt.transactionHash.toLowerCase() || tx.blockHash?.toLowerCase() !== receipt.blockHash.toLowerCase() ||
      lower(tx.to) !== lower(receipt.to) || tx.value !== BigInt(0)) {
    throw new Error("Not a direct transaction from this wallet.");
  }
  const action = (Object.keys(DAILY_ACTIONS) as DailyAction[]).find(kind => {
    const rule = DAILY_ACTIONS[kind];
    return lower(tx.to) === lower(rule.contract) &&
      [rule.selector, rule.selector + suffix.slice(2)].some(input => input.toLowerCase() === tx.input.toLowerCase());
  });
  if (!action) throw new Error("This is not a supported direct Oracle or GM call.");
  return activityFromReceipt(action, receipt, block, "recovery");
}

export async function readDirectActivity(client: PublicClient, wallet: Address, hash: Hash, suffix: string) {
  if (!isHash(hash) || await client.getChainId() !== 8453) throw new Error("Base verification network is unavailable.");
  const [tx, receipt] = await Promise.all([client.getTransaction({ hash }), client.getTransactionReceipt({ hash })]);
  if (receipt.status !== "success" || tx.hash.toLowerCase() !== hash.toLowerCase() || receipt.transactionHash.toLowerCase() !== hash.toLowerCase()) {
    throw new Error("Transaction has not succeeded on Base.");
  }
  const block = await client.getBlock({ blockHash: receipt.blockHash });
  return directActivity(wallet, tx, receipt, block, suffix);
}

export function normalizeActivity(value: unknown): ActivityRecord[] {
  if (!Array.isArray(value)) return [];
  const records = new Map<string, ActivityRecord>();
  for (const item of value.slice(0, MAX_RECORDS * 2)) {
    if (!item || typeof item.hash !== "string" || !isHash(item.hash) ||
        (item.kind !== "oracle" && item.kind !== "gm") || !validDay(item.day) ||
        (item.origin !== "app" && item.origin !== "recovery")) continue;
    const hash = item.hash.toLowerCase() as Hash;
    if (!records.has(hash)) records.set(hash, { hash, kind: item.kind, day: item.day, origin: item.origin });
    if (records.size >= MAX_RECORDS) break;
  }
  return [...records.values()].sort((a,b) => b.day.localeCompare(a.day) || a.hash.localeCompare(b.hash));
}

export function addActivity(records: ActivityRecord[], entry: ActivityRecord): { records: ActivityRecord[]; added: boolean } {
  const existing = normalizeActivity(records);
  if (existing.some(item => item.hash === entry.hash.toLowerCase())) return { records: existing, added: false };
  if (existing.length >= MAX_RECORDS) throw new Error("This device's archive is full. No older records were removed.");
  const clean = normalizeActivity([entry]);
  if (clean.length !== 1) throw new Error("Invalid activity record.");
  return { records: normalizeActivity([...existing, ...clean]), added: true };
}

export const LEVELS = [
  { name: "Initiate", xp: 0 }, { name: "Listener", xp: 300 }, { name: "Seeker", xp: 900 },
  { name: "Adept", xp: 2000 }, { name: "Oracle", xp: 4000 }, { name: "Ascendant", xp: 8000 },
] as const;

export function summarizeProgress(records: ActivityRecord[], today: string, pickCard: (hash: Hash) => CardInfo) {
  const days = new Map<string, Set<DailyAction>>();
  const cards = new Map<number, CollectedCard>();
  for (const record of normalizeActivity(records)) {
    if (record.day > today) continue;
    const set = days.get(record.day) || new Set<DailyAction>();
    set.add(record.kind); days.set(record.day, set);
    if (record.kind === "oracle") {
      const card = pickCard(record.hash);
      const previous = cards.get(card.cardId);
      if (previous) previous.copies++;
      else cards.set(card.cardId, { ...card, hash: record.hash, day: record.day, copies: 1 });
    }
  }
  const aligned = [...days.values()].filter(actions => actions.has("oracle") && actions.has("gm")).length;
  const oracleDays = [...days.entries()].filter(([, actions]) => actions.has("oracle")).map(([day]) => day).sort();
  const gmDays = [...days.values()].filter(actions => actions.has("gm")).length;
  const xp = oracleDays.length * DAILY_ACTIONS.oracle.xp + gmDays * DAILY_ACTIONS.gm.xp + aligned * ALIGNMENT_XP;
  const level = LEVELS.filter(item => item.xp <= xp).length - 1;
  const next = LEVELS[level + 1];
  let bestStreak = 0, running = 0, previousDay = "";
  for (const day of oracleDays) {
    running = previousDay && shiftDay(previousDay, 1) === day ? running + 1 : 1;
    bestStreak = Math.max(bestStreak, running); previousDay = day;
  }
  const oracleSet = new Set(oracleDays);
  let currentStreak = 0;
  let head = oracleSet.has(today) ? today : shiftDay(today, -1);
  while (oracleSet.has(head)) { currentStreak++; head = shiftDay(head, -1); }
  const collected = [...cards.values()];
  const count = (rarity: string) => collected.filter(card => card.rarity === rarity).length;
  const todayActions = days.get(today);
  const achievements = [
    { id: "first", mark: "✦", name: "First Transmission", description: "Complete your first Oracle day.", value: oracleDays.length, target: 1 },
    { id: "gm", mark: "↗", name: "Dawn Caller", description: "Record a daily GM.", value: gmDays, target: 1 },
    { id: "alignment", mark: "◎", name: "Daily Alignment", description: "Oracle and GM on the same UTC day.", value: aligned, target: 1 },
    { id: "week", mark: "◇", name: "Week of Signals", description: "Seven consecutive Oracle days.", value: bestStreak, target: 7 },
    { id: "rare", mark: "✧", name: "Rarity Hunter", description: "Discover a Rare or higher card.", value: collected.filter(card => card.rarity !== "COMMON").length, target: 1 },
    { id: "mythic", mark: "✴", name: "Mythic Encounter", description: "Discover one Mythic card.", value: count("MYTHIC"), target: 1 },
    { id: "archive", mark: "▤", name: "Archivist", description: "Discover ten unique cards.", value: collected.length, target: 10 },
    { id: "ritual", mark: "⊙", name: "Thirty Dawns", description: "Record 30 Oracle days.", value: oracleDays.length, target: 30 },
  ];
  return {
    xp, level: level + 1, levelName: LEVELS[level].name, nextLevel: next?.name ?? null,
    xpToNext: next ? next.xp - xp : 0,
    levelPercent: next ? Math.round((xp - LEVELS[level].xp) / (next.xp - LEVELS[level].xp) * 100) : 100,
    oracleToday: !!todayActions?.has("oracle"), gmToday: !!todayActions?.has("gm"),
    todayXp: (todayActions?.has("oracle") ? DAILY_ACTIONS.oracle.xp : 0) + (todayActions?.has("gm") ? DAILY_ACTIONS.gm.xp : 0) + (todayActions?.size === 2 ? ALIGNMENT_XP : 0),
    activeDays: days.size, currentStreak, bestStreak, aligned, cards: collected, achievements,
    week: Array.from({length:7}, (_, i) => { const day = shiftDay(today, i-6); return { day, oracle: !!days.get(day)?.has("oracle"), gm: !!days.get(day)?.has("gm") }; }),
    rarityCounts: Object.fromEntries(RARITIES.map(rarity => [rarity, count(rarity)])),
  };
}

export type ProgressSummary = ReturnType<typeof summarizeProgress>;
