import test from "node:test";
import assert from "node:assert/strict";
import {asEnvelope,laboratory,labCases} from "../src/lab.mjs";

const measure=laboratory();
const results=labCases.map(measure);
const parents=e=>e.spans.filter(s=>s.op==="gen_ai.invoke_agent");
test("three bounded transaction envelopes, no DSN or personal payload",()=>{
  assert.equal(results.length,3);
  assert.throws(()=>measure("https://example.com"));
  assert.throws(()=>measure("__proto__"));
  for(const event of results) {
    const packet=asEnvelope(event);
    const [head,item,body,tail]=packet.split("\n");
    assert.equal(JSON.parse(head).event_id,event.event_id);
    assert.deepEqual(JSON.parse(item),{type:"transaction",length:Buffer.byteLength(body)});
    assert.equal(tail,"");
    const unsafe=/https?:|@[^0-9]|cookie|[a-z]:\\|auth_token|api_key|sentry_key|dsn|(?:[A-Za-z0-9]+[.])+exe\b/i;
    assert.ok(unsafe.test("unexpected.exe"));
    assert.ok(unsafe.test("api_key"));
    assert.equal(packet.match(unsafe)?.[0],undefined);
    assert.deepEqual(JSON.parse(body),event);
  }
});
test("timestamps and ancestry form a real nested trace",()=>{
  const ids=new Set();
  for(const event of results) {
    const top=event.contexts.trace;
    assert.ok(event.timestamp>event.start_timestamp);
    const known=new Map([[top.span_id,event]]);
    assert.match(top.trace_id,/^[0-9a-f]{32}$/);
    for(const s of event.spans) {
      const parent=known.get(s.parent_span_id);
      assert.ok(parent && s.start_timestamp>=parent.start_timestamp && s.timestamp<=parent.timestamp && s.timestamp>=s.start_timestamp);
      assert.equal(top.trace_id,s.trace_id);
      assert.match(s.span_id,/^[0-9a-f]{16}$/);
      assert.equal(ids.has(s.span_id),false);
      ids.add(s.span_id);known.set(s.span_id,s);
      assert.equal(s.op,"gen_ai."+s.data["gen_ai.operation.name"]);
      if(s.op==="gen_ai.execute_tool") assert.ok(s.data["gen_ai.tool.name"]);
    }
  }
});
test("token totals counted on model calls only",()=>{
  for(const event of results) for(const agent of parents(event)) {
    const calls=event.spans.filter(s=>s.parent_span_id===agent.span_id&&s.op==="gen_ai.chat");
    assert.ok(calls.length>0);
    for(const kind of ["input","output"]) {
      const key="gen_ai.usage."+kind+"_tokens";
      assert.equal(calls.reduce((sum,c)=>sum+c.data[key],0),agent.data["ferry."+kind+"_total"]);
      assert.equal(Object.hasOwn(agent.data,key),false);
    }
    for(const c of calls) assert.equal(c.data["gen_ai.usage.total_tokens"],c.data["gen_ai.usage.input_tokens"]+1);
  }
});
test("the observed outcomes isolate training, context, and guard changes",()=>{
  const [a,b,c]=results.map(e=>parents(e).map(x=>x.data));
  assert.deepEqual(a.map(s=>s["ferry.result"]),["24:12","24:12","25:35"]);
  assert.deepEqual(b.map(s=>s["ferry.input_total"]),[2796,112]);
  assert.deepEqual(c.map(s=>s["ferry.outcome"]),["sailing","clarify"]);
  assert.equal(c[1]["ferry.reason"],"missing constraint");
});
