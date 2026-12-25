import {resolveClock} from "./clock.mjs";
import {bikeCheck,departures,pick,ports} from "./timetable.mjs";
import {cleanWords,observe,predict} from "./policy.mjs";

export const agentName="Night Ferry";
export const modes=Object.freeze(["full","compact"]);

function supported(question) {
  const clean=cleanWords(question);
  // A deliberately narrow interpreter. Never claim a seat, live status,
  // price, or carriage of a pet. Negations and competing goals need a human.
  if(/\b(?:no bike|without|without a|nao|sem|not|instead|except|never|cancel\w*|book\w*|reserv\w*|reservar|dog\w*|cat|cao|caes|animal|pet|ticket\w*|preco|price|cost\w*|tarifa|bilhete\w*|custa|fare|how much|weather|pay|buy|chuva|comprar|amanha|tomorrow|train|bus|tram|autocarro|airpor\w*|live|late by|delay\w*|wheelchair|accessible|acessivel|scooter|moto|car|carro)\b/.test(clean)) return false;
  if(/\d/.test(clean)) return false; // The travel time belongs in the controls.
  return /\b(?:ferry|boat|sailing|crossing|departure|boat[s]?|barcos?|lancha|ferries|travessia|partida|saida|next|first|last|soonest|earliest|latest|final|ultim[oa]|primeir[oa]|proxim[oa]|bike\w*|bici\w*|bicycle\w*|cycle|cyclists?|ciclistas?|leave|ir|late|tarde)\b/.test(clean);
}
// An independent postcondition, not a second routing algorithm. It may
// decline a decision; it cannot change the proposed tool or pick a vessel.
function checkDecision(action,asked,filtered) {
  const bike=/\b(?:bikes?|bicycles?|cycles?|cyclists?|ciclistas?|bicis?|bicicletas?)\b/.test(asked);
  const first=/\b(?:first|next|earliest|soonest|primeir[oa]|proxim[oa]|seguinte|cedo)\b/.test(asked);
  const last=/\b(?:last|latest|final|ultim[oa]s?|tarde|late)\b|\bate que horas\b/.test(asked);
  if(action==="bikes"&&!bike) return "invented constraint";
  if(action==="first"||action==="last") {
    if(filtered!==bike) return "missing constraint";
    if(action==="first"&&last || action==="last"&&first) return "order conflict";
  }
  return "";
}

export function run(request,{table,version=2,mode="compact",guard=version===2}={}) {
  if(!(table instanceof Map)||!modes.includes(mode)||![1,2].includes(version)) throw new TypeError("Invalid policy configuration.");
  const {question,way}=request;
  if(typeof question!=="string"||!question.trim()||question.length>160||/[\u0000-\u001f\u007f]/.test(question)) throw new RangeError("Enter one short sentence.");
  if(!Object.hasOwn(ports,way)) throw new RangeError("Choose a crossing.");
  const begin=performance.now();
  const trace={version,mode,model:"pier-six-v"+version,start:begin,origin:performance.timeOrigin,spans:[]};
  const history=[];
  let inputTokens=0,outputTokens=0;
  let rows=null,match=null,which=null,kept=null,access=null;
  const away=resolveClock(request);
  function finish(kind,reason) {
    trace.end=performance.now();
    trace.inputTokens=inputTokens;
    trace.outputTokens=outputTokens;
    trace.outcome=kind;
    return {kind,reason,match:kind==="sailing"?match:null,which,access,away,rows:rows??[],trace};
  }
  if(away.kind!=="ok") return finish(away.kind,"clock");
  if(!supported(question)) return finish("clarify","scope");
  for(let turn=0;turn<5;turn++) {
    const start=performance.now();
    const prediction=predict(table,question,history);
    const end=performance.now();
    const {action}=prediction;
    inputTokens+=prediction.inputTokens;
    outputTokens+=prediction.outputTokens;
    trace.spans.push({kind:"chat",start,end,turn,...prediction});
    if(action==="clarify") return finish("clarify","model");
    if(guard) {
      const problem=checkDecision(action,cleanWords(question),!!access);
      if(problem) return finish("clarify",problem);
      if(prediction.confidence<.45) return finish("clarify","uncertain");
    }
    if(action==="report") {
      if(!which) return finish("clarify","missing selection");
      return finish(match?"sailing":"none",match?"selected":access?"bicycle":"no departures");
    }
    const before=performance.now();
    let result,summary;
    if(action==="sailings" && rows===null) {
      rows=departures(away,way);
      kept=rows;
      result=rows;
      summary={available:rows.length};
    } else if(action==="bikes" && rows!==null && !access && !which) {
      result=bikeCheck(rows);
      kept=result.permitted;
      access=summary={permitted:kept.length,unknown:result.unknown,forbidden:result.forbidden};
    } else if((action==="first"||action==="last") && kept && !which) {
      which=action;
      match=result=pick(kept,action);
      summary={candidates:kept.length,serviceTime:match?.serviceTime??"none"};
    } else return finish("clarify","invalid order");
    const after=performance.now();
    const message=observe(action,result,mode);
    history.push(message);
    trace.spans.push({kind:"execute_tool",tool:action,turn,start:before,end:after,
      summary,contextChars:message.content.length});
  }
  return finish("clarify","turn limit");
}
