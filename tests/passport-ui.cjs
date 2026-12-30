// Browser smoke test with mocked Base RPC; no real wallet or transaction.
// Requires Playwright, a running production build, and Chromium.
const { chromium } = require("playwright");
const { encodeAbiParameters, toFunctionSelector, keccak256, stringToHex } = require("viem");
const assert = require("node:assert/strict");
const base = new URL(process.env.BO_TEST_URL || "http://localhost:3000");
const registry = "0x8004a169fb4a3325136eb29fa0ceb6d2e539a432";
const owner = "0x1111111111111111111111111111111111111111";
const sampleUri = "data:application/json," + encodeURIComponent(JSON.stringify({
  type: "https://eips.ethereum.org/EIPS/eip-8004#registration-v1",
  name: "Nova", description: "An original learning agent.", services: [],
  basedOracle: { version: 1, archetype: "scholar" },
}));
const launch = { headless:true };
if (process.env.BO_CHROMIUM_EXECUTABLE) { launch.executablePath=process.env.BO_CHROMIUM_EXECUTABLE; launch.args=["--no-sandbox","--disable-dev-shm-usage"]; }
const rpcCalls = [];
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
    if (call.data.startsWith(toFunctionSelector("ownerOf(uint256)"))) result = encodeAbiParameters([{type:"address"}],[owner]);
    else if (call.data.startsWith(toFunctionSelector("tokenURI(uint256)"))) result = encodeAbiParameters([{type:"string"}],[sampleUri]);
    else throw Error("Unexpected registry call");
  } else return {jsonrpc:"2.0",id,error:{code:-32601,message:"Mock method unavailable"}};
  return {jsonrpc:"2.0",id,result};
}
(async()=>{
  const browser=await chromium.launch(launch);
  try {
    for (const [width,height] of [[1440,900],[768,1024],[390,844],[320,740]]) {
      const page=await browser.newPage({viewport:{width,height},acceptDownloads:true,deviceScaleFactor:1});
      const errors=[]; page.on("pageerror",e=>errors.push(e.message));
      await page.route("**/*",async route=>{
        const req=route.request(), url=new URL(req.url());
        if (url.origin===base.origin) return route.continue();
        const headers={"access-control-allow-origin":"*","access-control-allow-headers":"content-type","access-control-allow-methods":"POST,OPTIONS"};
        if (req.method()==="OPTIONS") return route.fulfill({status:204,headers});
        if (req.method()==="POST" && url.hostname==="mainnet.base.org") {
          const data=req.postDataJSON();
          return route.fulfill({status:200,contentType:"application/json",headers,body:JSON.stringify(Array.isArray(data)?data.map(mockRpc):mockRpc(data))});
        }
        return route.abort();
      });
      try {
        const url=new URL("/",base); if(width<=900)url.searchParams.set("mini","1");
        await page.goto(url.toString(),{waitUntil:"networkidle"});
        const nav=page.getByRole("navigation",{name:width<=900?"Mobile navigation":"Main navigation"});
        await nav.getByRole("button",{name:width<=900?"Agents":"Agent Forge",exact:true}).click();
        await page.getByRole("heading",{name:"Agent Forge.",exact:true}).waitFor();
        assert.equal(await page.getByRole("radio").count(),4);
        await page.getByText("The Sentinel",{exact:true}).click();
        assert.equal(await page.getByRole("radio",{name:/The Sentinel/}).isChecked(),true);
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
        if(process.env.BO_SCREENSHOT_DIR)await page.screenshot({path:process.env.BO_SCREENSHOT_DIR+"/bo-forge3-"+width+".png",fullPage:true});
        await nav.getByRole("button",{name:width<=900?"Passport":"Soul Passport",exact:true}).click();
        await page.getByRole("heading",{name:"Soul Passport.",exact:true}).waitFor();
        await page.getByLabel("Agent ID",{exact:true}).fill("-1");
        await page.getByRole("button",{name:"Verify on Base"}).click();
        await page.getByRole("alert").filter({hasText:"valid non-negative"}).waitFor();
        await page.getByLabel("Agent ID",{exact:true}).fill("42");
        await page.getByRole("button",{name:"Verify on Base"}).click();
        await page.getByRole("heading",{name:"Nova",exact:true}).waitFor({timeout:15000});
        await page.getByText("The Scholar · Learning & explanation",{exact:true}).waitFor();
        assert.equal(await page.getByRole("button",{name:"Use this agent in Forge"}).count(),0);
        assert.equal(new URL(page.url()).searchParams.get("passport"),"42");
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
        if(process.env.BO_SCREENSHOT_DIR)await page.screenshot({path:process.env.BO_SCREENSHOT_DIR+"/bo-passport3-"+width+".png",fullPage:true});
        const downloadReady=page.waitForEvent("download");
        await page.getByRole("button",{name:/Export JSON/}).click();
        const download=await downloadReady;
        assert.equal(download.suggestedFilename(),"based-oracle-passport-42.json");
        const saved=JSON.parse(require("node:fs").readFileSync(await download.path(),"utf8"));
        assert.equal(saved.owner,owner); assert.equal(saved.blockNumber,"100"); assert.equal(saved.agentId,"42");
        assert.equal(saved.tokenURIHash,keccak256(stringToHex(sampleUri)));
        await page.reload({waitUntil:"networkidle"});
        await page.getByRole("heading",{name:"Nova",exact:true}).waitFor({timeout:15000});
        await page.getByLabel("Agent ID",{exact:true}).fill("999");
        await page.getByRole("button",{name:"Verify on Base"}).click();
        await page.getByRole("alert").filter({hasText:"Could not verify"}).waitFor({timeout:15000});
        assert.equal(await page.getByRole("heading",{name:"Nova",exact:true}).count(),0);
        assert.deepEqual(errors,[]);
        console.log(width+"x"+height+": archetypes, lookup, invalid ID, mock registry, JSON, deep link, error passed");
      } finally { await page.close(); }
    }
    assert.ok(rpcCalls.some(c=>c.agentId===42n && c.selector===toFunctionSelector("ownerOf(uint256)")));
    assert.ok(rpcCalls.some(c=>c.agentId===42n && c.selector===toFunctionSelector("tokenURI(uint256)")));
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exit(1)});
