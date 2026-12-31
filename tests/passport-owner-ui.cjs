// Ownership/recovery browser test with mocked Base RPC and EIP-1193 provider.
// No real wallet, signature or transaction is used.
// Requires Playwright, a running production build, and Chromium.
const { chromium } = require("playwright");
const { encodeAbiParameters, toFunctionSelector, keccak256, stringToHex } = require("viem");
const assert = require("node:assert/strict");
const base = new URL(process.env.BO_TEST_URL || "http://localhost:3000");
const registry = "0x8004a169fb4a3325136eb29fa0ceb6d2e539a432";
const owner = "0x1111111111111111111111111111111111111111";
let registryOwner = owner;
const sampleUri = "data:application/json," + encodeURIComponent(JSON.stringify({
  type: "https://eips.ethereum.org/EIPS/eip-8004#registration-v1",
  name: "Nova", description: "An original learning agent.", services: [],
  basedOracle: { version: 1, archetype: "scholar" },
}));
const launch = { headless:true };
if (process.env.BO_CHROMIUM_EXECUTABLE) { launch.executablePath=process.env.BO_CHROMIUM_EXECUTABLE; launch.args=["--no-sandbox","--disable-dev-shm-usage"]; }
const rpcCalls = [];
const mockChatRequests = [];
function mockRpc(request) {
  const { id, method, params } = request;
  let result;
  if (method === "eth_chainId") result = "0x2105";
  else if (method === "eth_blockNumber") result = "0x64";
  else if (method === "eth_call") {
    const [call, block] = params;
    if (call.to.toLowerCase() !== registry) return {jsonrpc:"2.0",id,error:{code:3,message:"Mock unrelated contract"}};
    assert.equal(block,"0x64");
    const agentId = BigInt("0x"+call.data.slice(10));
    rpcCalls.push({agentId,block,selector:call.data.slice(0,10)});
    if (agentId !== 42n) return {jsonrpc:"2.0",id,error:{code:3,message:"execution reverted: nonexistent token"}};
    if (call.data.startsWith(toFunctionSelector("ownerOf(uint256)"))) result = encodeAbiParameters([{type:"address"}],[registryOwner]);
    else if (call.data.startsWith(toFunctionSelector("tokenURI(uint256)"))) result = encodeAbiParameters([{type:"string"}],[sampleUri]);
    else throw Error("Unexpected registry call");
  } else return {jsonrpc:"2.0",id,error:{code:-32601,message:"Mock method unavailable"}};
  return {jsonrpc:"2.0",id,result};
}
(async()=>{
 const browser=await chromium.launch(launch);
 const page=await browser.newPage();
 try {
  await page.addInitScript(({owner})=>{
    const listeners=new Map();
    let authorized=sessionStorage.getItem("mock-wallet-connected")==="yes";
    const provider={
      isMetaMask:true,
      request:async ({method})=>{
        if(method==="eth_requestAccounts"){authorized=true;sessionStorage.setItem("mock-wallet-connected","yes");return [owner];}
        if(method==="eth_accounts")return authorized?[owner]:[];
        if(method==="eth_chainId")return "0x2105";
        if(method==="net_version")return "8453";
        if(method==="personal_sign")return "0x"+"11".repeat(65);
        if(method==="wallet_getPermissions")return authorized?[{parentCapability:"eth_accounts"}]:[];
        if(method==="wallet_requestPermissions"){authorized=true;sessionStorage.setItem("mock-wallet-connected","yes");return [{parentCapability:"eth_accounts"}];}
        throw Error("Mock wallet method rejected: "+method);
      },
      on:(event,fn)=>{if(!listeners.has(event))listeners.set(event,new Set());listeners.get(event).add(fn);},
      removeListener:(event,fn)=>listeners.get(event)?.delete(fn),
    };
    Object.defineProperty(window,"ethereum",{value:provider});
  },{owner});
  await page.route("**/*",async route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.origin===base.origin && url.pathname==="/api/agent/chat"){
      if(req.method()==="GET")return route.fulfill({status:200,json:{configured:true}});
      assert.equal(req.method(),"POST");
      const payload=req.postDataJSON();
      mockChatRequests.push(payload);
      return mockChatRequests.length===1
        ? route.fulfill({status:503,json:{error:"The chat security service is temporarily unavailable. Please retry.",code:"CHAT_STORE"}})
        : route.fulfill({status:200,json:{reply:"I am your off-chain Oracle AI."}});
    }
    if(url.origin===base.origin)return route.continue();
    const headers={"access-control-allow-origin":"*","access-control-allow-headers":"content-type","access-control-allow-methods":"POST,OPTIONS"};
    if(req.method()==="OPTIONS")return route.fulfill({status:204,headers});
    if(req.method()==="POST" && url.hostname==="mainnet.base.org"){
      const data=req.postDataJSON();
      return route.fulfill({status:200,contentType:"application/json",headers,body:JSON.stringify(Array.isArray(data)?data.map(mockRpc):mockRpc(data))});
    }
    return route.abort();
  });
  await page.goto(new URL("/?passport=42",base).toString(),{waitUntil:"networkidle"});
  await page.getByRole("heading",{name:"Nova",exact:true}).waitFor();
  await page.getByRole("button",{name:"Connect wallet",exact:true}).click();
  await page.waitForTimeout(800);
  await page.getByRole("dialog").getByRole("button",{name:/Base/i}).waitFor({timeout:10000});
  await page.getByRole("dialog").getByRole("button",{name:/Injected|Browser Wallet|MetaMask/i}).first().click();
  await page.getByRole("button",{name:"Use this agent in Forge"}).waitFor({timeout:10000});
  registryOwner="0x2222222222222222222222222222222222222222";
  await page.getByRole("button",{name:"Use this agent in Forge"}).click();
  await page.getByRole("alert").filter({hasText:"not the current owner"}).waitFor();
  assert.equal(await page.evaluate(()=>localStorage.getItem("oracle_agent_0x1111111111111111111111111111111111111111")),null);
  registryOwner=owner;
  await page.getByRole("button",{name:"Refresh snapshot"}).click();
  await page.getByRole("button",{name:"Use this agent in Forge"}).click();
  await page.getByRole("heading",{name:"Oracle Agent #42",exact:true}).waitFor({timeout:10000});
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem("oracle_agent_0x1111111111111111111111111111111111111111")).id),"42");
  await page.reload({waitUntil:"networkidle"});
  await page.getByRole("navigation",{name:"Main navigation"}).getByRole("button",{name:"Agent Forge",exact:true}).click();
  await page.getByRole("heading",{name:"Oracle Agent #42",exact:true}).waitFor({timeout:10000});
  const input=page.getByRole("textbox",{name:"Your message"});
  const question="Who are you?";
  await input.fill(question);
  await page.getByRole("button",{name:"Send message"}).click();
  await page.getByRole("alert").filter({hasText:"CHAT_STORE"}).waitFor({timeout:10000});
  assert.equal(await input.inputValue(),question);
  assert.equal(await page.locator(".bo-message").count(),0);
  await page.getByRole("button",{name:"Send message"}).click();
  await page.getByText("I am your off-chain Oracle AI.",{exact:true}).waitFor();
  assert.equal(await page.getByRole("alert").filter({hasText:"CHAT_STORE"}).count(),0);
  assert.deepEqual(mockChatRequests.map(p=>p.messages),[[{role:"user",content:question}],[{role:"user",content:question}]]);
  console.log("Mock owner connection, fresh ownership enforcement, adoption, local recovery and clean chat retry passed");
 } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
