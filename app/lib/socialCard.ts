import { oracleDrops } from "../quotes.ts";
import type { OracleDrop } from "./oracle.ts";
import { isHash } from "viem";

export const SOCIAL_ORIGIN = "https://mini.basedoracle.space";
export const socialRarities = {
  COMMON: { accent: "#B7C5DB", glow: "#334155", pale: "#DCE5F2", label: "Common" },
  RARE: { accent: "#659BFF", glow: "#1643BA", pale: "#D0E1FF", label: "Rare" },
  EPIC: { accent: "#C3A0FF", glow: "#6631AA", pale: "#E9DAFF", label: "Epic" },
  LEGENDARY: { accent: "#F5C66D", glow: "#805010", pale: "#FFF0BF", label: "Legendary" },
  MYTHIC: { accent: "#F6A3D9", glow: "#882765", pale: "#FFE0F2", label: "Mythic" },
} as const;
export function rarityPalette(rarity: string) {
  return socialRarities[rarity as keyof typeof socialRarities] || socialRarities.COMMON;
}
export function cardAt(raw: string) {
  if (!/^(0|[1-9][0-9]{0,2})$/.test(raw)) return null;
  const id = Number(raw), drop = oracleDrops[id];
  return drop ? { id, drop } : null;
}
export function savedCard(quote: string, drop?: OracleDrop | null, storedId?: number) {
  const match = typeof storedId === "number" && Number.isInteger(storedId) ? oracleDrops[storedId] : undefined;
  if (match?.text === quote) return { id: storedId!, drop: match };
  if (drop) {
    const id = oracleDrops.findIndex(d => d.text === quote && d.title === drop.title && d.source === drop.source && d.rarity === drop.rarity);
    if (id >= 0) return { id, drop: oracleDrops[id] };
  }
  const matches = oracleDrops.map((d, i) => ({id:i, drop:d})).filter(d => d.drop.text === quote);
  return matches.length === 1 ? matches[0] : null;
}
export function parseLuck(value: unknown): number | null {
  if (typeof value === "number") return Number.isInteger(value) && value >= 1 && value <= 999 ? value : null;
  if (typeof value !== "string" || !/^[1-9][0-9]{0,2}$/.test(value)) return null;
  return Number(value);
}
export function parseTx(value: unknown) {
  return typeof value === "string" && isHash(value) ? value.toLowerCase() as `0x${string}` : null;
}
export function signalPath(id: number, luck?: unknown, tx?: unknown) {
  const params = new URLSearchParams();
  const number = parseLuck(luck), hash = parseTx(tx);
  if (number !== null) params.set("luck", String(number));
  if (hash) params.set("tx", hash);
  const query = params.toString();
  return `/signal/${id}${query ? "?" + query : ""}`;
}
export function signalImagePath(id: number, luck?: unknown, format: "x" | "fc" = "x") {
  const params = new URLSearchParams();
  const number = parseLuck(luck);
  if (number !== null) params.set("luck", String(number));
  if (format === "fc") params.set("format", "fc");
  const query = params.toString();
  return `/api/signal-image/${id}${query ? "?" + query : ""}`;
}
export function socialText(drop: OracleDrop, luck?: unknown) {
  const number = parseLuck(luck);
  return `✦ Signal unlocked\n${drop.title} · ${drop.rarity}\n\n“${drop.text}”\n\n${number === null ? "" : "Lucky number: " + number + " · "}Based Oracle on Base.\nWhat will the Oracle reveal to you?`;
}
export function xIntent(text: string, url: string) {
  return "https://twitter.com/intent/tweet?" + new URLSearchParams({text, url});
}
