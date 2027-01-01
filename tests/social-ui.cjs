// Requires installed Playwright/Chromium and running production build.
// No wallet, transactions, social logins, or actual publication.
const {chromium}=require("playwright");
const assert=require("node:assert/strict");
const base=new URL(process.env.BO_TEST_URL||"http://localhost:3000");
const hash="0xbc4dfad5e9b2b402a498604923844c6f8af3b2482ca8b39345da2697632de0da";
(async()=>{
 const launch={headless:true};
 if(process.env.BO_CHROMIUM_EXECUTABLE){launch.executablePath=process.env.BO_CHROMIUM_EXECUTABLE;launch.args=["--no-sandbox","--disable-dev-shm-usage"];}
 const browser=await chromium.launch(launch);
 try{
  for(const width of [1440,390,320]){
   const context=await browser.newContext({viewport:{width,height:900},acceptDownloads:true,permissions:["clipboard-read","clipboard-write"]});
   const page=await context.newPage(),errors=[];
   page.on("pageerror",e=>errors.push(e.message));
   await page.route("**/*",r=>new URL(r.request().url()).origin===base.origin?r.continue():r.abort());
   await page.route("**/api/signal-proof/293?*",r=>r.fulfill({json:{status:"verified",block:"77855513",day:"2026-12-31"}}));
   await page.goto(new URL("/signal/293?luck=165&tx="+hash,base).href,{waitUntil:"networkidle"});
   await page.getByRole("heading",{name:"Temple Below."}).waitFor();
   const image=page.locator(".signal-image-frame img");
   await image.waitFor();
   await page.waitForFunction(()=>document.querySelector(".signal-image-frame img")?.naturalWidth===1200);
   const share=page.getByRole("link",{name:"Share on X"});
   await share.waitFor(); const intent=new URL(await share.getAttribute("href"));
   assert.equal(intent.searchParams.get("url"),base.origin+"/signal/293?luck=165&tx="+hash);
   assert.match(intent.searchParams.get("text"),/Temple Below · EPIC/);
   await page.getByRole("button",{name:"Copy signal link"}).click();
   await page.getByText("Signal link copied.").waitFor();
   const [download]=await Promise.all([page.waitForEvent("download"),page.getByRole("link",{name:"Download HD card"}).click()]);
   assert.equal(download.suggestedFilename(),"based-oracle-signal-293.png");
   await page.getByRole("button",{name:"Verify direct call"}).click();
   await page.getByText(/Confirmed direct Oracle call/).waitFor();
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   assert.deepEqual(errors,[]);
   if(process.env.BO_SOCIAL_SCREENSHOTS)await page.screenshot({path:process.env.BO_SOCIAL_SCREENSHOTS+"/social-"+width+".png",fullPage:true});
   await context.close();
  }
  console.log("Signal detail browser checks passed (desktop/mobile, share links, copy, download, mocked proof).");
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
