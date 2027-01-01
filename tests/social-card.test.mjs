import test from "node:test";
import assert from "node:assert/strict";
import { oracleDrops } from "../app/quotes.ts";
import { cardAt, savedCard, parseLuck, parseTx, signalPath, signalImagePath, socialText, xIntent, rarityPalette } from "../app/lib/socialCard.ts";
import { selectOracleDrop } from "../app/lib/oracle.ts";
import { verifySignalReference } from "../app/lib/signalProof.ts";
import { DAILY_ACTIONS } from "../app/lib/progress.ts";
import { BUILDER_CODE_DATA_SUFFIX } from "../app/builderCode.ts";
const hash = "0xbc4dfad5e9b2b402a498604923844c6f8af3b2482ca8b39345da2697632de0da";
const from = "0x602628cadb00f0c466af885b854c37984b5a8356";
const blockHash = "0x"+"1".repeat(64);
test("every existing card has a stable bounded link and short share text",()=>{
  assert.equal(oracleDrops.length,374);
  for(const [id,drop] of oracleDrops.entries()){
    assert.equal(cardAt(String(id)).drop,drop);
    assert.equal(savedCard(drop.text,drop).id,id);
    assert.equal(savedCard(drop.text,null,id).id,id);
    const text=socialText(drop,999), url="https://mini.basedoracle.space"+signalPath(id,999,hash);
    assert.ok(Array.from(text).reduce((n,c)=>n+(c.codePointAt(0)>0x10ff?2:1),0)+24<=280);
    const intent=new URL(xIntent(text,url));
    assert.equal(intent.searchParams.get("text"),text);
    assert.equal(intent.searchParams.get("url"),url);
    assert.match(rarityPalette(drop.rarity).accent,/^#[0-9A-F]{6}$/);
  }
});
test("reject malformed IDs, luck, tx and ambiguous history without guessing",()=>{
  for(const id of ["-1","000","374","a","0.0","1e2","9999"]) assert.equal(cardAt(id),null);
  for(const luck of ["000","0","1000","2.5","<script>",["1"],-1,NaN])assert.equal(parseLuck(luck),null);
  assert.equal(parseTx("https://example.com"),null);
  assert.equal(signalPath(2,"<script>","https://example.com"),"/signal/2");
  assert.equal(signalImagePath(2,5,"fc"),"/api/signal-image/2?luck=5&format=fc");
  assert.equal(savedCard("not a catalogue reading"),null);
  const dupe=oracleDrops.find(d=>oracleDrops.filter(x=>x.text===d.text).length>1);
  assert.equal(savedCard(dupe.text),null);
});
const tx={from,to:DAILY_ACTIONS.oracle.contract,hash,blockHash,input:DAILY_ACTIONS.oracle.selector+BUILDER_CODE_DATA_SUFFIX.slice(2),value:0n};
const receipt={status:"success",from,to:tx.to,transactionHash:hash,blockHash,blockNumber:77855513n};
const block={hash:blockHash,timestamp:BigInt(Date.parse("2026-12-31T23:57:58Z")/1000)};
const client={getChainId:async()=>8453,getTransaction:async()=>tx,getTransactionReceipt:async()=>receipt,getBlock:async()=>block};
test("direct signal proof ties deterministic card to successful matching Base evidence",async()=>{
  const id=oracleDrops.indexOf(selectOracleDrop(oracleDrops,from,hash));
  assert.deepEqual(await verifySignalReference(client,id,hash),{status:"verified",block:"77855513",day:"2026-12-31"});
  assert.deepEqual(await verifySignalReference(client,(id+1)%374,hash),{status:"unverified"});
  assert.deepEqual(await verifySignalReference({...client,getTransactionReceipt:async()=>({...receipt,status:"reverted"})},id,hash),{status:"unverified"});
  assert.deepEqual(await verifySignalReference({...client,getTransaction:async()=>({...tx,input:"0xdeadbeef"})},id,hash),{status:"unverified"});
  assert.deepEqual(await verifySignalReference({...client,getTransaction:async()=>({...tx,to:null})},id,hash),{status:"unverified"});
  assert.deepEqual(await verifySignalReference({...client,getBlock:async()=>({...block,hash:"0x"+"2".repeat(64)})},id,hash),{status:"unverified"});
  await assert.rejects(()=>verifySignalReference({...client,getChainId:async()=>1},id,hash),/network/);
});
