import {train} from "./src/train.mjs";
import {run} from "./src/agent.mjs";
import {cases} from "./src/cases.mjs";
const since=performance.now();
const current=train();
let previous;
self.onmessage=({data})=>{
  const {kind,id}=data;
  try {
    if(kind==="journey") {
      const compact=run(data.request,current);
      const full=compact.trace.spans.length?run(data.request,{...current,mode:"full"}):null;
      self.postMessage({kind,id,compact,full});
    } else if(kind==="replay") {
      previous??=train({version:1});
      const rows=[
        run(cases.late,{...previous,mode:"full"}),
        run(cases.late,{...previous,mode:"compact"}),
        run(cases.late,current)
      ];
      self.postMessage({kind,rows});
    }
  } catch {
    self.postMessage({kind:"error",id});
  }
};
self.postMessage({kind:"ready",parameters:current.parameters,examples:current.conversations,elapsed:performance.now()-since});
