"use client";
import { useState } from "react";

export default function SignalProof({id,tx}:{id:number;tx:string}) {
  const [result,setResult]=useState<{status:string;block?:string;day?:string}>({status:"idle"});
  const verify=async()=>{
    setResult({status:"checking"});
    try {
      const response=await fetch(`/api/signal-proof/${id}?tx=${encodeURIComponent(tx)}`,{cache:"no-store"});
      const data=await response.json();
      if (response.ok && data.status==="verified") setResult(data);
      else if(response.ok && data.status==="unverified")setResult({status:"unverified"});
      else setResult({status:"unavailable"});
    } catch {setResult({status:"unavailable"});}
  };
  return <section className="signal-proof">
    <h2>Base transaction reference</h2>
    <p className="signal-hash">{tx}</p>
    <div className="signal-proof-actions">
      <a className="bo-button bo-button-secondary" target="_blank" rel="noopener noreferrer" href={`https://basescan.org/tx/${tx}`}>View on BaseScan ↗</a>
      <button className="bo-button bo-button-secondary" disabled={result.status==="checking"} onClick={verify}>{result.status==="checking"?"Checking Base…":"Verify direct call"}</button>
    </div>
    <p className="signal-muted">Checks a successful direct Oracle call and the deterministic card. Older readings and smart-account bundles may not match. The shared lucky number is not verified.</p>
    {result.status==="verified" && <p className="signal-success" role="status">✓ Confirmed direct Oracle call · matching card · block {result.block} · {result.day} UTC</p>}
    {result.status==="unverified" && <p className="signal-warning" role="status">This card could not be matched to a supported direct Oracle transaction. It remains a shared reading, not a verified proof.</p>}
    {result.status==="unavailable" && <p className="signal-warning" role="status">Base verification is temporarily unavailable. Retry or inspect the public transaction.</p>}
  </section>;
}
