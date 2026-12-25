import {train} from "./src/train.mjs";
import {run} from "./src/agent.mjs";
import {cases} from "./src/cases.mjs";
import {holdout} from "./test/corpus.mjs";

function stats(values) {
  const arr=[...values].sort((a,b)=>a-b);
  const pct=p=>Number(arr[Math.ceil(arr.length*p)-1].toFixed(4));
  return {runs:arr.length,medianMs:pct(.50),p95Ms:pct(.95)};
}
function evaluate(model,guard,mode) {
  let correct=0,abstained=0,wrong=0;
  for(const [which,bike,question] of holdout) {
    const r=run({...cases.bicycle,question},{...model,guard,mode});
    if(r.kind==="clarify") abstained++;
    else if(r.which===which&&!!r.access===bike&&r.kind==="sailing") correct++;
    else wrong++;
  }
  return {model:model.version,mode,guard,correct,abstained,wrong};
}
const begin=performance.now();
const v2=train(),trained=performance.now()-begin;
const v1=train({version:1});
const tests=[];
for(const [model,guard] of [[v1,false],[v2,false],[v2,true]]) for(const mode of ["full","compact"]) {
  tests.push(evaluate(model,guard,mode));
}
const performanceReport={};
for(const name of ["bicycle","rush","late","unknown"]) {
  const values={full:[],compact:[]};
  const info={};
  for(let i=0;i<220;i++) {
    // Alternate order. Discard the first 20 pairs without modifying clocks.
    for(const mode of i%2?["compact","full"]:["full","compact"]) {
      const r=run(cases[name],{...v2,mode});
      const t=r.trace;
      if(i>=20) values[mode].push(t.end-t.start);
      info[mode]={choice:r.match?.serviceTime??r.kind,input:t.inputTokens,output:t.outputTokens};
    }
    if(info.full.choice!==info.compact.choice) throw new Error("Result changed in "+name);
  }
  performanceReport[name]=Object.fromEntries(["full","compact"].map(mode=>[mode,{...info[mode],...stats(values[mode])}]));
}
console.log(JSON.stringify({version:process.version,platform:process.platform,arch:process.arch,
  trainingMs:Number(trained.toFixed(2)),tests,performanceReport},null,2));
