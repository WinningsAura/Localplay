const pptxgen = require("../../.deck-tools/node_modules/pptxgenjs");
const pptx = new pptxgen();
pptx.layout = "LAYOUT_WIDE";
pptx.author = "LocalPlay";
pptx.subject = "Investor presentation";
pptx.title = "LocalPlay Investor Deck";
pptx.company = "LocalPlay";
pptx.lang = "en-CA";
pptx.theme = {
  headFontFace: "Aptos Display",
  bodyFontFace: "Aptos",
  lang: "en-CA",
};
pptx.defineSlideMaster({
  title: "MASTER",
  background: { color: "FBFAF5" },
  objects: [
    { line: { x: 0.45, y: 7.12, w: 12.42, h: 0, line: { color: "E3E5DF", width: 0.8 } } },
    { text: { text: "LOCALPLAY  •  CONFIDENTIAL", options: { x: 0.52, y: 7.17, w: 3.1, h: 0.18, fontFace: "Aptos", fontSize: 6.5, color: "7B8492", charSpacing: 1.3, margin: 0 } } },
    { text: { text: "Investor presentation • September 2026", options: { x: 9.45, y: 7.17, w: 3.35, h: 0.18, align: "right", fontFace: "Aptos", fontSize: 6.5, color: "7B8492", margin: 0 } } },
  ],
  slideNumber: { x: 12.82, y: 7.17, color: "7B8492", fontSize: 6.5 },
});

const C = { ink:"18263E", blue:"1842C9", coral:"FF675A", cream:"FBFAF5", muted:"657085", line:"E3E5DF", green:"0C8A73", aqua:"DFF5F1", yellow:"FFF2C9", purple:"EEE9FF", paleBlue:"E6EDFF", white:"FFFFFF", navy:"101B2E" };
const O = { margin: 0 };
const addText = (s,t,x,y,w,h,size=18,color=C.ink,bold=false,opts={}) => s.addText(t,{x,y,w,h,fontFace:opts.fontFace||"Aptos",fontSize:size,color,bold,margin:opts.margin??0,breakLine: false,fit:"shrink",valign:opts.valign||"mid",align:opts.align||"left",bullet:opts.bullet,paraSpaceAfterPt:opts.paraSpaceAfterPt||0,charSpacing:opts.charSpacing||0,isTextBox:true});
const title = (s,kicker,headline,sub="") => { addText(s,kicker.toUpperCase(),0.55,0.38,4.8,0.24,8.5,C.blue,true,{charSpacing:1.6}); addText(s,headline,0.55,0.7,12.1,0.62,27,C.ink,true); if(sub) addText(s,sub,0.58,1.34,11.8,0.44,12,C.muted,false); };
const round = (s,x,y,w,h,fill=C.white,line=C.line,r=0.14) => s.addShape(pptx.ShapeType.roundRect,{x,y,w,h,rectRadius:r,fill:{color:fill},line:{color:line,width:0.8},radius:r});
const pill = (s,t,x,y,w,fill=C.paleBlue,color=C.blue) => { s.addShape(pptx.ShapeType.roundRect,{x,y,w,h:0.31,rectRadius:0.15,fill:{color:fill},line:{color:fill}}); addText(s,t,x,y+0.01,w,0.28,8,color,true,{align:"center"}); };
const metric = (s,n,label,x,y,w,accent=C.blue,note="") => { round(s,x,y,w,1.2,C.white,C.line); s.addShape(pptx.ShapeType.rect,{x,y,w:0.07,h:1.2,fill:{color:accent},line:{color:accent}}); addText(s,n,x+0.22,y+0.16,w-0.35,0.42,25,accent,true); addText(s,label,x+0.22,y+0.62,w-0.35,0.25,10,C.ink,true); if(note)addText(s,note,x+0.22,y+0.89,w-0.35,0.17,7.5,C.muted); };
const iconCircle = (s,txt,x,y,fill,color=C.white) => { s.addShape(pptx.ShapeType.ellipse,{x,y,w:0.5,h:0.5,fill:{color:fill},line:{color:fill}}); addText(s,txt,x,y,0.5,0.5,17,color,true,{align:"center"}); };
const footerSource=(s,t)=>addText(s,t,0.58,6.86,11.9,0.16,6.5,C.muted,false);

// 1 — Cover
{
 const s=pptx.addSlide(); s.background={color:C.navy};
 s.addShape(pptx.ShapeType.ellipse,{x:-1.0,y:3.9,w:5.2,h:5.2,fill:{color:"1D3A65",transparency:18},line:{color:"1D3A65",transparency:100}});
 s.addShape(pptx.ShapeType.ellipse,{x:9.7,y:-1.6,w:5.3,h:5.3,fill:{color:"4C3E72",transparency:22},line:{color:"4C3E72",transparency:100}});
 iconCircle(s,"L",0.72,0.62,C.blue); addText(s,"Local",1.35,0.57,1.0,0.52,22,C.white,true); addText(s,"Play",2.22,0.57,1.0,0.52,22,C.coral,true);
 addText(s,"The discovery layer for\nlocal activities",0.72,1.65,7.8,1.55,38,C.white,true);
 addText(s,"One search for municipal programs, private providers and the classes happening nearby.",0.76,3.36,6.55,0.75,17,"CBD2DF",false);
 pill(s,"PRE-SEED • CANADA",0.76,4.46,1.95,C.coral,C.white);
 addText(s,"Investor presentation",0.76,5.04,3.2,0.32,12,C.white,true);
 addText(s,"September 2026",0.76,5.43,3.2,0.28,10,"AAB4C5");
 round(s,8.3,1.2,3.85,4.95,"FFFFFF","FFFFFF");
 addText(s,"YOUR COMMUNITY, IN MOTION",8.66,1.66,3.1,0.25,8,C.blue,true,{charSpacing:1.2,align:"center"});
 addText(s,"Find something\nyou’ll love to do.",8.66,2.16,3.1,1.0,25,C.ink,true,{align:"center"});
 addText(s,"SPORTS  •  ARTS  •  CLASSES",8.66,3.42,3.1,0.23,7.8,C.muted,true,{charSpacing:1,align:"center"});
 [["What","Gymnastics"],["Where","Bradford, Ontario"]].forEach((r,i)=>{round(s,8.75,3.92+i*0.65,2.95,0.51,"F7F8FB","E2E5EB");addText(s,r[0],8.9,3.99+i*0.65,0.52,0.15,7,C.muted,true);addText(s,r[1],9.48,3.94+i*0.65,2.0,0.25,9,C.ink,true)});
 round(s,8.75,5.31,2.95,0.48,C.blue,C.blue); addText(s,"Find activities  →",8.75,5.31,2.95,0.48,10,C.white,true,{align:"center"});
}

// 2 — Problem
{
 const s=pptx.addSlide("MASTER"); title(s,"The problem","Local activity discovery is fragmented by design","Families search across municipal catalogues, club sites, social pages and PDFs—then repeat the work every season.");
 const cards=[
  ["01","FRAGMENTED SUPPLY","Programs live across hundreds of disconnected public and private provider websites."],
  ["02","INCONSISTENT DATA","Age, schedule, cost and availability are described differently—or buried behind registration systems."],
  ["03","HIGH-INTENT FRICTION","Families know what they want, but not who offers it nearby or whether registration is still open."],
  ["04","INVISIBLE DEMAND","Small providers lack a shared view of what communities are actively searching for."],
 ];
 cards.forEach((c,i)=>{const x=0.58+(i%2)*6.15,y=2.05+Math.floor(i/2)*1.72;round(s,x,y,5.72,1.38,C.white,C.line);pill(s,c[0],x+0.22,y+0.2,0.52,i===2?C.yellow:C.paleBlue,i===2?"755800":C.blue);addText(s,c[1],x+0.9,y+0.18,4.5,0.25,10,C.ink,true,{charSpacing:.8});addText(s,c[2],x+0.9,y+0.53,4.42,0.59,12,C.muted,false)});
 round(s,0.58,5.62,11.86,0.72,C.navy,C.navy); addText(s,"The opportunity: become the trusted, structured index of local participation.",0.88,5.78,11.25,0.34,18,C.white,true,{align:"center"});
}

// 3 — Solution with screenshot
{
 const s=pptx.addSlide("MASTER"); title(s,"The solution","Search once. Compare clearly. Act with confidence.","LocalPlay unifies public and private activity supply into one location-aware experience.");
 round(s,0.58,1.9,7.4,4.55,C.white,C.line); s.addImage({path:".run/localplay-home.png",x:0.72,y:2.04,w:7.12,h:4.02});
 const rows=[["1","DISCOVER","Location + activity search across municipal and private providers"],["2","COMPARE","Consistent cards for schedule, age, price, availability and distance"],["3","SAVE","Watchlists and change alerts convert browsing into intent"],["4","LEARN","Demand analytics show providers what communities want"]];
 rows.forEach((r,i)=>{const y=1.96+i*1.12;iconCircle(s,r[0],8.42,y,C.blue);addText(s,r[1],9.08,y,3.15,0.25,10,C.ink,true,{charSpacing:.8});addText(s,r[2],9.08,y+0.28,3.35,0.55,11,C.muted)});
}

// 4 — Market
{
 const s=pptx.addSlide("MASTER"); title(s,"Why now","A large recurring spend category still lacks a common discovery layer");
 metric(s,"$5,231","Average annual recreation spend / Canadian household",0.58,1.8,3.75,C.blue,"Statistics Canada, 2023");
 metric(s,"72%","Children & youth participating in sport",4.77,1.8,3.75,C.coral,"CFLRI parent survey, 2025");
 metric(s,"$1,122","Average annual cost at sports clubs",8.96,1.8,3.75,C.green,"Jumpstart State of Play, 2024");
 round(s,0.58,3.45,12.13,2.64,C.white,C.line);
 addText(s,"LocalPlay’s wedge",0.9,3.78,2.65,0.35,17,C.ink,true);
 addText(s,"High-intent local search",0.9,4.34,2.7,0.27,11,C.blue,true); addText(s,"Families searching by activity + location",0.9,4.65,2.7,0.44,10,C.muted);
 s.addShape(pptx.ShapeType.chevron,{x:3.72,y:4.35,w:0.65,h:0.48,fill:{color:C.coral},line:{color:C.coral}});
 addText(s,"Structured supply",4.62,4.34,2.55,0.27,11,C.blue,true); addText(s,"Municipal programs + private organizations",4.62,4.65,2.55,0.44,10,C.muted);
 s.addShape(pptx.ShapeType.chevron,{x:7.42,y:4.35,w:0.65,h:0.48,fill:{color:C.coral},line:{color:C.coral}});
 addText(s,"Qualified outcomes",8.34,4.34,3.65,0.27,11,C.blue,true); addText(s,"Registration clicks, watchlists, demand intelligence",8.34,4.65,3.65,0.44,10,C.muted);
 footerSource(s,"Sources: Statistics Canada Survey of Household Spending 2023; Government of Canada Future of Sport report, citing CFLRI 2025 and Jumpstart 2024.");
}

// 5 — Engine
{
 const s=pptx.addSlide("MASTER"); title(s,"Product engine","A demand-driven system that gets smarter with every search","LocalPlay combines structured ingestion, online discovery and human-correctable records.");
 const steps=[["SEARCH SIGNAL","Location, activity and filters"],["CANONICAL LOCATION","Municipality, region, province, coordinates"],["DISCOVERY","Municipal catalogues + private providers"],["NORMALIZATION","Program, organizer, age, schedule, price"],["QUALITY & DEDUPE","Source URLs, timestamps, identity rules"],["REUSE","Stored results benefit the next searcher"]];
 steps.forEach((r,i)=>{const x=0.58+(i%3)*4.08,y=2.0+Math.floor(i/3)*1.65;round(s,x,y,3.65,1.18,i===5?C.navy:C.white,i===5?C.navy:C.line);pill(s,String(i+1).padStart(2,"0"),x+0.2,y+0.18,0.5,i===5?C.coral:C.paleBlue,i===5?C.white:C.blue);addText(s,r[0],x+0.88,y+0.17,2.45,0.24,9,i===5?C.white:C.ink,true,{charSpacing:.7});addText(s,r[1],x+0.88,y+0.48,2.45,0.43,10,i===5?"CBD2DF":C.muted)});
 addText(s,"Compounding asset",0.58,5.54,2.1,0.28,11,C.coral,true); addText(s,"The catalogue grows from real demand instead of requiring full national coverage on day one.",2.47,5.49,9.4,0.39,14,C.ink,true);
}

// 6 — Snapshot
{
 const s=pptx.addSlide("MASTER"); title(s,"Current snapshot","Working product, expanding catalogue, measurable demand","Development dataset as of September 28, 2026—not revenue or active-user traction.");
 metric(s,"1,094","Stored program records",0.58,1.85,2.75,C.blue,"Across curated + discovered sources");
 metric(s,"147","Organization listings",3.72,1.85,2.75,C.coral,"Municipal + private providers");
 metric(s,"16","Ontario municipalities",6.86,1.85,2.75,C.green,"Matched to official geography");
 metric(s,"50","Tracked searches",10.0,1.85,2.75,"8B62C6","Early product instrumentation");
 round(s,0.58,3.5,5.85,2.05,C.white,C.line); addText(s,"Built and operational",0.87,3.78,4.9,0.28,16,C.ink,true);
 ["Location disambiguation","Progressive online discovery","Organizer self-service listings","Watchlists + verified alerts","Admin demand analytics"].forEach((t,i)=>{addText(s,"✓",0.9,4.22+i*.29,0.25,.2,10,C.green,true);addText(s,t,1.22,4.19+i*.29,4.7,.24,10,C.muted)});
 round(s,6.83,3.5,5.88,2.05,C.navy,C.navy); addText(s,"Next proof points",7.14,3.78,4.9,0.28,16,C.white,true);
 ["Repeat usage and search-to-click conversion","Organizer claims and self-maintained data","Coverage density by launch market","Paid pilot willingness"].forEach((t,i)=>{addText(s,"→",7.15,4.24+i*.34,0.25,.2,10,C.coral,true);addText(s,t,7.51,4.19+i*.34,4.6,.28,10,"CBD2DF")});
}

// 7 — Business model
{
 const s=pptx.addSlide("MASTER"); title(s,"Business model","Monetize provider outcomes without taxing family discovery","Free consumer access builds demand; providers pay for visibility, workflow and qualified intent.");
 const cols=[
  ["FREE DISCOVERY","Families","Search, filters, comparison, watchlists and alerts","Audience + intent signals",C.paleBlue,C.blue],
  ["PROVIDER SaaS","Organizers","Claim listings, update programs, analytics and lead tools","Recurring subscription",C.purple,"6D4AB3"],
  ["MARKETPLACE","Providers + partners","Sponsored placement, qualified leads and future transaction services","Performance revenue",C.yellow,"8A6800"]
 ];
 cols.forEach((c,i)=>{const x=0.58+i*4.08;round(s,x,1.94,3.65,3.42,C.white,C.line);pill(s,c[0],x+0.25,2.2,1.65,c[4],c[5]);addText(s,c[1],x+0.25,2.72,3.1,0.35,20,C.ink,true);addText(s,c[2],x+0.25,3.25,3.08,0.82,12,C.muted);s.addShape(pptx.ShapeType.line,{x:x+0.25,y:4.27,w:3.05,h:0,line:{color:C.line,width:1}});addText(s,c[3],x+0.25,4.52,3.05,0.42,12,c[5],true)});
 round(s,0.58,5.66,11.86,0.54,C.navy,C.navy); addText(s,"Pricing and take-rate remain hypotheses to validate through paid pilots.",0.86,5.79,11.28,0.24,12,C.white,true,{align:"center"});
}

// 8 — GTM
{
 const s=pptx.addSlide("MASTER"); title(s,"Go-to-market","Win dense local markets, then expand through repeatable playbooks");
 const phases=[
  ["01","DENSITY","Launch city clusters where supply can feel complete","Ontario: Simcoe → York → Durham → Halton/Hamilton"],
  ["02","DEMAND","Capture long-tail local search and referrals","SEO landing pages, watchlists, school/community partnerships"],
  ["03","SUPPLY","Convert discovered providers into claimed listings","Free claim → verified data → paid tools"],
  ["04","SCALE","Replicate the location + category ingestion system","Province-by-province, bilingual where required"]
 ];
 phases.forEach((r,i)=>{const y=1.78+i*1.12;pill(s,r[0],0.65,y+0.12,.55,i===3?C.coral:C.paleBlue,i===3?C.white:C.blue);addText(s,r[1],1.47,y,1.35,.3,12,C.ink,true,{charSpacing:.8});addText(s,r[2],2.92,y,4.1,.32,12,C.ink,true);addText(s,r[3],7.28,y,5.05,.55,11,C.muted); if(i<3)s.addShape(pptx.ShapeType.line,{x:.92,y:y+.6,w:0,h:.5,line:{color:C.line,width:1.2,dash:"dash"}})});
 round(s,0.65,6.14,11.7,.48,C.aqua,C.aqua);addText(s,"North-star metric: successful local activity connections per active market.",0.9,6.23,11.2,.22,11,C.green,true,{align:"center"});
}

// 9 — Moat
{
 const s=pptx.addSlide("MASTER"); title(s,"Defensibility","The moat is the local activity graph—not a list of links");
 const rings=[
  ["STRUCTURED SUPPLY","Programs + organizations + source provenance",0.75,2.0,3.35,3.35,"E6EDFF",C.blue],
  ["LOCAL INTENT","Searches, appearances, detail clicks, saves, registration clicks",3.49,2.47,3.02,2.4,"EEE9FF","6D4AB3"],
  ["FRESHNESS LOOP","Refresh, change detection and provider corrections",5.94,2.0,3.35,3.35,"DFF5F1",C.green],
 ];
 rings.forEach(r=>{s.addShape(pptx.ShapeType.ellipse,{x:r[2],y:r[3],w:r[4],h:r[5],fill:{color:r[6],transparency:5},line:{color:r[7],width:1.3,transparency:30}});addText(s,r[0],r[2]+.42,r[3]+.82,r[4]-.84,.3,11,r[7],true,{align:"center",charSpacing:.7});addText(s,r[1],r[2]+.48,r[3]+1.25,r[4]-.96,.78,11,C.ink,true,{align:"center"})});
 round(s,9.78,2.0,2.65,3.35,C.navy,C.navy);addText(s,"COMPOUNDING\nADVANTAGE",10.08,2.48,2.05,.62,16,C.white,true,{align:"center"});addText(s,"More searches\n→ better coverage\n→ better outcomes\n→ more providers",10.08,3.28,2.05,1.18,14,"CBD2DF",true,{align:"center"});
 addText(s,"Geographic identity + normalized program data + demand feedback",1.0,5.72,10.7,.4,16,C.ink,true,{align:"center"});
}

// 10 — Roadmap
{
 const s=pptx.addSlide("MASTER"); title(s,"18-month roadmap","Move from functioning prototype to repeatable local-market growth");
 const q=[
  ["0–3 MONTHS","FOUNDATION",["Persistent production database","Vercel cron + durable job queue","Data quality scoring and moderation"]],
  ["3–6 MONTHS","PILOT",["2–3 dense Ontario launch clusters","Provider claim and verification flow","Conversion and retention baselines"]],
  ["6–12 MONTHS","MONETIZE",["Paid organizer analytics pilot","Sponsored placement controls","Local acquisition playbook"]],
  ["12–18 MONTHS","EXPAND",["Province expansion","Bilingual taxonomy and discovery","Partner / API distribution"]]
 ];
 q.forEach((r,i)=>{const x=.58+i*3.07;round(s,x,1.85,2.73,3.92,i===3?C.navy:C.white,i===3?C.navy:C.line);pill(s,r[0],x+.21,2.12,1.25,i===3?C.coral:C.paleBlue,i===3?C.white:C.blue);addText(s,r[1],x+.21,2.65,2.25,.35,18,i===3?C.white:C.ink,true);r[2].forEach((t,j)=>{addText(s,"•",x+.23,3.26+j*.65,.18,.2,10,i===3?C.coral:C.blue,true);addText(s,t,x+.52,3.16+j*.65,1.95,.52,10,i===3?"CBD2DF":C.muted)})});
 addText(s,"Milestone discipline: prove density → engagement → provider value before broad geographic expansion.",0.75,6.18,11.7,.3,13,C.ink,true,{align:"center"});
}

// 11 — Economics
{
 const s=pptx.addSlide("MASTER"); title(s,"Economic model","A scalable model with assumptions designed to be tested","Illustrative—not a forecast. Replace with pilot data as it becomes available.");
 const labels=["Launch markets","Providers / market","Paid conversion","Illustrative ARPA / month","Potential ARR at 25 markets"];
 const vals=["25","250","12%","$79","~$711K"];
 labels.forEach((l,i)=>{const y=1.9+i*.72;addText(s,l,.75,y,3.7,.3,11,C.muted,i===4);addText(s,vals[i],4.15,y,1.5,.3,15,i===4?C.coral:C.ink,true,{align:"right"});s.addShape(pptx.ShapeType.line,{x:.75,y:y+.42,w:4.9,h:0,line:{color:C.line,width:.8}})});
 round(s,6.35,1.9,6.05,3.95,C.white,C.line);addText(s,"What must be true",6.72,2.2,5.2,.32,18,C.ink,true);
 const checks=["Each launch market reaches useful supply density","Families return seasonally and save programs","Providers see measurable registration intent","Acquisition remains local and partnership-led","Data operations become increasingly automated"];
 checks.forEach((t,i)=>{iconCircle(s,"✓",6.73,2.78+i*.55,C.aqua,C.green);addText(s,t,7.42,2.78+i*.55,4.45,.42,11,C.muted)});
 addText(s,"Illustrative math: 25 × 250 × 12% × $79 × 12 months = $711,000 ARR.",0.75,6.25,11.4,.23,8,C.muted,false,{align:"center"});
}

// 12 — Ask
{
 const s=pptx.addSlide("MASTER"); title(s,"Investment case","Build the trusted activity-discovery infrastructure for Canadian communities");
 round(s,.58,1.72,7.22,4.65,C.navy,C.navy);addText(s,"Why LocalPlay",.98,2.07,5.9,.35,20,C.white,true);
 const why=["Large, recurring consumer category","Fragmented supply creates a clear aggregation wedge","Working product with demand instrumentation","Data asset compounds by location and category","Multiple provider-aligned revenue paths"];
 why.forEach((t,i)=>{pill(s,String(i+1),1.0,2.72+i*.59,.38,C.coral,C.white);addText(s,t,1.58,2.68+i*.59,5.5,.42,12,"D7DDEA",true)});
 round(s,8.15,1.72,4.27,4.65,C.white,C.line);pill(s,"PRE-SEED",8.5,2.08,1.2,C.paleBlue,C.blue);addText(s,"Seeking strategic capital\nand operating partners",8.5,2.67,3.3,.83,23,C.ink,true);addText(s,"Use of funds",8.5,3.76,2.7,.26,11,C.blue,true,{charSpacing:.7});
 [["40%","Product + data platform"],["30%","Market launches"],["20%","Provider acquisition"],["10%","Trust, safety + operations"]].forEach((r,i)=>{addText(s,r[0],8.5,4.2+i*.42,.55,.22,10,i===0?C.coral:C.ink,true);addText(s,r[1],9.2,4.17+i*.42,2.65,.28,10,C.muted)});
 addText(s,"Funding amount and valuation to be finalized against an agreed milestone plan.",8.5,5.88,3.25,.34,8,C.muted);
}

// 13 — Sources
{
 const s=pptx.addSlide("MASTER"); title(s,"Notes & sources","What is verified, and what remains a hypothesis");
 round(s,.58,1.7,5.87,4.82,C.white,C.line);addText(s,"Verified product snapshot",.88,2.0,4.9,.3,17,C.ink,true);
 ["1,094 stored program records: BWG (156), Simcoe (536), online discovery (402)","147 stored organization listings","16 Ontario municipalities matched to official SGC geography","50 tracked search records","Features verified from the current LocalPlay codebase and local data files"].forEach((t,i)=>{addText(s,"✓",.91,2.56+i*.61,.22,.2,10,C.green,true);addText(s,t,1.25,2.48+i*.61,4.55,.48,10,C.muted)});
 round(s,6.78,1.7,5.65,4.82,C.white,C.line);addText(s,"External evidence",7.08,2.0,4.75,.3,17,C.ink,true);
 const src=[
  ["Statistics Canada","Survey of Household Spending, 2023 — $5,231 average recreation spend"],
  ["Government of Canada","Future of Sport in Canada Commission, Chapter 7 — participation and cost barriers"],
  ["Statistics Canada","Standard Geographical Classification 2021 — provinces, divisions and municipalities"],
  ["Vercel","Cron Jobs and Functions documentation — production architecture constraints"]
 ];
 src.forEach((r,i)=>{addText(s,r[0],7.08,2.56+i*.78,4.65,.23,10,C.blue,true);addText(s,r[1],7.08,2.83+i*.78,4.65,.38,9,C.muted)});
 addText(s,"Hypotheses",7.08,5.71,1.2,.23,10,C.coral,true);addText(s,"Pricing, paid conversion, ARPA, rollout pace and use-of-funds mix require investor/founder validation.",8.2,5.63,3.65,.46,9,C.muted);
}

function findInvalidColors(value, path = "root") {
  if (!value || typeof value !== "object") return;
  for (const [key, child] of Object.entries(value)) {
    const next = `${path}.${key}`;
    if (key === "color" && typeof child !== "string") console.error("Invalid color", next, child);
    findInvalidColors(child, next);
  }
}
findInvalidColors(pptx);
pptx.writeFile({ fileName: "LocalPlay-Investor-Deck.pptx" });
