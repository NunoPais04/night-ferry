import {cases} from "./src/cases.mjs";
import {ports} from "./src/timetable.mjs";
const by=id=>document.getElementById(id);
const show=(id,text)=>{by(id).textContent=text;};
const el=(tag,text)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;return e;};
const buttonSet=key=>[...document.querySelectorAll("button[data-"+key+"]")];
const settings=["day","clock","way","question","fold"];
const read=()=>Object.fromEntries(settings.map(k=>[k,by(k).value.trim()]));
const choice=(key,name)=>buttonSet(key).forEach(b=>b.setAttribute("aria-pressed",String(b.dataset[key]===name)));
const printDate=day=>new Date(day+"T12:00Z").toLocaleDateString("en-GB",{day:"numeric",month:"short",timeZone:"UTC"});
const num=n=>n.toLocaleString("en-US");
const ms=n=>n<.01?"<0.01 ms":n.toFixed(2)+" ms";
const nameOf={sailings:"Find sailings",bikes:"Check bike policy",first:"Pick earliest",last:"Pick latest",report:"Return result",clarify:"Ask for detail"};
const bikeLabels=["Unknown","Allowed","No bikes"];
const offset=o=>o===60?"UTC+1":"UTC+0";
let version=0,pair=null,w=null,request=null,ready=false;

function facts(labels,values) {
  labels.forEach((v,i)=>show(["k1","k2","k3"][i],v));
  values.forEach((v,i)=>show(["board","arrival","bike"][i],v));
}

function render(result) {
  const {kind,match,rows,access,away,which}=result;
  const [from,to]=ports[request.way];
  show("route",from+" → "+to);
  by("when").classList.toggle("short",!match);
  by("foldrow").hidden=kind!=="fold"&&request.fold==="ask";
  by("manifest").hidden=!rows.length;
  if(rows.length) board(rows,match);
  if(!match) {
    const fail={
      gap:["Clock change","Time skipped","Lisbon skips this time when the clocks move forward. Choose a time before 01:00 or from 02:00."],
      fold:["Clock change","Two times","Lisbon turns the clocks back. Choose the first or second occurrence above to distinguish these sailings."],
      clarify:["Try again","Please rephrase","Ask for the first or last boat. To filter for a bike, try “Next ferry with a bicycle”. Use the controls for date and time."],
      none:["Three-hour window","No match",access&&rows.length?"No crossing here explicitly allows bicycles. An unknown policy is never treated as permission.":"There are no departures in these three hours. Try another starting time."]
    };
    const [label,word,description]=fail[kind];
    show("label",label);show("when",word);show("reason",description);
    facts(["From","Date","Departures"],[request.clock,printDate(request.day),kind==="none"?String(rows.length):"—"]);
    return;
  }
  show("label",(which==="first"?"Next":"Last")+" ferry · "+match.wait+" min wait");
  show("when",match.departure.clock);
  facts(["Board","Arrival","Bicycles"],[printDate(match.departure.day),match.arrival.clock+(match.departure.day!==match.arrival.day?" +1d":""),bikeLabels[match.bikes]]);
  const changed=match.departure.offset!==match.arrival.offset;
  const zone=changed||request.fold!=="ask"||away.offset!==match.departure.offset;
  const policy=access?" "+access.permitted+" of "+rows.length+" crossings explicitly allow bikes.":"";
  const time=match.serviceDay!==match.departure.day || match.departure.clock!==match.serviceTime
    ?"Listed as "+match.serviceTime+" on "+printDate(match.serviceDay)+" in the service timetable."
    :"The crossing takes 23 minutes. This is the "+(which==="last"?"latest":"first")+" match in your three-hour window.";
  const detail=zone?" Board at "+offset(match.departure.offset)+" and arrive at "+offset(match.arrival.offset)+".":"";
  show("reason",time+policy+detail);
}

function board(rows,match) {
  show("manifest-title","Departure board · "+rows.length+" in the next 3 hours");
  const table=el("table"),header=table.createTHead().insertRow();
  for(const label of ["Leaves","Arrives","Timetable","Bikes"]) {
    const cell=el("th",label);cell.scope="col";header.append(cell);
  }
  const body=table.createTBody();
  for(const r of rows) {
    const row=body.insertRow(), active=match?.id===r.id;
    if(active)row.className="chosen";
    for(const text of [(active?"✓ ":"")+r.departure.clock+" "+offset(r.departure.offset),
        r.arrival.clock+" "+offset(r.arrival.offset),printDate(r.serviceDay)+" · "+r.serviceTime,bikeLabels[r.bikes]]) row.insertCell().textContent=text;
  }
  by("list").replaceChildren(table);
}

function describe(s) {
  if(s.kind==="chat") return num(s.inputTokens)+" in · "+s.outputTokens+" out · "+(s.confidence*100).toFixed(1)+"% score";
  const m=s.summary;
  if(s.tool==="sailings") return m.available+" in the time window";
  if(s.tool==="bikes") return m.permitted+" allowed · "+m.forbidden+" banned · "+m.unknown+" unknown";
  return m.candidates+" eligible · "+m.serviceTime;
}
function renderTrace(mode) {
  choice("mode",mode);
  const a=pair.compact.trace,b=pair.full?.trace;
  by("comparison").hidden=!b;
  if(!b) {
    show("context","The input check asked for clarification before any model or tool call.");
    return;
  }
  const same=pair.full.kind===pair.compact.kind&&pair.full.match?.id===pair.compact.match?.id;
  const difference=b.inputTokens-a.inputTokens;
  const savings=difference>0?"The summary saved "+num(difference)+" input tokens ("+(100*difference/b.inputTokens).toFixed(1)+"%).":"No input tokens saved in this comparison.";
  show("context",savings+(same?" Both runs returned the same result.":" This time the two runs disagree. The card shows the summary run."));
  const t=pair[mode].trace;
  const tools=t.spans.filter(s=>s.kind==="execute_tool").length;
  show("input",num(t.inputTokens));show("output",num(t.outputTokens));
  show("tools",String(tools));show("elapsed",ms(t.end-t.start));
  const order=by("spans");order.replaceChildren();
  for(const s of t.spans) {
    const li=el("li");
    li.className=s.kind==="chat"?"trace":"trace tool";
    li.append(el("b",s.kind==="chat"?"Model":"Tool"),el("strong",nameOf[s.tool??s.action]),
      el("span",describe(s)),el("code",ms(s.end-s.start)));
    order.append(li);
  }
}

function journey(name=null) {
  if(name) {
    for(const key of settings)by(key).value=cases[name][key];
    by("foldrow").hidden=true;
  }
  if(!ready||!by("plan").reportValidity())return;
  request=read();
  if(!request.question) {show("dirty","Write a question to continue.");by("question").focus();return;}
  choice("case",name);
  by("submit").disabled=true;
  show("dirty","Looking up crossings…");
  w.postMessage({kind:"journey",request,id:++version});
}
function explain(rows) {
  const target=by("replays");
  target.hidden=false;
  target.replaceChildren(el("strong","“"+cases.late.question+"”"),el("p","The question asks when the last boat leaves. The search starts at 00:09 on 26 December."));
  for(const row of rows) {
    const t=row.trace;
    const choice=t.spans.find(s=>s.action==="first"||s.action==="last");
    const line=el("p");
    line.append(el("strong","v"+t.version+" · "+(t.mode==="full"?"full":"summary")+" → "+row.match.departure.clock+"  "),
      document.createTextNode(" Chose "+choice.action+" ("+(100*choice.confidence).toFixed(1)+"% score). "+num(t.inputTokens)+" input tokens."));
    target.append(line);
  }
  target.append(el("p","Reducing context alone kept the wrong answer. The second model learned from pairs of questions that differ by a single word, such as “primeira” and “última”. Scores are model outputs, not calibrated probabilities."));
  by("replay").disabled=false;
}
by("plan").addEventListener("submit",event=>{event.preventDefault();journey();});
by("plan").addEventListener("input",e=>{
  if(["day","clock"].includes(e.target.id)){by("fold").value="ask";by("foldrow").hidden=true;}
  choice("case",null);
  if(ready) {++version;by("submit").disabled=false;show("dirty","Press Find ferry to update the result.");}
});
for(const button of buttonSet("case"))button.addEventListener("click",()=>journey(button.dataset.case));
for(const button of buttonSet("mode"))button.addEventListener("click",()=>renderTrace(button.dataset.mode));
by("replay").addEventListener("click",()=>{by("replay").disabled=true;w.postMessage({kind:"replay"});});
by("about").addEventListener("click",()=>by("method").showModal());
by("close").addEventListener("click",()=>by("method").close());
function inactive() {
  ready=false;show("status","Unavailable");
  show("when","—");show("route","Model unavailable");
  show("reason","Open the demo through its website or local server. Refresh to try again.");
  by("submit").disabled=true;by("replay").disabled=true;
}
by("manifest").hidden=true;
for(const b of buttonSet("case")) b.disabled=true;
try {
  w=new Worker(new URL("./worker.mjs",import.meta.url),{type:"module"});
  w.addEventListener("error",inactive);
  w.addEventListener("message",({data})=>{
    if(data.kind==="ready"){
      ready=true;show("status","Model ready");
      show("fit",num(data.parameters)+" parameters · "+data.examples+" training conversations including repetitions · "+Math.round(data.elapsed)+" ms to fit here.");
      for(const b of buttonSet("case"))b.disabled=false;
      by("replay").disabled=false;
      by("submit").disabled=false;
      journey(settings.every(k=>read()[k]===cases.bicycle[k])?"bicycle":null);
    } else if(data.kind==="replay") explain(data.rows);
    else if(data.id===version){
      by("submit").disabled=false;
      if(data.kind==="error"){show("dirty","Check your time and type a short question on one line.");return;}
      show("dirty","");pair=data;
      render(data.compact);renderTrace("compact");
    }
  });
} catch {inactive();}
