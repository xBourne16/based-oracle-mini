import test from "node:test";
import assert from "node:assert/strict";
import { createPublicClient, custom, decodeFunctionData, encodeAbiParameters, encodeFunctionResult, multicall3Abi, toFunctionSelector } from "viem";
import { base } from "viem/chains";
import { readChatIdentity } from "../app/lib/agentProfile.ts";
import { IDENTITY_REGISTRY } from "../app/lib/oracle.ts";

const owner = "0x1111111111111111111111111111111111111111";
const other = "0x2222222222222222222222222222222222222222";
const uri = "https://example.invalid/metadata.json";
const time = 1800000000n;
const clock = () => Number(time) * 1000;
const multicall = base.contracts.multicall3.address;
function fixture({address=owner, chainId=8453n, timestamp=time, fail=false, revert=false} = {}) {
  let reads = 0;
  const client = createPublicClient({
    chain:base,
    transport:custom({request:async ({method,params})=>{
      reads++;
      if(fail)throw Error("RPC unavailable");
      assert.equal(method,"eth_call");
      const [call,block] = params;
      assert.equal(block,"latest");
      assert.equal(call.to.toLowerCase(),multicall.toLowerCase());
      const decoded = decodeFunctionData({abi:multicall3Abi,data:call.data});
      assert.equal(decoded.functionName,"aggregate3");
      const [calls] = decoded.args;
      assert.equal(calls.length,4);
      assert.deepEqual(calls.map(x=>x.target.toLowerCase()),[IDENTITY_REGISTRY, IDENTITY_REGISTRY, multicall, multicall].map(x=>x.toLowerCase()));
      assert.deepEqual(calls.map(x=>x.callData.slice(0,10)),["ownerOf(uint256)","tokenURI(uint256)","getChainId()","getCurrentBlockTimestamp()"].map(toFunctionSelector));
      assert.equal(BigInt("0x"+calls[0].callData.slice(10)),42n);
      assert.equal(BigInt("0x"+calls[1].callData.slice(10)),42n);
      const values = [
        encodeAbiParameters([{type:"address"}],[address]),
        encodeAbiParameters([{type:"string"}],[uri]),
        encodeAbiParameters([{type:"uint256"}],[chainId]),
        encodeAbiParameters([{type:"uint256"}],[timestamp]),
      ];
      return encodeFunctionResult({abi:multicall3Abi,functionName:"aggregate3",result:values.map((returnData,i)=>({success:!revert||i!==0,returnData:revert&&i===0?"0x":returnData}))});
    }},{retryCount:0}),
  });
  return {client,reads:()=>reads};
}
test("chat registry reads owner, metadata, chain and freshness in one latest atomic RPC call",async()=>{
  const a=fixture(), b=fixture({address:other});
  const result=await readChatIdentity([a.client,b.client],IDENTITY_REGISTRY,"42",clock);
  assert.deepEqual(result,{owner,uri});
  assert.equal(a.reads(),1);
  assert.equal(b.reads(),0);
});
test("failed RPC, revert, stale or wrong-chain results may use a fresh independent read",async()=>{
  for (const broken of [{fail:true},{revert:true},{timestamp:time-61n},{timestamp:time+16n},{chainId:1n},{address:"0x"+"0".repeat(40)}]) {
    const a=fixture(broken),b=fixture();
    assert.deepEqual(await readChatIdentity([a.client,b.client],IDENTITY_REGISTRY,"42",clock),{owner,uri});
    assert.equal(a.reads(),1);
    assert.equal(b.reads(),1);
  }
});
test("valid non-owner result stops fallback; total unavailability cannot authorize chat",async()=>{
  const a=fixture({address:other}),b=fixture();
  assert.equal((await readChatIdentity([a.client,b.client],IDENTITY_REGISTRY,"42",clock)).owner,other);
  assert.equal(b.reads(),0);
  await assert.rejects(()=>readChatIdentity([fixture({fail:true}).client,fixture({timestamp:0n}).client],IDENTITY_REGISTRY,"42",clock),/could not be verified/);
  await assert.rejects(()=>readChatIdentity([a.client],IDENTITY_REGISTRY,"00042",clock),/Invalid agent ID/);
});
