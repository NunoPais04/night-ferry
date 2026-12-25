import {randomBytes} from "node:crypto";
import {run,agentName} from "./agent.mjs";
import {cases} from "./cases.mjs";
import {train} from "./train.mjs";

// All inputs to this module are fixed examples. It has no import path from
// the browser demo, no network code, and accepts no user text or addresses.
const options=Object.freeze({
  wording:[
    {version:1,mode:"full",guard:false},
    {version:1,mode:"compact",guard:false},
    {version:2,mode:"compact",guard:true}
  ],
  context:[
    {version:2,mode:"full",guard:true},
    {version:2,mode:"compact",guard:true}
  ],
  bicycle:[
    {version:2,mode:"compact",guard:false},
    {version:2,mode:"compact",guard:true}
  ]
});
const fixtures={
  wording:cases.late,
  context:cases.bicycle,
  bicycle:{...cases.bicycle,question:"First boat which allows bikes"}
};
export const labCases=Object.freeze(Object.keys(options));
const id=n=>randomBytes(n).toString("hex");
const epoch=n=>(performance.timeOrigin+n)/1000;
const stringify=JSON.stringify;
const msg=(role,content)=>stringify([{role,parts:[{type:"text",content}]}]);
const outcome=r=>r.match?r.match.departure.clock+" "+r.match.from+" to "+r.match.to:r.kind+" ("+r.reason+")";
const opAttrs=(operation,config)=>({
  "gen_ai.operation.name":operation,
  "gen_ai.agent.name":agentName,
  "ferry.revision":config.version,
  "ferry.context":config.mode,
  "ferry.guard":config.guard
});
const timing=(record,trace_id,parent_span_id)=>({
  trace_id,span_id:id(8),parent_span_id,start_timestamp:epoch(record.start),
  timestamp:epoch(record.end),status:"ok",origin:"manual"
});

function addAgent(event,req,config,result) {
  const {trace}=result;
  const root=event.contexts.trace;
  const agent={
    ...timing(trace,root.trace_id,root.span_id),op:"gen_ai.invoke_agent",
    description:"invoke_agent "+agentName,
    data:{
      ...opAttrs("invoke_agent",config),
      "gen_ai.pipeline.name":event.transaction,
      "gen_ai.input.messages":msg("user",req.question),
      "gen_ai.output.messages":msg("assistant",outcome(result)),
      "ferry.input_total":trace.inputTokens,"ferry.output_total":trace.outputTokens,
      "ferry.outcome":result.kind,"ferry.reason":result.reason,
      "ferry.result":result.match?.serviceTime??"no recommendation"
    }
  };
  event.spans.push(agent);
  for(const s of trace.spans) {
    const span=timing(s,root.trace_id,agent.span_id);
    span.op="gen_ai."+s.kind;
    span.data=opAttrs(s.kind,config);
    if(s.kind==="chat") {
      span.description="chat "+trace.model;
      Object.assign(span.data,{
        "gen_ai.provider.name":"night_ferry_local",
        "gen_ai.request.model":trace.model,
        "gen_ai.response.model":trace.model,
        "gen_ai.usage.input_tokens":s.inputTokens,
        "gen_ai.usage.output_tokens":s.outputTokens,
        "gen_ai.usage.total_tokens":s.inputTokens+s.outputTokens,
        "gen_ai.output.messages":msg("assistant",s.action),
        "gen_ai.response.finish_reasons":stringify(["stop"]),
        "ferry.action":s.action,"ferry.turn":s.turn,
        "ferry.action_score":Math.round(10000*s.confidence)/10000
      });
      // Only the first request is a single text message. Subsequent
      // payloads include the tool data, intentionally not exported.
      if(s.turn===0) span.data["gen_ai.input.messages"]=msg("user",req.question);
    } else {
      span.description="execute_tool "+s.tool;
      Object.assign(span.data,{
        "gen_ai.tool.name":s.tool,
        "ferry.turn":s.turn,
        "ferry.context_chars":s.contextChars,
        "ferry.result_summary":stringify(s.summary)
      });
      if(s.tool==="sailings") span.data["gen_ai.tool.call.arguments"]=stringify({
        day:req.day,clock:req.clock,way:req.way,fold:req.fold});
      if(s.tool==="first"||s.tool==="last") span.data["ferry.chosen_time"]=s.summary.serviceTime;
    }
    event.spans.push(span);
  }
}

// One parent transaction per experiment, with sibling agent invocations.
// The spans time the real model and tools. Training is outside each run.
export function laboratory() {
  const policies={1:train({version:1}),2:train({version:2})};
  return function measure(key) {
    if(!labCases.includes(key)) throw new RangeError("Choose a built-in experiment.");
    const event={
      event_id:id(16),type:"transaction",transaction:"night-ferry/"+key,
      transaction_info:{source:"custom"},platform:"javascript",
      environment:"controlled-demo",release:"night-ferry@1.0.0",
      tags:{"experiment":key,"data_kind":"fictional-timetable"},
      contexts:{trace:{trace_id:id(16),span_id:id(8),op:"ferry.compare",status:"ok",origin:"manual"}},
      spans:[],start_timestamp:epoch(performance.now())
    };
    const req=fixtures[key];
    const records=options[key].map(config=>({config,result:run(req,{...policies[config.version],...config})}));
    event.timestamp=epoch(performance.now());
    for(const {config,result} of records) addAgent(event,req,config,result);
    return event;
  };
}

export function asEnvelope(event) {
  const body=stringify(event);
  const bytes=Buffer.byteLength(body,"utf8");
  if(bytes>100000 || event.type!=="transaction") throw new Error("Unexpected payload.");
  const header={event_id:event.event_id,sent_at:new Date().toISOString()};
  return [stringify(header),stringify({type:"transaction",length:bytes}),body,""].join("\n");
}
