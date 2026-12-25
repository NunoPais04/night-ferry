import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {once} from "node:events";
import {serve} from "../serve.mjs";
const source=f=>readFileSync(new URL("../"+f,import.meta.url),"utf8");

test("static browser application links resolve and have no outbound channel",()=>{
  const text=source("index.html"),app=source("app.mjs");
  const ids=[...text.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
  assert.equal(new Set(ids).size,ids.length);
  for(const [,key] of app.matchAll(/\b(?:by|show)\("([A-Za-z0-9-]+)"/g)) assert.ok(ids.includes(key),key);
  for(const key of ["k1","k2","k3","board","arrival","bike","day","clock","question","way","fold"])assert.ok(ids.includes(key));
  assert.match(text,/connect-src 'none'/);
  for(const f of ["app.mjs","worker.mjs","src/agent.mjs","src/policy.mjs","src/train.mjs","src/clock.mjs","src/timetable.mjs"]) {
    assert.doesNotMatch(source(f),/fetch\(|WebSocket|XMLHttpRequest|sendBeacon|localStorage|innerHTML|eval\(/);
  }
  for(const name of ["mark.svg","harbour.svg"]) assert.doesNotMatch(source(name),/<script|<foreignObject|href="(?!#)/);
});
test("loopback server exposes the static demo only",async t=>{
  const server=serve();
  await new Promise((resolve,reject)=>server.once("error",reject).listen(0,"127.0.0.1",resolve));
  t.after(async()=>{const closed=once(server,"close");server.close();server.closeAllConnections();await closed;});
  const base="http://127.0.0.1:"+server.address().port;
  const get=(p,opt)=>fetch(base+p,{redirect:"error",...opt});
  for(const f of ["/","/index.html","/app.mjs","/worker.mjs","/style.css","/harbour.svg",
    "/mark.svg","/src/train.mjs","/src/agent.mjs","/src/timetable.mjs","/src/cases.mjs","/src/clock.mjs","/src/lessons.mjs","/src/policy.mjs"]) {
    const r=await get(f);
    assert.equal(r.status,200);
    assert.match(r.headers.get("content-security-policy"),/frame-ancestors 'none'/);
    assert.equal(await r.text(),source(f==="/"?"index.html":f.slice(1)));
  }
  for(const f of ["/serve.mjs","/lab.mjs","/src/lab.mjs","/test/corpus.mjs","/.git/config","/index.html?query","/unknown"]) {
    assert.equal((await get(f)).status,404);
  }
  assert.equal((await get("/",{headers:{origin:"https://example.com"}})).status,403);
  assert.equal((await get("/",{method:"POST"})).status,404);
  assert.equal((await get("/",{method:"HEAD"})).status,200);
});
