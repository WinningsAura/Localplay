import { chromium } from "playwright";
(async()=>{const o=(k:string,v:any)=>console.log("P",k,typeof v==="string"?v:JSON.stringify(v));
for(const u of ["https://anc.ca.apm.activecommunities.com/robots.txt","https://ottawa.ca/robots.txt"])try{const r=await fetch(u);o(u,r.status+" "+(await r.text()).replace(/\n/g," | ").slice(0,1200))}catch(e){o(u,String(e))}
const b=await chromium.launch();const p=await(await b.newContext({userAgent:"Mozilla/5.0 (compatible; ProgramDetailsBot/1.0)"})).newPage();
p.on("request",r=>{if(/rest\/activit/.test(r.url()))o("req",r.method()+" "+r.url()+" "+(r.postData()||""))});
p.on("response",async r=>{if(/activities\/(list|filters)|activity\/filters/.test(r.url()))o("resp",(await r.text().catch(()=>"")).slice(0,2500))});
await p.goto("https://anc.ca.apm.activecommunities.com/ottawa/activity/search?onlineSiteId=0&activity_select_param=2&activity_keyword=richmond&viewMode=list",{waitUntil:"load"});await p.waitForTimeout(9000);
o("text",(await p.evaluate(`document.body.innerText.replace(/\\s+/g," ").slice(0,2500)`)) as string);
o("centers",await p.evaluate(`fetch("/ottawa/rest/activities/filters?locale=en-US").then(r=>r.json()).then(j=>{const s=JSON.stringify(j);const c=j.body||j;return Object.keys(c).map(k=>k+":"+(Array.isArray(c[k])?c[k].length:typeof c[k])).join(",")+" ## "+(s.match(/\\{[^{}]*(richmond|goulbourn|stittsville|munster)[^{}]*\\}/gi)||[]).join(" ; ")}).catch(e=>String(e))`));
await b.close()})();
