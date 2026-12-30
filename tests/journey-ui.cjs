// Journey browser smoke test. All wallet calls and Base RPC are simulated.
// Requires Playwright, Chromium, and a running production build.
const { chromium } = require("playwright");
const { encodeAbiParameters, toFunctionSelector } = require("viem");
const assert = require("node:assert/strict");
const base = new URL(process.env.BO_TEST_URL || "http://localhost:3000");
const owner = "0x1111111111111111111111111111111111111111";
const other = "0x2222222222222222222222222222222222222222";
const oracle = "0x10d57710d44e56a76d8cc3be57879a0131879e3b";
const gm = "0xc92919f5c886083b6473672b1e1cef6f97860ec7";
const suffix = "62635f6a706770726365350b0080218021802180218021802180218021";
const hash = n => "0x"+n.toString(16).padStart(64,"0");
const h1=hash(1),h2=hash(2),h3=hash(3),h4=hash(4),bh=hash(100);
const now = Math.floor(Date.now()/1000);
const zeroBloom = "0x"+"00".repeat(256);
const txs = new Map([
  [h1,{from:owner,to:oracle,input:toFunctionSelector("consult()")+suffix}],
  [h2,{from:owner,to:gm,input:toFunctionSelector("gm()")+suffix}],
  [h3,{from:owner,to:oracle,input:toFunctionSelector("consult()")}],
  [h4,{from:other,to:oracle,input:toFunctionSelector("consult()")}],
]);
const rpcCalls=[];
function mockRpc({id,method,params}) {
  rpcCalls.push(method);
  let result;
  if(method==="eth_chainId")result="0x2105";
  else if(method==="eth_blockNumber")result="0x64";
  else if(method==="eth_call") {
    const [call]=params;
    if(call.to.toLowerCase()===oracle&&call.data.startsWith(toFunctionSelector("getRemainingTime(address)"))) result=encodeAbiParameters([{type:"uint256"}],[0n]);
    else return {jsonrpc:"2.0",id,error:{code:3,message:"Mock unrelated contract"}};
  } else if(method==="eth_getTransactionByHash"||method==="eth_getTransactionReceipt"){
    const info=txs.get(params[0].toLowerCase());
    if(!info)result=null;
    else if(method==="eth_getTransactionByHash")result={hash:params[0],blockHash:bh,blockNumber:"0x64",transactionIndex:"0x0",nonce:"0x0",from:info.from,to:info.to,input:info.input,value:"0x0",gas:"0x10000",gasPrice:"0x1",type:"0x0",chainId:"0x2105",v:"0x1b",r:hash(1),s:hash(2)};
    else result={transactionHash:params[0],blockHash:bh,blockNumber:"0x64",transactionIndex:"0x0",from:info.from,to:info.to,cumulativeGasUsed:"0x5208",gasUsed:"0x5208",effectiveGasPrice:"0x1",contractAddress:null,logs:[],logsBloom:zeroBloom,status:"0x1",type:"0x0"};
  } else if(method==="eth_getBlockByHash"||method==="eth_getBlockByNumber") {
    result={number:"0x64",hash:bh,parentHash:hash(99),nonce:"0x0000000000000000",sha3Uncles:hash(0),logsBloom:zeroBloom,transactionsRoot:hash(0),stateRoot:hash(0),receiptsRoot:hash(0),miner:owner,difficulty:"0x0",totalDifficulty:"0x0",extraData:"0x",size:"0x100",gasLimit:"0x1000000",gasUsed:"0x5208",timestamp:"0x"+now.toString(16),transactions:[],uncles:[],baseFeePerGas:"0x1",mixHash:hash(0)};
  } else if(method==="eth_getBalance")result="0x0";
  else return {jsonrpc:"2.0",id,error:{code:-32601,message:"Mock method unavailable"}};
  return {jsonrpc:"2.0",id,result};
}
const launch={headless:true};
if(process.env.BO_CHROMIUM_EXECUTABLE){launch.executablePath=process.env.BO_CHROMIUM_EXECUTABLE;launch.args=["--no-sandbox","--disable-dev-shm-usage"];}
async function configure(page,account=owner){
  await page.addInitScript(({account,oracle,gm,h1,h2,oracleData,gmData})=>{
    const listeners=new Map();
    let authorized=sessionStorage.getItem("mock-wallet-connected")==="yes";
    let activeAccount=account;
    const provider={isMetaMask:true,request:async({method,params})=>{
      if(method==="eth_requestAccounts"){authorized=true;sessionStorage.setItem("mock-wallet-connected","yes");return [activeAccount];}
      if(method==="eth_accounts")return authorized?[activeAccount]:[];
      if(method==="eth_chainId")return "0x2105";
      if(method==="net_version")return "8453";
      if(method==="wallet_getPermissions")return authorized?[{parentCapability:"eth_accounts"}]:[];
      if(method==="wallet_requestPermissions"){authorized=true;sessionStorage.setItem("mock-wallet-connected","yes");return [{parentCapability:"eth_accounts"}];}
      if(method==="wallet_switchEthereumChain")return null;
      if(method==="eth_estimateGas")return "0x10000";
      if(method==="eth_sendTransaction"){
        const request=params[0], target=request.to.toLowerCase(),data=request.data.toLowerCase();
        if(request.from.toLowerCase()!==activeAccount||activeAccount!==account)throw Error("Unexpected mock sender");
        if((target!==oracle||data!==oracleData)&&(target!==gm||data!==gmData))throw Error("Unexpected mock target/calldata");
        sessionStorage.setItem("mock-send-count",String(Number(sessionStorage.getItem("mock-send-count")||"0")+1));
        return target===oracle?h1:h2;
      }
      throw Error("Mock provider rejected "+method);
    },on:(event,fn)=>{if(!listeners.has(event))listeners.set(event,new Set());listeners.get(event).add(fn);},removeListener:(event,fn)=>listeners.get(event)?.delete(fn)};
    Object.defineProperty(window,"ethereum",{value:provider});
    window.__switchTestWallet=(newAddress)=>{activeAccount=newAddress;for(const fn of listeners.get("accountsChanged")||[])fn([newAddress]);};
  },{account,oracle,gm,h1,h2,oracleData:txs.get(h1).input,gmData:txs.get(h2).input});
  await page.route("**/*",async route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.origin===base.origin)return route.continue();
    const headers={"access-control-allow-origin":"*","access-control-allow-headers":"content-type","access-control-allow-methods":"POST,OPTIONS"};
    if(req.method()==="OPTIONS")return route.fulfill({status:204,headers});
    if(req.method()==="POST"&&url.hostname==="mainnet.base.org"){
      const data=req.postDataJSON();
      return route.fulfill({status:200,contentType:"application/json",headers,body:JSON.stringify(Array.isArray(data)?data.map(mockRpc):mockRpc(data))});
    }
    return route.abort();
  });
}
async function connect(page){
  await page.getByRole("button",{name:"Connect wallet",exact:true}).first().click();
  await page.getByRole("dialog").getByRole("button",{name:/Browser Wallet/i}).click();
  await page.getByRole("button",{name:/0x1111/}).first().waitFor({timeout:15000});
}
async function nav(page,width,section){
  const labels={oracle:width<=900?"Oracle":"Oracle Chamber",journey:width<=900?"Journey":"Oracle Journey"};
  await page.getByRole("navigation",{name:width<=900?"Mobile navigation":"Main navigation"}).getByRole("button",{name:labels[section],exact:true}).click();
}
async function overflow(page){assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);}
async function restore(page,hash,expected){
  await page.getByLabel("Base transaction hash").fill(hash);
  await page.getByRole("button",{name:/Check & restore/}).click();
  await page.getByText(expected,{exact:false}).waitFor({timeout:15000});
}
(async()=>{
  const browser=await chromium.launch(launch);
  try {
    // Responsive guest views, empty collection and locked achievements.
    for(const [w,h] of [[1440,900],[1024,768],[768,1024],[390,844],[320,740]]){
      const page=await browser.newPage({viewport:{width:w,height:h}});
      const errors=[];page.on("pageerror",e=>errors.push(e.message));
      await configure(page);
      try{
        await page.goto(base.toString(),{waitUntil:"networkidle"});
        await nav(page,w,"journey");
        await page.getByRole("heading",{name:"Oracle Journey.",exact:true}).waitFor();
        await page.getByRole("heading",{name:"Begin your journey",exact:true}).waitFor();
        await overflow(page);
        if(process.env.BO_SCREENSHOT_DIR)await page.screenshot({path:process.env.BO_SCREENSHOT_DIR+"/bo-journey-guest-"+w+".png",fullPage:true});
        const tabs=page.getByRole("navigation",{name:"Journey sections"});
        await tabs.getByRole("button",{name:"Collection",exact:true}).click();
        await page.getByRole("heading",{name:"Connect to view your collection",exact:true}).waitFor();
        await page.getByRole("button",{name:/Mythic/}).click();await overflow(page);
        await tabs.getByRole("button",{name:"Achievements",exact:true}).click();
        assert.equal(await page.locator(".bo-achievement").count(),8);
        await overflow(page);assert.deepEqual(errors,[]);
        console.log(w+"x"+h+": guest Journey tabs and layout passed");
      }finally{await page.close();}
    }
    // Simulated wallet transaction submissions in app, duplicate and direct recovery.
    const page=await browser.newPage({viewport:{width:1440,height:900}});
    const errors=[];page.on("pageerror",e=>errors.push(e.message));
    await configure(page);
    try{
      await page.goto(base.toString(),{waitUntil:"networkidle"});
      await connect(page);
      await page.getByRole("button",{name:"Consult the Oracle",exact:true}).waitFor({timeout:15000});
      await page.getByRole("button",{name:"Consult the Oracle",exact:true}).click();
      await page.getByText("Transmission revealed",{exact:false}).waitFor({timeout:20000});
      await nav(page,1440,"journey");
      await page.locator(".bo-level-amount").filter({hasText:"100"}).waitFor({timeout:15000});
      await page.getByRole("button",{name:/Go to GM/}).click();
      await page.getByRole("button",{name:"Send GM",exact:true}).click();
      await page.getByText("GM confirmed",{exact:true}).waitFor({timeout:20000});
      await nav(page,1440,"journey");
      await page.locator(".bo-level-amount").filter({hasText:"150"}).waitFor({timeout:15000});
      assert.equal(await page.locator(".bo-mission-done").count(),3);
      await restore(page,h1,"Already recorded; no duplicate XP");
      await restore(page,h3,"added to your local journey");
      assert.match(await page.locator(".bo-level-amount").innerText(),/150/);
      await restore(page,h4,"Not a direct transaction from this wallet");
      assert.equal(await page.evaluate(()=>Number(sessionStorage.getItem("mock-send-count"))),2);
      if(process.env.BO_SCREENSHOT_DIR)await page.screenshot({path:process.env.BO_SCREENSHOT_DIR+"/bo-journey-connected-1440.png",fullPage:true});
      const tabs=page.getByRole("navigation",{name:"Journey sections"});
      await tabs.getByRole("button",{name:"Collection",exact:true}).click();
      const count=await page.locator(".bo-collection-card").count();
      assert.ok(count>=1&&count<=2);
      if(process.env.BO_SCREENSHOT_DIR)await page.screenshot({path:process.env.BO_SCREENSHOT_DIR+"/bo-collection-connected-1440.png",fullPage:true});
      await page.getByLabel("Search collected cards").fill("no-card-matches-12345");
      await page.getByRole("heading",{name:"No matching cards",exact:true}).waitFor();
      await tabs.getByRole("button",{name:"Achievements",exact:true}).click();
      assert.ok(await page.locator(".bo-achievement-done").count()>=3);
      await page.reload({waitUntil:"networkidle"});
      await nav(page,1440,"journey");
      await page.locator(".bo-level-amount").filter({hasText:"150"}).waitFor({timeout:15000});
      await page.evaluate(address=>window.__switchTestWallet(address),other);
      await page.locator(".bo-level-amount").filter({hasText:/^0/}).waitFor({timeout:15000});
      assert.equal(await page.evaluate(()=>localStorage.getItem("based_oracle_progress_v1_0x2222222222222222222222222222222222222222")),null);
      assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem("based_oracle_progress_v1_0x1111111111111111111111111111111111111111")).records.length),3);
      assert.deepEqual(errors,[]);
      console.log("Mock Oracle & GM receipt awards, alignment, duplicate prevention, recovery, collection, reload and wallet isolation passed");
    }finally{await page.close();}
    assert.ok(rpcCalls.includes("eth_getTransactionReceipt"));
    assert.ok(rpcCalls.includes("eth_getBlockByHash"));
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
