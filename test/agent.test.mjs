import test from "node:test";
import assert from "node:assert/strict";
import {train} from "../src/train.mjs";
import {predict,tokens,observe,encode} from "../src/policy.mjs";
import {run} from "../src/agent.mjs";
import {examples,corrections} from "../src/lessons.mjs";
import {cases} from "../src/cases.mjs";
import {holdout} from "./corpus.mjs";

const v1=train({version:1}),v2=train();
const agent=(req,config={})=>run(req,{...v2,...config});
const chat=t=>t.trace.spans.filter(k=>k.kind==="chat");
const path=t=>chat(t).map(k=>k.action);

test("two local models, all parameters fitted, bounded vocabulary",()=>{
  assert.deepEqual([v1.version,v1.samples,v1.parameters],[1,2080,5634]);
  assert.deepEqual([v2.version,v2.samples,v2.parameters],[2,3186,6780]);
  assert.ok([...v2.table.values()].every(row=>row.length===6 && row.every(Number.isFinite)));
  assert.throws(()=>train({version:3}));
  assert.throws(()=>train({epochs:0}));
});
test("fixed seed makes the same weights across two fits",()=>{
  assert.deepEqual(train().table,v2.table);
});
test("none of the 64 labelled prompts or the diagnostic pair leaks into training",()=>{
  const keys=new Set([...examples(),...corrections()].map(([q])=>tokens(q).filter(w=>/[a-z]/.test(w)).join(" ")));
  for(const q of [...holdout.map(r=>r[2]),cases.late.question,cases.first.question]) {
    assert.ok(!keys.has(tokens(q).filter(w=>/[a-z]/.test(w)).join(" ")),q);
  }
  assert.equal(new Set(holdout.map(r=>r[2])).size,64);
});
test("actual token accounting includes message boundaries and replayed actions",()=>{
  assert.deepEqual(tokens("Bici, às 2?"),["bici",",","as","2","?"]);
  const h=[observe("sailings",[{}],"compact")];
  assert.equal(encode("Next!",h).size,1+2+3+7);
  const a=predict(v2.table,"bicycle?",[]);
  assert.equal(a.outputTokens,1);
  assert.equal(a.inputTokens,3);
  assert.equal(a.action,"sailings");
});
test("faithfully reproduce v1's wrong endpoint, independent of JSON projection",()=>{
  for(const mode of ["full","compact"]) {
    const earlier=agent(cases.late,{...v1,mode});
    assert.equal(earlier.match.serviceTime,"24:12");
    assert.ok(chat(earlier)[1].confidence<.45);
    assert.deepEqual(path(earlier),["sailings","first","report"]);
    const fix=agent(cases.late,{mode});
    assert.deepEqual(path(fix),["sailings","last","report"]);
    assert.equal(fix.match.serviceTime,"25:35");
    assert.equal(agent(cases.first,{mode}).match.serviceTime,"24:12");
  }
});
test("a bicycle request uses three real tools and a four-turn policy",()=>{
  const t=agent(cases.bicycle);
  assert.deepEqual(path(t),["sailings","bikes","first","report"]);
  assert.deepEqual(t.access,{permitted:2,unknown:1,forbidden:1});
  assert.equal(t.match.wait,8);
  assert.equal(t.match.bikes,1);
  assert.equal(t.trace.outputTokens,4);
  assert.equal(t.trace.spans.length,7);
});
test("no guessed times or unjustified bike capability",()=>{
  const t=agent(cases.unknown);
  assert.equal(t.match,null);
  assert.equal(t.kind,"none");
  assert.equal(t.access.unknown,1);
  for(const key of ["gap","fold"]) {
    const result=agent(cases[key]);
    assert.equal(result.kind,key);
    assert.equal(result.trace.spans.length,0);
    assert.equal(result.match,null);
  }
  const f1=agent({...cases.fold,fold:"earlier"}),f2=agent({...cases.fold,fold:"later"});
  assert.notEqual(f1.match.id,f2.match.id);
  assert.equal(f1.match.departure.clock,f2.match.departure.clock);
});
test("out of scope, conflicting and unsupported requests abstain",()=>{
  for(const question of ["What fare do I pay?","Book a bike slot","first and last ferry","first boat without my bike",
    "A que horas chega o autocarro","levar o carro no ferry","boat at 23:59","What is the next train?","cat on next ferry","weather?"]) {
    const t=agent({...cases.plain,question});
    assert.equal(t.kind,"clarify",question);
    assert.equal(t.match,null);
  }
});
test("invalid inputs do not reach the model",()=>{
  for(const question of [""," ",null,{},"boat\rport","b".repeat(161)]) {
    assert.throws(()=>agent({...cases.plain,question}));
  }
  assert.throws(()=>agent({...cases.plain,way:"toString"}));
  assert.throws(()=>agent(cases.plain,{mode:"unexpected"}));
  assert.throws(()=>agent(cases.plain,{table:[]}));
});
test("bounded trace, sorted spans, no raw question in trace",()=>{
  for(const x of Object.values(cases)) {
    const {trace}=agent(x);
    assert.ok(!JSON.stringify(trace).includes(x.question));
    let now=trace.start;
    for(const s of trace.spans) {
      assert.ok(s.start>=now && s.end>=s.start && s.end<=trace.end);
      now=s.end;
    }
    assert.ok(trace.spans.length<=10);
    assert.equal(trace.inputTokens,chat({trace}).reduce((a,c)=>a+c.inputTokens,0));
    assert.equal(trace.outputTokens,chat({trace}).length);
  }
});
test("both history encodings agree on this regression set, with abstentions visible",()=>{
  for(const [model,guard,counts] of [[v1,false,[52,12,0]],[v2,false,[59,5,0]],[v2,true,[59,0,5]]]) {
    for(const mode of ["full","compact"]) {
      const actual=[0,0,0];
      for(const [choice,bicycle,question] of holdout) {
        const t=agent({...cases.bicycle,question},{...model,mode,guard});
        if(t.kind==="clarify") actual[2]++;
        else if(t.kind==="sailing" && t.which===choice && !!t.access===bicycle) actual[0]++;
        else actual[1]++;
      }
      assert.deepEqual(actual,counts);
    }
  }
});
test("compact messages save input without changing the displayed timetable",()=>{
  for(const key of ["bicycle","first","late","rush","unknown","plain"]) {
    const raw=agent(cases[key],{mode:"full"});
    const tight=agent(cases[key]);
    assert.deepEqual(raw.match,tight.match);
    assert.deepEqual(raw.rows,tight.rows);
    assert.deepEqual(path(raw),path(tight));
    assert.ok(raw.trace.inputTokens>tight.trace.inputTokens);
  }
});
