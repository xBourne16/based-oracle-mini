"use client";

import { useEffect, useState } from "react";
import type { OracleDrop } from "../lib/oracle";
import { parseTx, signalPath, signalImagePath, socialText, xIntent } from "../lib/socialCard";

type Props = {id:number; drop:OracleDrop; luck:number | null; tx?:string | null; showDetails?:boolean};

export default function SignalShare({id,drop,luck,tx,showDetails=true}:Props) {
  const [origin,setOrigin] = useState("");
  const [host,setHost] = useState(false);
  const [notice,setNotice] = useState("");
  useEffect(()=>{
    let active=true;
    setOrigin(window.location.origin);
    void import("@farcaster/miniapp-sdk").then(({sdk})=>sdk.isInMiniApp()).then(inHost=>{if(active)setHost(inHost);}).catch(()=>{});
    return ()=>{active=false;};
  },[]);
  const path = signalPath(id,luck,tx), url = origin ? origin + path : "";
  const text = socialText(drop,luck);
  const image = signalImagePath(id,luck);
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); setNotice("Signal link copied."); }
    catch { setNotice("Copy unavailable. Open the signal details and copy the address."); }
  };
  const cast = async () => {
    setNotice("");
    try {
      const {sdk}=await import("@farcaster/miniapp-sdk");
      await sdk.actions.composeCast({text,embeds:[url]});
    } catch {setNotice("Farcaster composer unavailable. Copy the signal link to share manually.");}
  };
  return <div className="bo-social-actions">
    <div className="bo-social-grid">
      {url ? <a className="bo-button bo-button-primary" href={xIntent(text,url)} target="_blank" rel="noopener noreferrer">Share on X <span aria-hidden="true">↗</span></a> : <button className="bo-button bo-button-primary" disabled>Share on X</button>}
      {host ? <button className="bo-button bo-button-secondary" disabled={!url} onClick={cast}>Share on Farcaster <span aria-hidden="true">↗</span></button> : url ? <a className="bo-button bo-button-secondary" href={"https://farcaster.xyz/~/compose?"+new URLSearchParams({text,"embeds[]":url})} target="_blank" rel="noopener noreferrer">Share on Farcaster <span aria-hidden="true">↗</span></a> : <button className="bo-button bo-button-secondary" disabled>Share on Farcaster</button>}
      <a className="bo-button bo-button-secondary" href={image} download={`based-oracle-signal-${id}.png`}>Download HD card <span aria-hidden="true">↓</span></a>
      <button className="bo-button bo-button-secondary" disabled={!url} onClick={copy}>Copy signal link <span aria-hidden="true">⧉</span></button>
    </div>
    {showDetails && <a className="bo-link" href={path}>Open signal details <span aria-hidden="true">↗</span></a>}
    {parseTx(tx) && <p className="bo-social-note">Sharing includes the public transaction reference. The card is an off-chain reading, not an NFT.</p>}
    {notice && <p className="bo-small" role="status">{notice}</p>}
  </div>;
}
