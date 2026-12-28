import { chromium } from "playwright";
(async()=>{const b=await chromium.launch();const p=await(await b.newContext({userAgent:"Mozilla/5.0 (compatible; ProgramDetailsBot/1.0)"})).newPage();
await p.goto("https://register.oshawa.ca/OSHAWA/public/category/browse/PRSWIMSWIM",{waitUntil:"load"});
const forms=()=>p.evaluate(`[...document.querySelectorAll("form")].map(f=>({action:f.action,method:f.method,id:f.id,fields:[...f.elements].map(e=>[e.tagName,e.type,e.name,e.name.includes("Token")?"":String(e.value).slice(0,40),e.options?[...e.options].slice(0,60).map(o=>o.value+"="+o.text.trim()):undefined,(e.labels&&e.labels[0]?e.labels[0].textContent.trim():"")])}))`);
console.log("P forms",JSON.stringify(await forms()));
console.log("P pag",await p.evaluate(`document.querySelector("ul.pagination").outerHTML.replace(/\\s+/g," ")`));
console.log("P head",await p.evaluate(`document.body.innerText.replace(/\\s+/g," ").slice(0,2500)`));
for(let n=2;n<=5;n++){await p.waitForTimeout(1500);await p.locator(`ul.pagination a.page-link[data-page="${n}"]`).first().click();await p.waitForTimeout(3500)}
console.log("P url",p.url(),"P pag5",await p.evaluate(`document.querySelector("ul.pagination").outerHTML.replace(/\\s+/g," ")`));
console.log("P last",await p.evaluate(`[...document.querySelectorAll("h4.card-title")].map(x=>x.textContent.trim()).join(" ; ")`));
console.log("P js",await p.evaluate(`[...document.scripts].map(s=>s.textContent).filter(t=>/data-page|Page/.test(t)).join("\\n").replace(/\\s+/g," ").slice(0,2500)`));
await b.close()})();
