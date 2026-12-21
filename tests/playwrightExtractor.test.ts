import assert from "node:assert/strict";
import http from "node:http";
import test from "node:test";
import { extractRenderedProvider } from "../src/lib/playwrightExtractor";

const server = http.createServer((request, response) => {
  if (request.url === "/api/programs") {
    const body = JSON.stringify({ programs: [{ name: "Junior Robotics", ages: "Ages 8-12", price: "$125", schedule: "Tuesday 6:00 pm", availability: "Registration open" }] });
    response.writeHead(200, { "content-type": "application/json", "content-length": Buffer.byteLength(body) });
    response.end(body);
    return;
  }
  if (request.url === "/classes") {
    response.writeHead(200, { "content-type": "text/html" });
    response.end("<!doctype html><title>Art Classes</title><main><h1>Watercolour Class</h1><p>Ages 10-14</p><p>$90</p><p>Saturday 10:00 am</p></main>");
    return;
  }
  response.writeHead(200, { "content-type": "text/html" });
  response.end(`<!doctype html><title>Community Programs</title><main><h1>Programs</h1><div id="programs"></div><button id="more">Load more programs</button><a href="/classes">Classes and registration</a><script>
  fetch('/api/programs').then(r => r.json()).then(data => { document.querySelector('#programs').innerHTML = data.programs.map(p => '<article><h2>'+p.name+'</h2><p>'+p.ages+'</p><p>'+p.price+'</p><p>'+p.schedule+'</p><p>'+p.availability+'</p></article>').join('') });
  document.querySelector('#more').onclick = () => { const item=document.createElement('article'); item.innerHTML='<h2>Summer Coding Camp</h2><p>Ages 9-13</p><p>$240</p><p>Monday 9:00 am</p><p>Spaces available</p>'; document.querySelector('#programs').append(item); document.querySelector('#more').remove(); };
  </script></main>`);
});

test.before(async () => { await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve)); });
test.after(async () => { await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve())); });

test("renders JavaScript, captures JSON, clicks load more, follows bounded program links, and records evidence", async () => {
  process.env.LOCALPLAY_PLAYWRIGHT_ALLOW_PRIVATE = "1";
  const address = server.address();
  assert(address && typeof address === "object");
  const result = await extractRenderedProvider({ website: `http://127.0.0.1:${address.port}/`, providerName: "Fixture Recreation" });
  assert.equal(result.pagesVisited, 2);
  assert(result.jsonResponsesCaptured >= 1);
  assert.equal(result.loadMoreClicks, 1);
  assert(result.results.some((item) => item.rawContent.includes("Junior Robotics")));
  assert(result.results.some((item) => item.rawContent.includes("Summer Coding Camp")));
  assert(result.results.some((item) => item.rawContent.includes("Watercolour Class")));
  assert(result.results.flatMap((item) => item.evidence).some((item) => item.field === "price" && item.sourceUrl.startsWith("http://127.0.0.1")));
  assert(result.results.every((item) => item.extractionMethod === "playwright-rendered"));
});
