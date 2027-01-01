"use client";

import { useState, type FormEvent } from "react";
import { oracleDrops } from "../quotes";
import { ALIGNMENT_XP, DAILY_ACTIONS, RARITIES, type DailyAction, type ProgressSummary } from "../lib/progress";

type Props = {
  connected: boolean;
  summary: ProgressSummary;
  today: string;
  notice: string;
  storage: boolean;
  suggestedHash?: string;
  onConnect: () => void;
  onGo: (kind: DailyAction) => void;
  onRecover: (hash: string) => Promise<string>;
};
type Tab = "missions" | "collection" | "achievements";
const titleCase = (value: string) => value.charAt(0).toUpperCase() + value.slice(1).toLowerCase();

function LevelBanner({ connected, summary }: Pick<Props, "connected" | "summary">) {
  return <section className="bo-panel bo-journey-level">
    <div className="bo-journey-level-top">
      <div className="bo-level-emblem" aria-hidden="true"><span>{connected ? summary.level : "✦"}</span></div>
      <div className="bo-level-copy">
        <div className="bo-kicker">ORACLE XP · DEVICE ARCHIVE</div>
        <h2>{connected ? summary.levelName : "Begin your journey"}</h2>
        <div className="bo-level-amount">{connected ? summary.xp.toLocaleString("en-US") : "—"} <small>XP</small></div>
      </div>
      {connected && <span className="bo-pill bo-level-badge">Level {summary.level}</span>}
    </div>
    <div className="bo-level-progress">
      <div><span>{connected ? summary.nextLevel ? "Next: " + summary.nextLevel : "Maximum level reached" : "Connect your wallet to track local progress"}</span><b>{connected && summary.nextLevel ? summary.xpToNext.toLocaleString("en-US") + " XP to go" : connected ? "100%" : "—"}</b></div>
      <progress aria-label="Level progress" max={100} value={connected ? summary.levelPercent : 0}/>
    </div>
  </section>;
}

function Mission({ mark, title, description, xp, done, action, onAction }: { mark:string;title:string;description:string;xp:number;done:boolean;action?:string;onAction?:()=>void }) {
  return <article className={`bo-mission ${done ? "bo-mission-done" : ""}`}>
    <div className="bo-mission-mark" aria-hidden="true">{done ? "✓" : mark}</div>
    <div className="bo-mission-copy"><h3>{title}</h3><p>{description}</p></div>
    <div className="bo-mission-reward"><b>+{xp} XP</b>{done ? <span className="bo-mission-complete">Completed</span> : action && onAction ? <button className="bo-link" onClick={onAction}>{action} →</button> : <span>Pending</span>}</div>
  </article>;
}

function Missions({ summary, today, connected, onConnect, onGo }: Props) {
  const { oracleToday, gmToday } = summary;
  return <div className="bo-journey-columns">
    <section className="bo-panel bo-mission-panel">
      <div className="bo-journey-panel-head"><div><h2>Daily missions</h2><p>{today} · UTC day</p></div><span className="bo-pill">{connected ? summary.todayXp : "—"} / 150 XP</span></div>
      <Mission mark="✦" title="Receive a signal" description="Record a confirmed Oracle consultation." xp={DAILY_ACTIONS.oracle.xp} done={connected && oracleToday} action={connected ? "Go to Oracle" : "Connect"} onAction={connected ? () => onGo("oracle") : onConnect}/>
      <Mission mark="↗" title="Daily GM" description="Record your daily GM transaction." xp={DAILY_ACTIONS.gm.xp} done={connected && gmToday} action={connected ? "Go to GM" : "Connect"} onAction={connected ? () => onGo("gm") : onConnect}/>
      <Mission mark="◎" title="Daily alignment" description="Complete both missions on the same UTC day." xp={ALIGNMENT_XP} done={connected && oracleToday && gmToday}/>
      <p className="bo-small">XP is capped at one Oracle and one GM award per UTC day. Contract cooldowns and network gas still apply; never repeat a transaction just for XP.</p>
    </section>
    <section className="bo-panel bo-week-panel">
      <div className="bo-journey-panel-head"><div><h2>Seven-day rhythm</h2><p>Based on recorded Oracle and GM days.</p></div><span className="bo-mini-mark" aria-hidden="true">▥</span></div>
      <div className="bo-week-grid">{summary.week.map((entry, index) => <div key={entry.day} className={`bo-week-day ${index === 6 ? "bo-week-today" : ""}`} aria-label={entry.day + ": " + (entry.oracle ? "Oracle recorded" : "No Oracle") + ", " + (entry.gm ? "GM recorded" : "No GM")}><span>{entry.day.slice(8)}</span><i className={entry.oracle ? "bo-week-oracle" : ""}>✦</i><i className={entry.gm ? "bo-week-gm" : ""}>↗</i></div>)}</div>
      <div className="bo-week-legend"><span><i className="bo-week-oracle"/> Oracle</span><span><i className="bo-week-gm"/> GM</span></div>
      <div className="bo-journey-stats">
        <div><span>Current Oracle streak</span><strong>{connected ? summary.currentStreak : "—"} <small>days</small></strong></div>
        <div><span>Best Oracle streak</span><strong>{connected ? summary.bestStreak : "—"} <small>days</small></strong></div>
        <div><span>Active days</span><strong>{connected ? summary.activeDays : "—"}</strong></div>
        <div><span>Aligned days</span><strong>{connected ? summary.aligned : "—"}</strong></div>
      </div>
    </section>
  </div>;
}

function Collection({ summary, connected, onConnect, onGo }: Props) {
  const [rarity,setRarity] = useState<string>("ALL");
  const [query,setQuery] = useState("");
  const [limit,setLimit] = useState(18);
  const filtered = summary.cards.filter(card => {
    const drop = oracleDrops[card.cardId];
    return drop && (rarity === "ALL" || card.rarity === rarity) && (!query.trim() || (drop.title + " " + drop.category + " " + drop.source + " " + drop.text).toLowerCase().includes(query.trim().toLowerCase()));
  });
  const total = oracleDrops.length;
  return <section className="bo-panel bo-collection-panel">
    <div className="bo-journey-panel-head"><div><h2>Oracle collection</h2><p>Distinct V2 cards discovered in your local archive.</p></div><span className="bo-pill">{connected ? summary.cards.length : "—"} / {total}</span></div>
    <div className="bo-collection-progress"><div><span>Collection completion</span><b>{connected ? (summary.cards.length / total * 100).toFixed(1) + "%" : "—"}</b></div><progress aria-label="Collection completion" max={total} value={connected ? summary.cards.length : 0}/></div>
    <div className="bo-rarity-filters" aria-label="Filter by rarity">{["ALL",...RARITIES].map(value => <button type="button" key={value} aria-pressed={rarity === value} className={`bo-rarity-filter bo-filter-${value.toLowerCase()} ${rarity === value ? "bo-filter-active" : ""}`} onClick={() => {setRarity(value);setLimit(18);}}>{titleCase(value)} <span>{connected ? value === "ALL" ? summary.cards.length : summary.rarityCounts[value] || 0 : "—"}</span></button>)}</div>
    <label className="bo-field"><span>Search collected cards</span><input value={query} onChange={e=>{setQuery(e.target.value);setLimit(18);}} placeholder="Title, source, message…" maxLength={120}/></label>
    {filtered.length ? <div className="bo-collection-grid">{filtered.slice(0,limit).map(card => {
      const drop = oracleDrops[card.cardId];
      return <article key={card.cardId} className={`bo-collection-card bo-card-${card.rarity.toLowerCase()}`}>
        <div className="bo-collection-card-head"><span className="bo-card-index">CARD #{String(card.cardId+1).padStart(3,"0")}</span><span className="bo-card-rarity">{titleCase(card.rarity)}</span></div>
        <div className="bo-card-glyph" aria-hidden="true">✦</div><h3>{drop.title}</h3><blockquote>“{drop.text}”</blockquote>
        <p className="bo-card-source">{drop.source.replaceAll("_"," ")} · {drop.category.replaceAll("_"," ")}</p>
        <div className="bo-collection-card-foot"><span>{card.copies} {card.copies===1?"draw":"draws"} · {card.day}</span><a className="bo-link" href={"https://basescan.org/tx/"+card.hash} target="_blank" rel="noopener noreferrer">Base ↗</a></div>
      </article>;
    })}</div> : <div className="bo-feature-empty bo-collection-empty"><div className="bo-agent-emblem" aria-hidden="true">✦</div><h3>{summary.cards.length ? "No matching cards" : connected ? "Your first card awaits" : "Connect to view your collection"}</h3><p>{summary.cards.length ? "Try another rarity or search." : "Cards are discovered from confirmed Oracle consultations or recovered direct calls. No NFT is minted."}</p>{!summary.cards.length && <button className="bo-button bo-button-primary" onClick={connected ? ()=>onGo("oracle") : onConnect}>{connected?"Go to Oracle":"Connect wallet"} →</button>}</div>}
    {filtered.length > limit && <button className="bo-button bo-button-secondary bo-more-cards" onClick={()=>setLimit(previous=>previous+18)}>Show more cards</button>}
  </section>;
}

function Achievements({ summary, connected }: Props) {
  const achieved = summary.achievements.filter(item=>item.value>=item.target).length;
  return <section className="bo-panel bo-achievements-panel">
    <div className="bo-journey-panel-head"><div><h2>Achievements</h2><p>Milestones earned through the device archive.</p></div><span className="bo-pill">{connected ? achieved : "—"} / {summary.achievements.length}</span></div>
    <div className="bo-achievements-grid">{summary.achievements.map(item=>{
      const done=connected&&item.value>=item.target;
      return <article key={item.id} className={`bo-achievement ${done?"bo-achievement-done":""}`}><div className="bo-achievement-top"><span className="bo-achievement-emblem" aria-hidden="true">{item.mark}</span><span className="bo-pill bo-pill-neutral">{done?"Unlocked":"Locked"}</span></div><h3>{item.name}</h3><p>{item.description}</p><div className="bo-achievement-progress"><progress aria-label={item.name+" progress"} max={item.target} value={connected?Math.min(item.target,item.value):0}/><span>{connected?Math.min(item.target,item.value):"—"}/{item.target}</span></div></article>;
    })}</div>
  </section>;
}

function Recovery({ connected, suggestedHash, onRecover, onConnect }: Props) {
  const [hash,setHash]=useState("");
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const [error,setError]=useState("");
  const restore=async(event:FormEvent)=>{
    event.preventDefault();
    if(!connected){onConnect();return;}
    if(busy)return;
    setBusy(true);setMessage("");setError("");
    try{setMessage(await onRecover(hash));setHash("");}
    catch(err){const msg=err instanceof Error?err.message:"";setError(msg.length>0&&msg.length<=180?msg:"Could not verify this direct Base transaction. Check the hash and try again.");}
    finally{setBusy(false);}
  };
  return <section className="bo-panel bo-recovery-panel">
    <div className="bo-journey-panel-head"><div><h2>Restore an earlier transaction</h2><p>Read-only Base lookup. No new transaction or signature.</p></div><span className="bo-mini-mark" aria-hidden="true">↻</span></div>
    <p>Recover a successful direct Oracle or GM call from this wallet using its transaction hash. Batched smart-wallet transactions are not supported by this recovery method. Earlier Oracle calls use the V2 deterministic card; legacy history stays unchanged.</p>
    {connected?<form className="bo-recovery-form" onSubmit={restore}><label className="bo-field"><span>Base transaction hash</span><input placeholder="0x…" spellCheck={false} autoComplete="off" maxLength={66} value={hash} onChange={e=>{setHash(e.target.value);setMessage("");setError("");}} disabled={busy} required/></label><button className="bo-button bo-button-primary" type="submit" disabled={busy||!hash.trim()}>{busy?"Checking Base…":"Check & restore"} ↗</button></form>:<button className="bo-button bo-button-secondary" onClick={onConnect}>Connect wallet to restore</button>}
    {connected&&suggestedHash&&<button className="bo-link" disabled={busy} onClick={()=>{setHash(suggestedHash);setMessage("");setError("");}}>Use latest saved Oracle hash</button>}
    {message&&<p className="bo-alert bo-alert-success" role="status">{message}</p>}
    {error&&<p className="bo-alert bo-alert-error" role="alert">{error}</p>}
  </section>;
}

export default function OracleJourney(props:Props) {
  const [tab,setTab]=useState<Tab>("missions");
  return <div className="bo-journey">
    <LevelBanner connected={props.connected} summary={props.summary}/>
    <div className="bo-journey-disclaimer"><span aria-hidden="true">◇</span><p>XP, achievements and cards are non-transferable, device-local entertainment records. They have no monetary value, no token rewards, and are not onchain reputation. {props.storage?"Clearing browser data removes this archive.":"Storage is unavailable; new records are session-only."}</p></div>
    {props.notice&&<p className="bo-alert" role="status">{props.notice}</p>}
    <nav className="bo-journey-tabs" aria-label="Journey sections">{(["missions","collection","achievements"] as Tab[]).map(value=><button key={value} type="button" aria-current={tab===value?"page":undefined} className={tab===value?"bo-journey-tab-active":""} onClick={()=>setTab(value)}>{titleCase(value)}</button>)}</nav>
    {tab==="missions"?<Missions {...props}/>:tab==="collection"?<Collection {...props}/>:<Achievements {...props}/>}
    <Recovery key={String(props.connected)} {...props}/>
  </div>;
}
