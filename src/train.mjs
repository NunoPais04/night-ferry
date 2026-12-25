import {actions,encode,observe,softmax} from "./policy.mjs";
import {examples,corrections} from "./lessons.mjs";
import {departures,bikeCheck,pick} from "./timetable.mjs";
import {resolveClock} from "./clock.mjs";

// Produce labelled observation sequences with the actual tools. The
// exercise dates do not include the holiday, fold or gap evaluation cases.
function trainingSet(version) {
  const vocabulary=new Map();
  const features=[];
  const samples=[];
  const weeks=["2026-04-04","2026-05-01","2026-05-06","2026-08-02"];
  const fleet=weeks.map((day,i)=>departures(resolveClock({day,clock:["17:00","03:15","23:55","11:30"][i]}),i%2?"back":"out"));
  let conversations=0;
  for(const [q,plan] of version===1?examples():[...examples(),...corrections()]) {
    let rows=fleet[conversations++%fleet.length];
    const tape=[];
    const form=conversations%5<2?"full":"compact";
    for(const token of plan) {
      const pairs=[];
      for(const [k,v] of encode(q,tape).x) {
        if(!vocabulary.has(k)) {vocabulary.set(k,features.length);features.push(k);}
        pairs.push([vocabulary.get(k),v]);
      }
      samples.push([pairs,actions.indexOf(token)]);
      if(token==="report"||token==="clarify") break;
      const result=token==="sailings"?rows:token==="bikes"?bikeCheck(rows):pick(rows,token);
      tape.push(observe(token,result,form));
      if(token==="bikes") rows=result.permitted;
    }
  }
  return {features,samples,conversations};
}
export function train({version=2,epochs=28}={}) {
  if(![1,2].includes(version)) throw new RangeError("Unknown model version.");
  if(!Number.isInteger(epochs) || epochs<1 || epochs>100) throw new RangeError("Bad epoch count.");
  const {features,samples,conversations}=trainingSet(version);
  const K=actions.length;
  const matrix=features.map(()=>new Float64Array(K));
  const dots=new Array(K);
  let seed=127;
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  for(let epoch=0;epoch<epochs;epoch++) {
    for(let i=samples.length-1;i>0;i--) {
      const j=Math.floor(random()*(i+1));
      const swap=samples[i];samples[i]=samples[j];samples[j]=swap;
    }
    const step=.19/(1+.075*epoch);
    for(const [pairs,y] of samples) {
      dots.fill(0);
      for(const [i,x] of pairs) for(let j=0;j<K;j++) dots[j]+=x*matrix[i][j];
      const prob=softmax(dots);
      prob[y]--;
      for(const [i,x] of pairs) for(let j=0;j<K;j++) matrix[i][j]-=step*x*prob[j];
    }
  }
  const table=new Map(features.map((key,i)=>[key,Array.from(matrix[i],v=>Math.round(v*1e6)/1e6)]));
  return {version,table,conversations,samples:samples.length,parameters:K*table.size,epochs};
}
