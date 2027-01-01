"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { isHash, type Address, type PublicClient, type TransactionReceipt } from "viem";
import { BUILDER_CODE_DATA_SUFFIX } from "../builderCode";
import { oracleDrops } from "../quotes";
import { selectOracleDrop } from "../lib/oracle";
import { activityFromReceipt, addActivity, normalizeActivity, readDirectActivity, summarizeProgress, utcDay, type ActivityRecord, type DailyAction } from "../lib/progress";

type Archive = { wallet: string; records: ActivityRecord[]; storage: boolean; notice: string };
const empty = (wallet = ""): Archive => ({ wallet, records: [], storage: true, notice: "" });
const keyFor = (wallet: string) => "based_oracle_progress_v1_" + wallet.toLowerCase();

function load(wallet: string): Archive {
  if (!wallet) return empty();
  try {
    const raw = localStorage.getItem(keyFor(wallet));
    if (!raw) return empty(wallet);
    const data = JSON.parse(raw);
    if (!data || data.version !== 1 || data.wallet !== wallet || !Array.isArray(data.records)) return { ...empty(wallet), notice: "Invalid archive was ignored." };
    return { ...empty(wallet), records: normalizeActivity(data.records) };
  } catch { return { ...empty(wallet), storage: false, notice: "Browser storage is unavailable or unreadable." }; }
}

export function useOracleProgress(address: Address | undefined, client: PublicClient | undefined) {
  const wallet = address?.toLowerCase() || "";
  const active = useRef(wallet);
  active.current = wallet;
  const [archive, setArchive] = useState<Archive>(() => empty());
  const latest = useRef(archive);
  const [today, setToday] = useState(() => utcDay());
  const update = useCallback((value: Archive) => {
    if (active.current === value.wallet) { latest.current = value; setArchive(value); }
  }, []);
  useEffect(() => {
    update(load(wallet));
    const onStorage = (event: StorageEvent) => {
      if (!wallet || event.key !== keyFor(wallet)) return;
      const result = load(wallet);
      // Preserve unsaved in-memory receipts, if browser persistence failed.
      if (latest.current.wallet === wallet && !latest.current.storage) {
        result.records = normalizeActivity([...result.records, ...latest.current.records]);
      }
      update(result);
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [wallet, update]);
  useEffect(() => {
    const tick = () => setToday(utcDay());
    tick();
    const timer = setInterval(tick, 30_000);
    return () => clearInterval(timer);
  }, []);

  const save = useCallback((account: Address, entry: ActivityRecord) => {
    const scope = account.toLowerCase();
    const fresh = load(scope);
    const unsaved = latest.current.wallet === scope ? latest.current.records : [];
    const merged = normalizeActivity([...fresh.records, ...unsaved]);
    // A direct recovery can repair a previously saved local record with the same hash.
    const previous = merged.find(item => item.hash === entry.hash);
    const corrected = entry.origin === "recovery" && previous && (previous.kind !== entry.kind || previous.day !== entry.day);
    const result = addActivity(corrected ? merged.filter(item => item.hash !== entry.hash) : merged, entry);
    let storage = true;
    try {
      localStorage.setItem(keyFor(scope), JSON.stringify({ version: 1, wallet: scope, records: result.records }));
    } catch { storage = false; }
    const notice = storage ? "" : "Browser storage could not save the archive. New records are available for this session only.";
    update({ wallet: scope, records: result.records, storage, notice });
    return { added: result.added, corrected: Boolean(corrected), storage };
  }, [update]);

  const recordConfirmed = useCallback(async (account: Address, kind: DailyAction, receipt: TransactionReceipt) => {
    try {
      if (!client || await client.getChainId() !== 8453) throw new Error("Base RPC unavailable.");
      const block = await client.getBlock({ blockHash: receipt.blockHash });
      const entry = activityFromReceipt(kind, receipt, block);
      save(account, entry);
    } catch {
      const scope = account.toLowerCase();
      if (active.current === scope) {
        const current = latest.current.wallet === scope ? latest.current : load(scope);
        update({ ...current, notice: "Action confirmed, but its journey record could not be saved. Do not send another transaction for XP; direct calls can be recovered by hash." });
      }
    }
  }, [client, save, update]);

  const recover = useCallback(async (rawHash: string) => {
    if (!address || !client) throw new Error("Connect a wallet to restore its records.");
    const hash = rawHash.trim();
    if (!isHash(hash)) throw new Error("Enter a full Base transaction hash.");
    const entry = await readDirectActivity(client, address, hash, BUILDER_CODE_DATA_SUFFIX);
    if (active.current !== address.toLowerCase()) throw new Error("Wallet changed during verification. No record saved.");
    const result = save(address, entry);
    if (!result.storage) return "Base direct call checked. Archive is available for this session only.";
    if (result.corrected) return "Base direct call checked; existing local record corrected.";
    return result.added ? "Base direct call checked and added to your local journey." : "Base direct call checked. Already recorded; no duplicate XP.";
  }, [address, client, save]);

  const data = archive.wallet === wallet ? archive : empty(wallet);
  const summary = useMemo(() => summarizeProgress(data.records, today, hash => {
    // Same deterministic V2 card as the normal consultation flow.
    const drop = selectOracleDrop(oracleDrops, (address || "0x0000000000000000000000000000000000000000") as Address, hash);
    return { cardId: oracleDrops.indexOf(drop), rarity: drop.rarity };
  }), [data.records, today, address]);
  return { summary, records: data.records, today, storage: data.storage, notice: data.notice, recordConfirmed, recover };
}
