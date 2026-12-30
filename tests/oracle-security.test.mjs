import test from "node:test";
import assert from "node:assert/strict";
import { encodeEventTopics, encodeAbiParameters } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { verifyMessage } from "viem";
import { selectOracleDrop, requireSuccess, registeredAgentId, registeredEvent, IDENTITY_REGISTRY } from "../app/lib/oracle.ts";
import { isPremiumPayment, premiumMessage, transferEvent, USDC_BASE, PREMIUM_AMOUNT, PREMIUM_RECEIVER } from "../app/lib/premium.ts";
import { parseProof, proofMessage, PROOF_MAX_AGE_MS } from "../app/lib/walletProof.ts";

const wallet = privateKeyToAccount("0x" + "01".repeat(32)); // fixed test-only key
const other = privateKeyToAccount("0x" + "02".repeat(32));
const hash = "0x" + "ab".repeat(32);
const nonce = "test-request-nonce-0001";
const now = 1_800_000_000_000;
const drops = ["COMMON", "RARE", "EPIC", "LEGENDARY", "MYTHIC"].map((rarity) => ({ rarity, text: rarity, category: "TEST", title: rarity, source: "TEST" }));

test("reverted receipts cannot advance successful UI or reveal a card", () => {
  assert.throws(() => requireSuccess({status:"reverted"}), /reverted/);
  assert.equal(requireSuccess({status:"success"}).status, "success");
});
test("same wallet and tx always produce one consistent card", () => {
  const chosen = selectOracleDrop(drops, wallet.address, hash);
  assert.equal(selectOracleDrop(drops, wallet.address.toLowerCase(), hash), chosen);
  assert.equal(chosen.text, chosen.rarity);
  assert.throws(() => selectOracleDrop([], wallet.address, hash));
});
test("rarity distribution approximates configured 45/30/15/8/2 weights", () => {
  const counts = Object.fromEntries(drops.map(d => [d.rarity, 0]));
  for (let i=0;i<10000;i++) {
    const receiptHash = "0x"+i.toString(16).padStart(64,"0");
    counts[selectOracleDrop(drops,wallet.address,receiptHash).rarity]++;
  }
  for (const [rarity, expected] of Object.entries({ COMMON:4500, RARE:3000, EPIC:1500, LEGENDARY:800, MYTHIC:200 })) {
    assert.ok(Math.abs(counts[rarity]-expected)<230, JSON.stringify(counts));
  }
});
const receipt = (status, logs) => ({status, logs});
const transferLog = ({from=wallet.address,to=PREMIUM_RECEIVER,value=PREMIUM_AMOUNT,token=USDC_BASE}={}) => ({
  address: token,
  topics: encodeEventTopics({abi:transferEvent,eventName:"Transfer",args:{from,to}}),
  data: encodeAbiParameters([{type:"uint256"}],[value]),
});
test("premium requires successful authentic USDC transfer from exact claimant to correct receiver", () => {
  assert.ok(isPremiumPayment(receipt("success",[transferLog()]),wallet.address));
  assert.ok(!isPremiumPayment(receipt("reverted",[transferLog()]),wallet.address));
  assert.ok(!isPremiumPayment(receipt("success",[transferLog()]),other.address));
  for (const bad of [{from:other.address},{to:other.address},{value:PREMIUM_AMOUNT-1n},{token:other.address}]) {
    assert.ok(!isPremiumPayment(receipt("success",[transferLog(bad)]),wallet.address));
  }
  assert.ok(!isPremiumPayment(receipt("success",[]),wallet.address));
  assert.equal(premiumMessage(hash),premiumMessage(hash));
});
test("only exact Registered event from registry for actual owner is accepted", () => {
  const log = {
    address: IDENTITY_REGISTRY,
    topics: encodeEventTopics({abi:registeredEvent,eventName:"Registered",args:{agentId:42n,owner:wallet.address}}),
    data: encodeAbiParameters([{type:"string"}],["data:application/json,{}"]),
  };
  assert.equal(registeredAgentId(receipt("success",[log]),wallet.address),"42");
  assert.throws(() => registeredAgentId(receipt("reverted",[log]),wallet.address));
  assert.throws(() => registeredAgentId(receipt("success",[log]),other.address));
  assert.throws(() => registeredAgentId(receipt("success",[{...log,address:other.address}]),wallet.address));
  assert.throws(() => registeredAgentId(receipt("success",[]),wallet.address));
});
test("signed authorization binds the wallet, purpose, nonce, timestamp and exact payload", async () => {
  const payload={hash};
  const message=proofMessage("premium-claim",wallet.address,now,nonce,payload);
  const signature=await wallet.signMessage({message});
  const proof={address:wallet.address,issuedAt:now,nonce,signature};
  assert.deepEqual(parseProof(proof,now),proof);
  assert.equal(parseProof(proof,now+PROOF_MAX_AGE_MS+1),null);
  assert.equal(parseProof({...proof,issuedAt:now+31_000},now),null);
  assert.equal(parseProof({...proof,nonce:"short"},now),null);
  assert.ok(await verifyMessage({address:wallet.address,message,signature}));
  for (const wrong of [
    proofMessage("agent-chat",wallet.address,now,nonce,payload),
    proofMessage("premium-claim",wallet.address,now,nonce,{hash:"0x"+"cd".repeat(32)}),
    proofMessage("premium-claim",wallet.address,now,"test-request-nonce-0002",payload),
  ]) assert.equal(await verifyMessage({address:wallet.address,message:wrong,signature}),false);
  assert.equal(await verifyMessage({address:other.address,message,signature}),false);
});
