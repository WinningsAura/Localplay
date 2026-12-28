import { robotsAllow } from "../src/lib/programDetails";
const ua={"User-Agent":"Mozilla/5.0 (compatible; ProgramDetailsBot/1.0)"};const B="https://register.oshawa.ca";
let jar="";async function get(u:string){let c=u;for(let i=0;i<8;i++){const r=await fetch(c,{headers:{...ua,...(jar?{Cookie:jar}:{})},redirect:"manual",signal:AbortSignal.timeout(20000)});const s=r.headers.getSetCookie().map(x=>x.split(";")[0]);if(s.length){const m=new Map([...jar.split("; ").filter(Boolean),...s].map(x=>[x.split("=")[0],x]));jar=[...m.values()].join("; ")}if(r.status>=300&&r.status<400){c=new URL(r.headers.get("location")!,c).href;continue}await new Promise(z=>setTimeout(z,1500));return{status:r.status,url:c,html:await r.text()}}return{status:0,url:c,html:""}}
const strip=(h:string)=>h.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi,"");
(async()=>{const rb=await get(B+"/robots.txt");console.log("P robots",rb.status,JSON.stringify(rb.html.slice(0,600)));
console.log("P allow",JSON.stringify(robotsAllow(/<html/i.test(rb.html)?"":rb.html,"ProgramDetailsBot","/OSHAWA/public/category/browse/X")));
const h=await get(B);const links=(p:{html:string;url:string})=>[...new Set([...p.html.matchAll(/href=["']([^"'#]+)["']/gi)].map(m=>new URL(m[1].replace(/&amp;/g,"&"),p.url).href))];
const L=links(h).filter(l=>l.includes("register.oshawa"));console.log("P home",h.status,h.url,JSON.stringify(L.slice(0,80)));
let q=L.filter(l=>/category\/browse/i.test(l));const seen=new Set<string>();let withC=0;const ids=new Set<string>();
while(q.length&&seen.size<70){const u=q.shift()!;if(seen.has(u))continue;seen.add(u);const p=await get(u);const c=[...p.html.matchAll(/CourseDetails\/(\d+)/gi)].map(m=>m[1]);c.forEach(i=>ids.add(i));console.log("P page",p.status,u,new Set(c).size);for(const l of links(p))if(/category\/browse/i.test(l)&&!seen.has(l))q.push(l);
if(c.length&&withC<2){withC++;const s=strip(p.html);const i=s.search(/CourseDetails\/\d+/);console.log("P html",JSON.stringify(s.slice(Math.max(0,i-7000),i+1500).replace(/\s+/g," ")))}}
console.log("P ids",ids.size);const one=[...ids][0];if(one){const p=await get(B+"/OSHAWA/public/booking/CourseDetails/"+one);console.log("P detail",p.status,JSON.stringify(strip(p.html).replace(/<[^>]+>/g," ").replace(/\s+/g," ").slice(0,3500)))}
const old=await get(B+"/OSHAWA/public/booking/CourseDetails/60902");console.log("P old",old.status,old.url,JSON.stringify(strip(old.html).replace(/<[^>]+>/g," ").replace(/\s+/g," ").slice(0,1200)));
})();
