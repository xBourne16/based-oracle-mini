"use client";

import { useEffect, useRef, useState, type FormEvent, type RefObject } from "react";
import { isHash } from "viem";
import type { OracleDrop } from "../lib/oracle";
import { ARCHETYPES, type ArchetypeId, type SoulPassport } from "../lib/agentProfile";
import PassportWorkspace from "./SoulPassport";
import OracleJourney from "./OracleJourney";
import SignalShare from "./SignalShare";
import { savedCard, signalPath, parseLuck } from "../lib/socialCard";
import type { DailyAction, ProgressSummary } from "../lib/progress";
import "./oracle-dashboard.css";

type Section = "oracle" | "agents" | "passport" | "journey" | "history";
type HistoryEntry = { quote: string; luckyNumber: number; txHash: string; date: string; cardId?: number };
type Agent = { id: string; hash?: string };
type Message = { role: "user" | "assistant"; content: string };

type Props = {
  wallet: {
    address?: string; basename: string | null; chainId?: number; open: boolean; busy: boolean; error: string;
    onOpen: () => void; onClose: () => void; onDisconnect: () => void;
  };
  oracle: {
    greeting: string; quote: string; drop: OracleDrop | null; lucky: number | null;
    transaction: string | null; streak: number; rank: string;
    cooldown: string | null; checking: boolean; busy: boolean; error: string;
    onConsult: () => void; onDownload: () => Promise<void>;
    cardRef: RefObject<HTMLDivElement | null>;
  };
  gm: {
    cooldown: boolean; timeLeft: string; busy: boolean;
    result: { status: "success" | "error"; hash?: string } | null;
    onSend: () => void; onDismiss: () => void;
  };
  premium: {
    busy: boolean; error: string; content: string | null; pending: string | null;
    recovering: boolean; recoveryHash: string;
    onRecovery: () => void; onHash: (hash: string) => void; onClaim: () => void;
  };
  agent: {
    created: Agent | null; name: string; description: string; archetype: ArchetypeId; onArchetype: (value: ArchetypeId) => void; busy: boolean; error: string;
    formOpen: boolean; messages: Message[]; input: string; replying: boolean; chatError: string;
    onOpen: () => void; onClose: () => void; onName: (name: string) => void;
    onDescription: (description: string) => void; onCreate: () => void;
    onInput: (input: string) => void; onSend: () => void;
  };
  passport: { lookup: (id: string) => Promise<SoulPassport>; onUseAgent: (passport: SoulPassport) => Promise<void> };
  journey: { summary: ProgressSummary; today: string; storage: boolean; notice: string; onRecover: (hash: string) => Promise<string> };
  history: HistoryEntry[];
  sound: { muted: boolean; onToggle: () => Promise<void> | void };
};

const nav: { id: Section; label: string; short: string; mark: string }[] = [
  { id: "oracle", label: "Oracle Chamber", short: "Oracle", mark: "✦" },
  { id: "agents", label: "Agent Forge", short: "Agents", mark: "◇" },
  { id: "passport", label: "Soul Passport", short: "Passport", mark: "▤" },
  { id: "journey", label: "Oracle Journey", short: "Journey", mark: "✧" },
  { id: "history", label: "Transmission History", short: "History", mark: "≡" },
];

const rarityColors: Record<string, string> = {
  COMMON: "common", RARE: "rare", EPIC: "epic", LEGENDARY: "legendary", MYTHIC: "mythic",
};

function shortHash(hash: string) {
  return `${hash.slice(0, 6)}…${hash.slice(-4)}`;
}

function ExplorerLink({ hash, children }: { hash: string | null | undefined; children: React.ReactNode }) {
  if (!hash || !isHash(hash)) return null;
  return <a className="bo-link" href={`https://basescan.org/tx/${hash}`} target="_blank" rel="noopener noreferrer">{children} <span aria-hidden="true">↗</span></a>;
}

function Brand() {
  return <div className="bo-brand"><span className="bo-brand-symbol" aria-hidden="true"><span>✦</span></span><span>BASED<span className="bo-brand-dot">.</span>ORACLE</span></div>;
}

function OracleSphere({ busy = false }: { busy?: boolean }) {
  return <div className={`bo-sphere-stage${busy ? " bo-sphere-busy" : ""}`} aria-hidden="true">
    <div className="bo-sphere-grid" />
    <div className="bo-sphere-orbit bo-sphere-orbit-outer" />
    <div className="bo-sphere-orbit bo-sphere-orbit-mid" />
    <div className="bo-sphere-orbit bo-sphere-orbit-inner" />
    <div className="bo-sphere-orbit bo-sphere-orbit-diagonal" />
    <div className="bo-sphere-glow" />
    <div className="bo-sphere"><div className="bo-sphere-highlight" /><div className="bo-sphere-core">✦</div></div>
    <div className="bo-sphere-cross bo-sphere-cross-a">+</div><div className="bo-sphere-cross bo-sphere-cross-b">+</div>
    <div className="bo-sphere-star bo-sphere-star-a">✧</div><div className="bo-sphere-star bo-sphere-star-b">✦</div>
    <div className="bo-sphere-star bo-sphere-star-c">·</div>
  </div>;
}

function Button({ children, onClick, disabled = false, secondary = false, type = "button" }: {
  children: React.ReactNode; onClick?: () => void; disabled?: boolean; secondary?: boolean; type?: "button" | "submit";
}) {
  return <button type={type} className={`bo-button ${secondary ? "bo-button-secondary" : "bo-button-primary"}`} disabled={disabled} onClick={onClick}>{children}</button>;
}

function OracleCard({ oracle, connected, onNavigate }: { oracle: Props["oracle"]; connected: boolean; onNavigate: () => void }) {
  const rarity = oracle.drop?.rarity || "";
  const shareCard = savedCard(oracle.quote, oracle.drop);
  const [downloadStatus, setDownloadStatus] = useState("");
  const download = async () => {
    setDownloadStatus("");
    try { await oracle.onDownload(); }
    catch { setDownloadStatus("Card download failed. Please try again."); }
  };
  const status = oracle.busy ? "Confirm in wallet" : oracle.checking ? "Checking availability" : oracle.cooldown ? "Next transmission" : connected ? "Ready to consult" : "Wallet not connected";
  return <section className="bo-panel bo-oracle-panel" aria-labelledby="oracle-title">
    <div className="bo-oracle-hero">
      <div className="bo-oracle-copy">
        <div className="bo-status-line"><span className={`bo-status-dot ${oracle.busy ? "bo-dot-pulse" : ""}`}/>{oracle.greeting}</div>
        <h2 id="oracle-title">Receive your<br/>{" "}<span>daily signal.</span></h2>
        <p>One confirmed Base transaction reveals a message, its rarity and your daily lucky number.</p>
        {!oracle.quote ? <div className="bo-oracle-action">
          <Button onClick={oracle.onConsult} disabled={oracle.busy || oracle.checking || Boolean(oracle.cooldown)}>
            {oracle.busy ? "Awaiting confirmation…" : oracle.checking ? "Checking Oracle…" : oracle.cooldown ? "Oracle resting" : connected ? "Consult the Oracle" : "Connect to consult"}
            <span aria-hidden="true">↗</span>
          </Button>
          <p className="bo-small">{connected ? "Base network gas applies." : "Connect your wallet to begin. No transaction is sent yet."}</p>
        </div> : <div className="bo-oracle-action">
          <span className="bo-confirmed">✓ Transmission revealed</span>
          {oracle.cooldown ? <p className="bo-small">Next consultation in <strong>{oracle.cooldown}</strong></p> : <Button onClick={oracle.onConsult} disabled={oracle.busy || oracle.checking}>{oracle.checking ? "Checking Oracle…" : "Consult again"} <span aria-hidden="true">↗</span></Button>}
        </div>}
      </div>
      <OracleSphere busy={oracle.busy}/>
      <div className="bo-hero-foot"><span><span className="bo-dot-small"/> Base Mainnet</span><span aria-live="polite">{status}{oracle.cooldown ? ` · ${oracle.cooldown}` : ""}</span></div>
    </div>
    {oracle.error && <div className="bo-alert bo-alert-error" role="alert">{oracle.error}</div>}
    {oracle.quote ? <div className="bo-reveal">
      <div className={`bo-reveal-art bo-rarity-${rarityColors[rarity] || "common"}`} ref={oracle.cardRef}>
        <div className="bo-reveal-top"><Brand/><span className="bo-rarity">{rarity || "Transmission"}</span></div>
        {oracle.drop?.title && <h3>{oracle.drop.title}</h3>}
        <blockquote>“{oracle.quote}”</blockquote>
        <div className="bo-reveal-meta"><span>{oracle.drop?.category.replaceAll("_", " ") || "ORACLE TRANSMISSION"}{oracle.drop?.source ? ` · ${oracle.drop.source.replaceAll("_", " ")}` : ""}</span><span>Lucky number <b>{oracle.lucky ?? "—"}</b></span></div>
        <div className="bo-reveal-foot"><span>BASE MAINNET</span><span>{oracle.transaction && isHash(oracle.transaction) ? shortHash(oracle.transaction) : "Saved reading"}</span></div>
      </div>
      <div className="bo-reveal-actions">
        {shareCard ? <SignalShare key={`${shareCard.id}:${oracle.transaction || ""}`} id={shareCard.id} drop={shareCard.drop} luck={parseLuck(oracle.lucky)} tx={oracle.transaction}/> : <Button secondary onClick={download}>Download saved card <span aria-hidden="true">↓</span></Button>}
        <ExplorerLink hash={oracle.transaction}>View transaction</ExplorerLink>
      </div>
      {downloadStatus && <p className="bo-alert bo-alert-error" role="alert">{downloadStatus}</p>}
    </div> : <div className="bo-oracle-summary"><div><span className="bo-summary-icon" aria-hidden="true">✦</span><span><strong>Daily ritual</strong><small>Five rarity tiers · one unique reading</small></span></div><button className="bo-link" onClick={onNavigate}>View history <span aria-hidden="true">→</span></button></div>}
  </section>;
}

function DailyGM({ gm, connected }: { gm: Props["gm"]; connected: boolean }) {
  return <section id="daily-gm" className="bo-panel bo-side-panel">
    <div className="bo-panel-head"><span className="bo-mini-mark bo-gm-mark">GM</span><span className={`bo-pill ${gm.cooldown ? "bo-pill-neutral" : ""}`}>{gm.cooldown ? "Resting" : "Daily"}</span></div>
    <h2>Daily GM</h2><p>Make your daily mark on Base.</p>
    <Button secondary disabled={gm.cooldown || gm.busy} onClick={gm.onSend}>
      {gm.busy ? "Confirming…" : gm.cooldown ? `Next GM · ${gm.timeLeft || "24h"}` : connected ? "Send GM" : "Connect for GM"} <span aria-hidden="true">↗</span>
    </Button>
    {!gm.cooldown && <p className="bo-small">Network gas applies.</p>}
    {gm.result && <div className={`bo-alert ${gm.result.status === "error" ? "bo-alert-error" : "bo-alert-success"}`} role="status">
      <div className="bo-alert-heading"><b>{gm.result.status === "success" ? "GM confirmed" : "GM not confirmed"}</b><button className="bo-close" aria-label="Dismiss GM result" onClick={gm.onDismiss}>×</button></div>
      {gm.result.status === "success" ? <ExplorerLink hash={gm.result.hash}>View transaction</ExplorerLink> : <span>Check your wallet before retrying.</span>}
    </div>}
  </section>;
}

function Premium({ premium, connected }: { premium: Props["premium"]; connected: boolean }) {
  const claim = Boolean(premium.pending || premium.recovering);
  return <section className="bo-panel bo-side-panel bo-premium">
    <div className="bo-panel-head"><span className="bo-mini-mark bo-premium-mark" aria-hidden="true">✧</span><span className="bo-pill">Optional</span></div>
    <h2>Premium Oracle</h2>
    <p>A separate, wallet-verified transmission.</p>
    {!claim && <div className="bo-price"><strong>0.001</strong><span>USDC</span></div>}
    {premium.pending && <div className="bo-alert"><b>Payment submitted</b><p>Verify the existing transfer without paying again.</p><ExplorerLink hash={premium.pending}>View payment</ExplorerLink></div>}
    {premium.recovering && !premium.pending && <label className="bo-field">
      <span>Previous Base transaction hash</span><input value={premium.recoveryHash} onChange={(e) => premium.onHash(e.target.value)} placeholder="0x…" maxLength={66} spellCheck={false} autoComplete="off"/>
    </label>}
    <Button secondary disabled={premium.busy || (premium.recovering && !premium.pending && !isHash(premium.recoveryHash.trim()))} onClick={premium.onClaim}>
      {premium.busy ? "Verifying…" : claim ? "Verify existing payment" : connected ? "Reveal premium" : "Connect for premium"} <span aria-hidden="true">↗</span>
    </Button>
    {connected && !premium.pending && <button className="bo-link bo-recover" disabled={premium.busy} onClick={premium.onRecovery}>{premium.recovering ? "Cancel recovery" : "Recover an earlier payment"}</button>}
    <p className="bo-small">{claim ? "Wallet signature required. No new transfer." : "Network gas applies to a new transfer."}</p>
    {premium.error && <p className="bo-alert bo-alert-error" role="alert">{premium.error}</p>}
    {premium.content && <blockquote className="bo-premium-quote">“{premium.content}”</blockquote>}
  </section>;
}

function AgentWorkspace({ agent, wallet, onPassport }: { agent: Props["agent"]; wallet: Props["wallet"]; onPassport: (id: string) => void }) {
  const chatRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (chatRef.current) chatRef.current.scrollTop = chatRef.current.scrollHeight;
  }, [agent.messages, agent.replying]);
  const create = (event: FormEvent) => {
    event.preventDefault();
    if (!wallet.address) wallet.onOpen();
    else agent.onCreate();
  };
  const send = (event: FormEvent) => {
    event.preventDefault();
    agent.onSend();
  };
  const showForm = !agent.created || agent.formOpen;
  return <div className="bo-agent-grid">
    <section className="bo-panel bo-agent-panel">
      <div className="bo-agent-banner"><span className="bo-agent-emblem" aria-hidden="true">◇</span><div><span className="bo-kicker">ERC-8004 · BASE</span><h2>{agent.created ? `Oracle Agent #${agent.created.id}` : "Create your Oracle"}</h2><p>{agent.created ? "The agent selected on this device for this wallet." : "Register an onchain agent identity owned by your wallet."}</p></div></div>
      {agent.created && <div className="bo-agent-record">
        <div><span className="bo-label">Agent ID</span><strong className="bo-wrap">#{agent.created.id}</strong></div>
        <div><span className="bo-label">Registration</span>{agent.created.hash ? <ExplorerLink hash={agent.created.hash}>View on Base</ExplorerLink> : <button className="bo-link" onClick={() => onPassport(agent.created!.id)}>Verify identity</button>}</div>
      </div>}
      {showForm ? <form className="bo-agent-form" onSubmit={create}>
        {agent.created && <div className="bo-form-head"><h3>Register another agent</h3><button type="button" onClick={agent.onClose} disabled={agent.busy} className="bo-link">Cancel</button></div>}
        <label className="bo-field"><span>Agent name <small>{agent.name.length}/80</small></span><input value={agent.name} onChange={e => agent.onName(e.target.value)} maxLength={80} minLength={3} required disabled={agent.busy}/></label>
        <label className="bo-field"><span>Agent description <small>{agent.description.length}/280</small></span><textarea value={agent.description} onChange={e => agent.onDescription(e.target.value)} maxLength={280} minLength={12} rows={4} required disabled={agent.busy}/></label>
        <fieldset className="bo-archetypes"><legend>Agent archetype</legend><p>Choose a personality for its AI conversations.</p><div className="bo-archetype-options">{ARCHETYPES.map(role => <label key={role.id} className={`bo-archetype-option ${agent.archetype === role.id ? "bo-archetype-selected" : ""}`}><input type="radio" name="archetype" value={role.id} checked={agent.archetype === role.id} onChange={() => agent.onArchetype(role.id)} disabled={agent.busy}/><span aria-hidden="true" className="bo-archetype-mark">{role.mark}</span><span><b>{role.name}</b><small>{role.focus}</small></span></label>)}</div></fieldset>
        <div className="bo-inset"><b>Registration on Base</b><p>Creates an ERC-8004 identity with public name, description and archetype in metadata. Network gas applies. Do not include private information.</p></div>
        {agent.error && <p role="alert" className="bo-alert bo-alert-error">{agent.error}</p>}
        <Button type="submit" disabled={agent.busy || agent.replying || agent.name.trim().length < 3 || agent.description.trim().length < 12}>{agent.busy ? "Awaiting confirmation…" : wallet.address ? "Register agent" : "Connect wallet"} <span aria-hidden="true">↗</span></Button>
      </form> : <div className="bo-agent-form"><Button onClick={() => onPassport(agent.created!.id)}>View Soul Passport <span aria-hidden="true">→</span></Button><Button secondary onClick={agent.onOpen} disabled={agent.replying}>Register another agent <span aria-hidden="true">+</span></Button></div>}
      <div className="bo-agent-recovery"><button className="bo-link" onClick={() => onPassport("")}>Already own an agent? Look up its ID ↗</button></div>
    </section>
    <section className="bo-panel bo-chat-panel">
      <div className="bo-panel-head"><span className="bo-mini-mark" aria-hidden="true">✦</span><span className="bo-pill bo-pill-neutral">{agent.created ? "Wallet authorization" : "Requires agent"}</span></div>
      <h2>Agent conversation</h2>
      {agent.created ? <>
        <div className="bo-messages" ref={chatRef} aria-live="polite">
          {agent.messages.length === 0 && <div className="bo-empty-chat"><span aria-hidden="true">◇</span><p>Ask your registered Oracle agent a question.</p></div>}
          {agent.messages.map((message, index) => <div key={index} className={`bo-message bo-message-${message.role}`}><span>{message.role === "user" ? "YOU" : "ORACLE"}</span><p>{message.content}</p></div>)}
          {agent.replying && <p className="bo-small" role="status">Waiting for wallet authorization or response…</p>}
        </div>
        <form className="bo-chat-form" onSubmit={send}>
          <label className="bo-visually-hidden" htmlFor="oracle-chat-input">Your message</label>
          <input id="oracle-chat-input" value={agent.input} onChange={e => agent.onInput(e.target.value)} placeholder="Ask your Oracle…" maxLength={1200} disabled={agent.replying || agent.busy}/>
          <button type="submit" className="bo-icon-button bo-send" aria-label="Send message" disabled={!agent.input.trim() || agent.replying || agent.busy}>↑</button>
        </form>
        {agent.chatError && <p role="alert" className="bo-alert bo-alert-error">{agent.chatError}</p>}
        <p className="bo-small">Each request requires a wallet signature. AI replies run off-chain and may be inaccurate; not financial advice.</p>
      </> : <div className="bo-feature-empty"><div className="bo-agent-emblem" aria-hidden="true">✧</div><h3>Your agent awaits.</h3><p>Register an agent to unlock the conversation workspace. No private keys or seed phrases are needed.</p></div>}
    </section>
  </div>;
}

function HistoryWorkspace({ history, connected, onConsult, onConnect }: { history: HistoryEntry[]; connected: boolean; onConsult: () => void; onConnect: () => void }) {
  const items = history.filter(item => item && typeof item.quote === "string" && typeof item.date === "string" && typeof item.txHash === "string" && isHash(item.txHash) && Number.isFinite(item.luckyNumber)).slice(0, 10);
  return <section className="bo-panel bo-history-panel">
    <div className="bo-history-heading"><div><h2>Saved transmissions</h2><p>Your latest ten consultations, stored on this device.</p></div><span className="bo-pill bo-pill-neutral">{items.length} saved</span></div>
    {items.length === 0 ? <div className="bo-feature-empty"><span className="bo-empty-icon" aria-hidden="true">≡</span><h3>{connected ? "No transmissions yet" : "Connect to see your history"}</h3><p>{connected ? "Your first confirmed consultation will appear here." : "History is associated with the connected wallet and this browser."}</p><Button onClick={connected ? onConsult : onConnect}>{connected ? "Go to Oracle" : "Connect wallet"} <span aria-hidden="true">→</span></Button></div> : <ol className="bo-history-list">
      {items.map((entry, index) => {
        const card = savedCard(entry.quote, null, entry.cardId);
        return <li key={entry.txHash + index}><span className="bo-history-icon" aria-hidden="true">✦</span><div className="bo-history-copy"><span className="bo-kicker">{entry.date}</span><p>“{entry.quote}”</p><ExplorerLink hash={entry.txHash}>{shortHash(entry.txHash)}</ExplorerLink>{card && <a className="bo-link" style={{marginLeft:12}} href={signalPath(card.id,entry.luckyNumber,entry.txHash)}>Open signal ↗</a>}</div><div className="bo-history-luck"><span>Lucky no.</span><strong>{entry.luckyNumber}</strong></div></li>;
      })}
    </ol>}
  </section>;
}

export default function OracleDashboard({ wallet, oracle, gm, premium, agent, passport, journey, history, sound }: Props) {
  const [section, setSection] = useState<Section>("oracle");
  const [passportRequest, setPassportRequest] = useState({ id: "", key: 0 });
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("passport");
    if (id !== null) { setPassportRequest({ id, key: 1 }); setSection("passport"); }
  }, []);
  const [copyStatus, setCopyStatus] = useState("");
  const walletRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const connected = Boolean(wallet.address);
  const validHistory = history.filter(item => item && typeof item.quote === "string" && typeof item.date === "string" && typeof item.txHash === "string" && isHash(item.txHash) && Number.isFinite(item.luckyNumber));
  const current = nav.find(entry => entry.id === section)!;
  const changeSection = (id: Section) => {
    setSection(id);
    wallet.onClose();
    if (id !== "passport") {
      const url = new URL(window.location.href);
      if (url.searchParams.has("passport")) { url.searchParams.delete("passport"); window.history.replaceState(window.history.state, "", url.toString()); }
    }
    if (id !== section) {
      window.scrollTo({ top: 0, behavior: "instant" });
      requestAnimationFrame(() => headingRef.current?.focus({ preventScroll: true }));
    }
  };
  const goToMission = (kind: DailyAction) => {
    changeSection("oracle");
    if (kind === "gm") requestAnimationFrame(() => requestAnimationFrame(() => document.getElementById("daily-gm")?.scrollIntoView({block:"center",behavior:"instant"})));
  };
  const openPassport = (id: string) => {
    setPassportRequest(previous => ({ id, key: previous.key + 1 }));
    changeSection("passport");
  };
  useEffect(() => {
    setCopyStatus("");
    if (!wallet.open) return;
    const outside = (event: PointerEvent) => {
      if (walletRef.current && event.target instanceof Node && !walletRef.current.contains(event.target)) wallet.onClose();
    };
    const key = (event: KeyboardEvent) => { if (event.key === "Escape") wallet.onClose(); };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", key); };
  }, [wallet.open, wallet.onClose]);
  const copyWallet = async () => {
    if (!wallet.address) return;
    try { await navigator.clipboard.writeText(wallet.address); setCopyStatus("Address copied."); }
    catch { setCopyStatus("Could not copy. Select the address above."); }
  };
  return <div className="bo-app">
    <a href="#bo-main" className="bo-skip">Skip to content</a>
    <aside className="bo-sidebar">
      <Brand/>
      <nav aria-label="Main navigation">{nav.map(item => <button type="button" key={item.id} className={`bo-nav-item ${section === item.id ? "bo-nav-active" : ""}`} aria-current={section === item.id ? "page" : undefined} onClick={() => changeSection(item.id)}><span className="bo-nav-mark" aria-hidden="true">{item.mark}</span>{item.label}{section === item.id && <span className="bo-nav-indicator"/>}</button>)}</nav>
      <div className="bo-sidebar-bottom"><div className="bo-sidebar-network"><span className="bo-base-logo" aria-hidden="true"/><div><b>Built on Base</b><small>Chain ID · 8453</small></div></div><button className="bo-sound-button" onClick={sound.onToggle} aria-pressed={!sound.muted}><span aria-hidden="true">{sound.muted ? "♪" : "♫"}</span> Sound {sound.muted ? "off" : "on"}</button></div>
    </aside>
    <div className="bo-content">
      <header className="bo-header">
        <div className="bo-header-brand"><Brand/></div>
        <div className="bo-header-location"><span className="bo-kicker">BASED ORACLE</span><span className="bo-header-slash">/</span><span>{current.label}</span></div>
        <div className="bo-header-actions">
          <button className="bo-mobile-sound bo-icon-button" aria-label={sound.muted ? "Turn sound on" : "Turn sound off"} aria-pressed={!sound.muted} onClick={sound.onToggle}>{sound.muted ? "♪" : "♫"}</button>
          <div className={`bo-network-indicator ${connected && wallet.chainId !== 8453 ? "bo-network-warning" : ""}`}><span className="bo-dot-small"/>{connected && wallet.chainId !== 8453 ? "Switch to Base" : "Base Mainnet"}</div>
          <div ref={walletRef} className="bo-wallet">
            <button className="bo-wallet-button" onClick={wallet.onOpen} disabled={wallet.busy} aria-expanded={connected ? wallet.open : undefined}><span className="bo-wallet-mark" aria-hidden="true">▰</span><span>{wallet.address ? wallet.basename || shortHash(wallet.address) : wallet.busy ? "Connecting…" : "Connect wallet"}</span>{connected && <span aria-hidden="true">⌄</span>}</button>
            {wallet.open && wallet.address && <div className="bo-wallet-popover"><div className="bo-alert-heading"><b>Connected wallet</b><button className="bo-close" onClick={wallet.onClose} aria-label="Close wallet details">×</button></div><p className="bo-wrap">{wallet.address}</p><button className="bo-button bo-button-secondary" onClick={copyWallet}>Copy address</button>{copyStatus && <p className="bo-small" role="status">{copyStatus}</p>}<button className="bo-button bo-button-secondary bo-danger-button" onClick={wallet.onDisconnect}>Disconnect</button></div>}
          </div>
        </div>
      </header>
      <main id="bo-main" className="bo-main">
        {wallet.error && <div className="bo-alert bo-alert-error" role="alert">{wallet.error}</div>}
        <div className="bo-page-heading">
          <div><span className="bo-kicker"><span className="bo-status-dot"/>{section === "oracle" ? "DAILY TRANSMISSION" : section === "agents" ? "ONCHAIN IDENTITY" : section === "passport" ? "REGISTRY VERIFICATION" : section === "journey" ? "YOUR PROGRESSION" : "YOUR RECORDS"}</span><h1 ref={headingRef} tabIndex={-1}>{current.label}<span className="bo-title-period">.</span></h1><p>{section === "oracle" ? "Discover a message. Leave your mark on Base." : section === "agents" ? "Create and talk with your wallet-owned Oracle agent." : section === "passport" ? "Inspect, verify and share an agent identity on Base." : section === "journey" ? "Build your XP, discover cards and earn personal milestones." : "Return to the messages you have already revealed."}</p></div>
          {section === "oracle" && <span className="bo-heading-network"><span className="bo-base-logo" aria-hidden="true"/> Powered by Base</span>}
        </div>
        {section === "oracle" ? <>
          <div className="bo-stats">
            <div className="bo-stat"><span className="bo-stat-icon" aria-hidden="true">↗</span><div><span>Daily streak</span><strong>{connected ? oracle.streak : "—"} <small>{connected ? (oracle.streak === 1 ? "day" : "days") : ""}</small></strong></div></div>
            <div className="bo-stat"><span className="bo-stat-icon" aria-hidden="true">◇</span><div><span>Oracle rank</span><strong className="bo-rank">{connected ? oracle.rank : "—"}</strong></div></div>
            <div className="bo-stat"><span className="bo-stat-icon" aria-hidden="true">✦</span><div><span>Lucky number</span><strong>{oracle.lucky ?? "—"}</strong></div></div>
          </div>
          <div className="bo-dashboard-grid">
            <div className="bo-primary-column"><OracleCard oracle={oracle} connected={connected} onNavigate={() => changeSection("history")}/>
              <div className="bo-panel bo-agent-shortcut bo-journey-shortcut"><span className="bo-agent-emblem" aria-hidden="true">✧</span><div><h2>Oracle Journey</h2><p>{connected ? journey.summary.xp.toLocaleString("en-US") + " local XP · " + journey.summary.cards.length + " cards · Level " + journey.summary.level : "Track daily missions, XP and collected cards."}</p></div><Button secondary onClick={() => changeSection("journey")}>View journey <span aria-hidden="true">→</span></Button></div>
              <div className="bo-panel bo-agent-shortcut"><span className="bo-agent-emblem" aria-hidden="true">◇</span><div><h2>Build your personal Oracle agent</h2><p>{agent.created ? `Return to your saved agent #${agent.created.id}.` : "Register a wallet-owned ERC-8004 agent identity."}</p></div><Button secondary onClick={() => changeSection("agents")}>Agent Forge <span aria-hidden="true">→</span></Button></div>
              {validHistory.length > 0 && <button className="bo-recent bo-panel" onClick={() => changeSection("history")}><span className="bo-mini-mark" aria-hidden="true">≡</span><span><strong>{validHistory.length} saved transmission{validHistory.length !== 1 ? "s" : ""}</strong><small>Stored on this device</small></span><span aria-hidden="true">→</span></button>}
            </div>
            <div className="bo-side-column"><DailyGM gm={gm} connected={connected}/><Premium premium={premium} connected={connected}/></div>
          </div>
        </> : section === "agents" ? <AgentWorkspace agent={agent} wallet={wallet} onPassport={openPassport}/> : section === "passport" ? <PassportWorkspace key={passportRequest.key} initialId={passportRequest.id} wallet={wallet.address} activeAgentId={agent.created?.id} agentBusy={agent.busy || agent.replying} lookup={passport.lookup} onUse={passport.onUseAgent} onForge={() => changeSection("agents")}/> : section === "journey" ? <OracleJourney key={wallet.address || "guest"} connected={connected} {...journey} suggestedHash={validHistory[0]?.txHash || (oracle.transaction && isHash(oracle.transaction) ? oracle.transaction : undefined)} onConnect={wallet.onOpen} onGo={goToMission}/> : <HistoryWorkspace history={validHistory} connected={connected} onConsult={() => changeSection("oracle")} onConnect={wallet.onOpen}/>}
        <footer className="bo-footer"><span>BASED<span className="bo-brand-dot">.</span>ORACLE</span><span>Oracle readings are entertainment, not financial advice.</span><a href="https://basescan.org/" target="_blank" rel="noopener noreferrer">Base explorer ↗</a></footer>
      </main>
    </div>
    <nav className="bo-mobile-nav" aria-label="Mobile navigation">{nav.map(item => <button key={item.id} aria-current={section === item.id ? "page" : undefined} className={section === item.id ? "bo-mobile-active" : ""} onClick={() => changeSection(item.id)}><span aria-hidden="true">{item.mark}</span>{item.short}</button>)}</nav>
  </div>;
}
