"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { getArchetype, parseAgentId, type SoulPassport } from "../lib/agentProfile";

type Props = {
  initialId: string;
  wallet?: string;
  activeAgentId?: string;
  agentBusy: boolean;
  lookup: (id: string) => Promise<SoulPassport>;
  onUse: (passport: SoulPassport) => Promise<void>;
  onForge: () => void;
};

function short(value: string) { return value.slice(0, 10) + "…" + value.slice(-6); }
function publicLink(id: string) {
  const url = new URL("/", window.location.origin);
  url.searchParams.set("passport", id);
  return url.toString();
}

export default function PassportWorkspace({ initialId, wallet, activeAgentId, agentBusy, lookup, onUse, onForge }: Props) {
  const [input, setInput] = useState(initialId);
  const [result, setResult] = useState<SoulPassport | null>(null);
  const [loading, setLoading] = useState(false);
  const [adopting, setAdopting] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [actionError, setActionError] = useState("");
  const resultRef = useRef<HTMLElement>(null);
  const sequence = useRef(0);
  const mounted = useRef(true);
  const load = useCallback(async (raw: string) => {
    const run = ++sequence.current;
    setResult(null); setStatus(""); setError(""); setActionError("");
    const id = parseAgentId(raw.trim());
    if (id === null) { setLoading(false); setError("Enter a valid non-negative numeric agent ID."); return; }
    setInput(id); setLoading(true);
    try {
      const passport = await lookup(id);
      if (sequence.current !== run || !mounted.current) return;
      setResult(passport);
      const url = new URL(window.location.href);
      url.searchParams.set("passport", id);
      window.history.replaceState(window.history.state, "", url.toString());
    } catch {
      if (sequence.current === run && mounted.current) setError("Could not verify this agent on Base. It may not exist, or the RPC may be unavailable. Check the ID and retry.");
    } finally {
      if (sequence.current === run && mounted.current) setLoading(false);
    }
  }, [lookup]);
  useEffect(() => {
    mounted.current = true;
    if (initialId) void load(initialId);
    return () => { mounted.current = false; sequence.current++; };
  }, [initialId, load]);
  useEffect(() => {
    if (result && window.matchMedia("(max-width: 710px)").matches) {
      resultRef.current?.scrollIntoView({ block: "start", behavior: "instant" });
    }
  }, [result]);
  const submit = (event: FormEvent) => { event.preventDefault(); void load(input); };
  const copyLink = async () => {
    if (!result) return;
    try { await navigator.clipboard.writeText(publicLink(result.agentId)); setStatus("Public link copied."); }
    catch { setStatus("Copy the public link from the address bar or open the link below."); }
  };
  const download = () => {
    if (!result) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(result, null, 2) + "\n"], { type: "application/json" }));
    const anchor = document.createElement("a");
    anchor.href = url; anchor.download = "based-oracle-passport-" + result.agentId + ".json";
    document.body.appendChild(anchor); anchor.click(); anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatus("Snapshot export requested.");
  };
  const adopt = async () => {
    if (!result || adopting) return;
    setAdopting(true); setStatus(""); setActionError("");
    try { await onUse(result); if (mounted.current) onForge(); }
    catch (err) { if (mounted.current) setActionError(err instanceof Error ? err.message : "Unable to select this agent."); }
    finally { if (mounted.current) setAdopting(false); }
  };
  const archetype = getArchetype(result?.profile?.archetype);
  const owns = !!wallet && result?.owner === wallet.toLowerCase();
  return <div className="bo-passport-grid">
    <section className="bo-panel bo-passport-lookup">
      <div className="bo-panel-head"><span className="bo-mini-mark" aria-hidden="true">▤</span><span className="bo-pill">Public registry</span></div>
      <h2>Verify an identity</h2>
      <p>Look up an ERC-8004 agent by ID. No wallet, signature or transaction is needed.</p>
      <form onSubmit={submit} className="bo-passport-form">
        <label className="bo-field"><span>Agent ID</span><input value={input} onChange={e => { setInput(e.target.value); setResult(null); setError(""); setStatus(""); setActionError(""); sequence.current++; setLoading(false); }} inputMode="numeric" placeholder="e.g. 42" maxLength={78} required disabled={adopting}/></label>
        <button className="bo-button bo-button-primary" disabled={loading || adopting || !input.trim()} type="submit">{loading ? "Reading Base…" : "Verify on Base"} <span aria-hidden="true">↗</span></button>
      </form>
      {activeAgentId && <button className="bo-button bo-button-secondary" disabled={loading || adopting} onClick={() => void load(activeAgentId)}>My selected agent #{activeAgentId}</button>}
      <div className="bo-inset"><b>What is verified?</b><p>The registry owner and token URI at the same block. A passport is a readable snapshot, not a new NFT, a signature, or a reputation score.</p></div>
      {error && <p className="bo-alert bo-alert-error" role="alert">{error}</p>}
    </section>
    <section ref={resultRef} className="bo-panel bo-passport-result" aria-live="polite">
      {result ? <>
        <div className="bo-passport-art">
          <div className="bo-passport-top"><span>BASED<span className="bo-brand-dot">.</span>ORACLE</span><span className="bo-passport-verified">✓ Registry read</span></div>
          <div className="bo-passport-orb" aria-hidden="true">{archetype?.mark || "◇"}</div>
          <span className="bo-kicker">SOUL PASSPORT · BASE MAINNET</span>
          <h2>{result.profile?.name || "ERC-8004 Agent #" + result.agentId}</h2>
          <p className="bo-passport-archetype">{archetype ? archetype.name + " · " + archetype.focus : "No supported archetype declared"}</p>
          <div className="bo-passport-serial"><span>AGENT ID</span><strong>#{result.agentId}</strong></div>
        </div>
        <div className="bo-passport-details">
          {result.profile?.description && <p className="bo-passport-description">{result.profile.description}</p>}
          {!result.profile && <p className="bo-small">External, unsupported or unavailable metadata is not fetched. The owner and URI hash were read from Base.</p>}
          <dl className="bo-passport-fields">
            <div><dt>Owner at verified block</dt><dd><a className="bo-link" href={"https://basescan.org/address/" + result.owner} target="_blank" rel="noopener noreferrer">{result.owner} ↗</a></dd></div>
            <div><dt>Identity registry</dt><dd><a className="bo-link" href={"https://basescan.org/address/" + result.registry} target="_blank" rel="noopener noreferrer">{result.registry} ↗</a></dd></div>
            <div><dt>Checked block</dt><dd><a className="bo-link" href={"https://basescan.org/block/" + result.blockNumber} target="_blank" rel="noopener noreferrer">{result.blockNumber} ↗</a></dd></div>
            <div><dt>Stable identity hash</dt><dd title={result.identityHash}>{short(result.identityHash)}</dd></div>
            <div><dt>Snapshot hash</dt><dd title={result.snapshotHash}>{short(result.snapshotHash)}</dd></div>
          </dl>
          <p className="bo-small">Hashes identify the record, not an issuer signature. Re-verify to see ownership changes. Metadata describes the agent; it does not prove capabilities.</p>
          <div className="bo-passport-actions"><button className="bo-button bo-button-secondary" onClick={copyLink}>Copy public link</button><button className="bo-button bo-button-secondary" onClick={download}>Export JSON ↓</button><button className="bo-button bo-button-secondary" onClick={() => void load(result.agentId)} disabled={adopting}>Refresh snapshot</button></div>
          <a className="bo-link" href={publicLink(result.agentId)} target="_blank" rel="noopener noreferrer">Open public passport ↗</a>
          {owns && <button className="bo-button bo-button-primary bo-passport-adopt" onClick={adopt} disabled={agentBusy || adopting}>{adopting ? "Rechecking ownership…" : "Use this agent in Forge"} <span aria-hidden="true">→</span></button>}
          {actionError && <p className="bo-alert bo-alert-error" role="alert">{actionError}</p>}
          {status && <p className="bo-small" role="status">{status}</p>}
        </div>
      </> : <div className="bo-feature-empty bo-passport-empty"><div className="bo-passport-orb" aria-hidden="true">▤</div><h2>{loading ? "Reading the registry…" : "An onchain identity awaits"}</h2><p>{loading ? "Checking ownership and metadata at one Base block." : "Enter an agent ID to view its verified registry snapshot, archetype and shareable passport."}</p></div>}
    </section>
  </div>;
}
