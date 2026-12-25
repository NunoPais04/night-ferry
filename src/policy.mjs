// A conditional maximum-entropy language model with a six-token output
// vocabulary. It reads a sequence of messages and predicts one action.
// The operation is deliberately tiny: no remote calls and no hidden tokenizer.
export const actions=Object.freeze(["sailings","bikes","first","last","report","clarify"]);
export const cleanWords=text=>text.normalize("NFKD").replace(/\p{M}/gu,"").toLowerCase();
export function tokens(text) {
  return cleanWords(text).match(/[\p{L}]+|[0-9]+|[^\s]/gu)??[];
}

export function compress(tool,value) {
  if(tool==="sailings") return {count:value.length};
  if(tool==="bikes") return {count:value.permitted.length};
  if(tool==="first"||tool==="last") return {selected:value!==null};
  throw new RangeError("Unknown observation type.");
}

export function observe(tool,value,mode) {
  const view=mode==="compact"?compress(tool,value):value;
  return {tool, content:JSON.stringify(view)};
}

export function encode(question,history) {
  const phase=history.at(-1)?.tool??"start";
  const terms=tokens(question);
  // One reserved token starts each user, assistant and tool message.
  // The model's previous action is itself one token when replayed.
  let size=terms.length+1;
  const x=new Map();
  x.set("bias",.65);
  x.set("after/"+phase,2);
  for(const w of new Set(terms)) {
    if(!/\p{L}/u.test(w)) continue;
    x.set("q/"+w,.65);
    x.set(phase+"/"+w,1);
  }
  for(const {tool,content} of history) {
    const seen=new Map();
    const parts=tokens(content);
    size+=3+parts.length;
    for(const word of parts) seen.set(word,(seen.get(word)??0)+1);
    // Keep numbers and punctuation. This is a bag of the observed tokens
    // per role, length normalized to prevent big JSON results dominating.
    for(const [w,n] of seen) x.set("obs/"+tool+"/"+w,.36*n/Math.max(1,parts.length));
    x.set("call/"+tool,1);
  }
  return {x,size};
}

export function softmax(scores) {
  const max=Math.max(...scores);
  const a=scores.map(v=>Math.exp(v-max));
  const sum=a.reduce((n,x)=>n+x,0);
  return a.map(x=>x/sum);
}
export function predict(table,question,history) {
  const {x,size}=encode(question,history);
  const scores=actions.map(()=>0);
  for(const [k,v] of x) {
    const weights=table.get(k);
    if(weights) for(let j=0;j<scores.length;j++) scores[j]+=weights[j]*v;
  }
  const distribution=softmax(scores);
  const confidence=Math.max(...distribution);
  const action=actions[distribution.indexOf(confidence)];
  return {action,confidence,inputTokens:size,outputTokens:1};
}
