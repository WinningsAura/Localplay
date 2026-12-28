import { chromium } from "playwright";
(async()=>{const b=await chromium.launch();const ctx=await b.newContext({userAgent:"Mozilla/5.0 (compatible; ProgramDetailsBot/1.0)"});
const read=async(u:string,full=9000)=>{const p=await ctx.newPage();try{const r=await p.goto(u,{waitUntil:"load",timeout:30000});await p.waitForTimeout(2500);
const links=await p.evaluate(`[...document.links].map(a=>a.textContent.trim().replace(/\\s+/g," ").slice(0,50)+"="+a.href)`) as string[];
console.log("P",u,r?.status(),p.url(),"##",await p.evaluate(`document.body.innerText.replace(/\\s+/g," ").replace(/[\\w.+-]+@[\\w.-]+/g,"[email]").replace(/\\(?\\d{3}\\)?[-. ]\\d{3}[-. ]\\d{4}/g,"[phone]").slice(0,${full})`),"## LINKS",links.filter(x=>/curl|league|junior|learn|little|regist|fee|program/i.test(x)&&/curling|curl/i.test(u)).slice(0,60).join(" ; "));return links}catch(e){console.log("P",u,"ERR",String(e).split("\n")[0]);return []}finally{await p.close()}};
const up="https://goulbournskatingclub.uplifterinc.com/registration/";
await Promise.all([(async()=>{for(const x of ["canskate/canskate-winter-1-oct-dec/","simulation-ice/powerskate-winter-october-march-2026/","winter/starskate-winter-oct-mar/","rising-stars/rising-stars-2026-october-march/"])await read(up+x)})(),
(async()=>{for(const x of ["canskate","powerskate","starskate"])await read(`https://www.goulbournskatingclub.com/${x}.html`,4000)})(),
(async()=>{const l=await read("https://www.ovca.com/member-clubs/richmond-curling-club",100);const w=l.find(x=>/^View Website=/i.test(x))?.split("=").slice(1).join("=");console.log("P website",w);if(w){const k=await read(w,4000);const host=new URL(w).hostname.replace("www.","");const next=[...new Set(k.map(x=>x.split("=").slice(1).join("=")).filter(h=>h.includes(host)&&/learn|little|junior|youth|league|regist|fee|member|program/i.test(h)))].slice(0,8);for(const n of next)await read(n,4000)}})()]);
await b.close()})();
