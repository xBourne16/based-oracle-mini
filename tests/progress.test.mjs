import test from "node:test";
import assert from "node:assert/strict";
import { DAILY_ACTIONS, ALIGNMENT_XP, MAX_RECORDS, activityFromReceipt, directActivity, readDirectActivity, normalizeActivity, addActivity, summarizeProgress, shiftDay, utcDay } from "../app/lib/progress.ts";
import { BUILDER_CODE_DATA_SUFFIX } from "../app/builderCode.ts";
import { oracleDrops } from "../app/quotes.ts";
import { selectOracleDrop } from "../app/lib/oracle.ts";

const wallet="0x1111111111111111111111111111111111111111";
const other="0x2222222222222222222222222222222222222222";
const hash=n=>"0x"+n.toString(16).padStart(64,"0");
const day="2026-12-31";
const block={hash:hash(123),timestamp:BigInt(Date.parse(day+"T23:59:59Z")/1000)};
const tx=(kind="oracle")=>({hash:hash(1),blockHash:block.hash,from:wallet,to:DAILY_ACTIONS[kind].contract,input:DAILY_ACTIONS[kind].selector+BUILDER_CODE_DATA_SUFFIX.slice(2),value:0n});
const receipt=(kind="oracle")=>({transactionHash:hash(1),blockHash:block.hash,status:"success",from:wallet,to:DAILY_ACTIONS[kind].contract});
const event=(n,kind,d=day,origin="app")=>({hash:hash(n),kind,day:d,origin});
const pick=h=>{const drop=selectOracleDrop(oracleDrops,wallet,h);return {cardId:oracleDrops.indexOf(drop),rarity:drop.rarity};};

test("app record requires a successful receipt and matching block; uses Base UTC timestamp",()=>{
  assert.deepEqual(activityFromReceipt("oracle",receipt(),block),event(1,"oracle"));
  assert.throws(()=>activityFromReceipt("gm",{...receipt(),status:"reverted"},block),/successful/);
  assert.throws(()=>activityFromReceipt("gm",receipt(),{...block,hash:hash(9)}),/matching block/);
  assert.notEqual(utcDay(Number(block.timestamp)*1000+1000),day);
});
test("direct recovery accepts only exact contract, selector, wallet, zero value and known or bare calldata",()=>{
  for(const kind of ["oracle","gm"]){
    assert.deepEqual(directActivity(wallet,tx(kind),receipt(kind),block,BUILDER_CODE_DATA_SUFFIX),event(1,kind,day,"recovery"));
    assert.equal(directActivity(wallet,{...tx(kind),input:DAILY_ACTIONS[kind].selector},receipt(kind),block,BUILDER_CODE_DATA_SUFFIX).kind,kind);
  }
  for(const bad of [{from:other},{to:other},{value:1n},{input:"0xdeadbeef"},{input:tx().input+"00"},{blockHash:hash(9)},{hash:hash(9)}]){
    assert.throws(()=>directActivity(wallet,{...tx(),...bad},receipt(),block,BUILDER_CODE_DATA_SUFFIX));
  }
  assert.throws(()=>directActivity(other,tx(),receipt(),block,BUILDER_CODE_DATA_SUFFIX));
  assert.throws(()=>directActivity(wallet,tx(),{...receipt(),from:other},block,BUILDER_CODE_DATA_SUFFIX));
  assert.throws(()=>directActivity(wallet,tx(),{...receipt(),status:"reverted"},block,BUILDER_CODE_DATA_SUFFIX));
});
test("RPC recovery rejects wrong chain, unrelated hash and reads matching canonical block",async()=>{
  const calls=[];
  const client={getChainId:async()=>8453,getTransaction:async({hash})=>{calls.push(hash);return tx();},getTransactionReceipt:async()=>receipt(),getBlock:async({blockHash})=>{assert.equal(blockHash,block.hash);return block;}};
  assert.equal((await readDirectActivity(client,wallet,hash(1),BUILDER_CODE_DATA_SUFFIX)).kind,"oracle");
  assert.deepEqual(calls,[hash(1)]);
  await assert.rejects(()=>readDirectActivity({...client,getChainId:async()=>1},wallet,hash(1),BUILDER_CODE_DATA_SUFFIX),/network/);
  await assert.rejects(()=>readDirectActivity(client,wallet,hash(2),BUILDER_CODE_DATA_SUFFIX),/not succeeded/);
});
test("duplicates never increase XP; multiple same-day calls may record cards but score once per action",()=>{
  let records=[];
  for(const e of [event(1,"oracle"),event(2,"oracle"),event(3,"gm"),event(4,"gm"),event(1,"oracle")]) records=addActivity(records,e).records;
  assert.equal(records.length,4);
  assert.equal(addActivity(records,event(1,"gm")).added,false);
  const summary=summarizeProgress(records,day,pick);
  assert.equal(summary.xp,DAILY_ACTIONS.oracle.xp+DAILY_ACTIONS.gm.xp+ALIGNMENT_XP);
  assert.equal(summary.todayXp,150);
  assert.equal(summary.aligned,1);
  assert.equal(summary.cards.reduce((n,c)=>n+c.copies,0),2);
});
test("levels and streaks derive from UTC days and future rows are excluded",()=>{
  const records=[];
  for(let i=0;i<7;i++) records.push(event(i+1,"oracle",shiftDay(day,-i)),event(i+10,"gm",shiftDay(day,-i)));
  records.push(event(20,"oracle",shiftDay(day,1)));
  const summary=summarizeProgress(records,day,pick);
  assert.equal(summary.xp,1050);
  assert.equal(summary.levelName,"Seeker");
  assert.equal(summary.xpToNext,950);
  assert.equal(summary.currentStreak,7);
  assert.equal(summary.bestStreak,7);
  assert.equal(summary.activeDays,7);
  assert.equal(summary.week.length,7);
  assert.ok(summary.achievements.find(x=>x.id==="week").value>=7);
  const later=summarizeProgress(records.filter(x=>x.day<=day),shiftDay(day,2),pick);
  assert.equal(later.currentStreak,0);
  assert.equal(later.bestStreak,7);
});
test("collection groups repeated card draws and rarity achievements without double counting",()=>{
  const summary=summarizeProgress([event(1,"oracle"),event(2,"oracle",shiftDay(day,-1)),event(3,"oracle",shiftDay(day,-2))],day,h=>({cardId:h===hash(1)?1:2,rarity:h===hash(1)?"MYTHIC":"RARE"}));
  assert.equal(summary.cards.length,2);
  assert.equal(summary.rarityCounts.MYTHIC,1);
  assert.equal(summary.rarityCounts.RARE,1);
  assert.equal(summary.cards.find(c=>c.cardId===2).copies,2);
  assert.equal(summary.achievements.find(x=>x.id==="mythic").value,1);
});
test("untrusted archive rows are sanitized and cap never silently drops a valid new record",()=>{
  const malformed=[null,{hash:"bad"},event(1,"other"),event(2,"oracle","2026-02-30"),event(3,"gm",day,"fake"),event(4,"oracle"),{...event(4,"oracle"),hash:hash(4).toUpperCase().replace("0X","0x")}];
  assert.equal(normalizeActivity(malformed).length,1);
  const full=Array.from({length:MAX_RECORDS},(_,i)=>event(i,"gm"));
  assert.throws(()=>addActivity(full,event(MAX_RECORDS,"gm")),/archive is full/);
  assert.equal(addActivity(full,event(1,"gm")).added,false);
});
