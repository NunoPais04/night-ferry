import {anchor, asClock, serviceMinute, shiftDay, wall} from "./clock.mjs";

// A miniature fictional ferry operator. Times are service-day clocks,
// not stop wall times. 1 = bikes allowed, 2 = not allowed, 0 = unknown.
// The second direction is timetabled 14 minutes later.
const late = {
  work: [["21:30",1],["22:10",2],["22:45",1],["23:35",1],["24:03",2],["24:35",1]],
  fri: [["21:20",1],["22:15",0],["22:45",1],["23:23",1],["23:52",2],["24:10",2],["24:32",1],["25:11",1],["26:04",0]],
  sat: [["21:35",1],["22:25",1],["22:50",2],["23:08",1],["23:50",2],["24:06",2],["24:27",1],["25:20",1],["26:20",2],["26:42",1]],
  sun: [["21:10",1],["22:20",1],["22:55",0],["23:35",2],["24:50",0]],
  special: [["21:15",1],["22:45",0],["23:06",1],["23:55",2],["24:12",2],["24:17",1],["25:05",0],["25:35",1]]
};

const changes = new Map([
  ["2026-01-01","special"],["2026-12-24","special"],["2026-12-25","special"],
  ["2026-12-31","special"],["2027-01-01","special"],["2027-12-24","special"],
  ["2027-12-25","special"],["2027-12-31","special"]
]);
export const ports = Object.freeze({out:["Quay","Dunes"],back:["Dunes","Quay"]});
export const horizon=180;
export const crossing=23;

export function service(day) {
  const pattern=["sun","work","work","work","work","fri","sat"];
  return changes.get(day) ?? pattern[new Date(day+"T12:00:00Z").getUTCDay()];
}
export function roster(day,way) {
  if(!Object.hasOwn(ports,way)) throw new RangeError("Choose one of the two crossings.");
  const name=service(day);
  const items=[];
  for(let n=(name==="special"||name==="sun"?8:6);n<21;n++) {
    items.push([asClock(n*60+10),n%3===0?2:1]);
    if(["work","fri"].includes(name) && [7,8,17,18,19].includes(n)) items.push([asClock(n*60+34),0]);
  }
  return items.concat(late[name]).map(([clock,bikes])=>{
    const minutes=serviceMinute(clock)+(way==="back"?14:0);
    return {serviceDay:day, service:name, time:asClock(minutes), minutes, bikes, way};
  });
}

function candidates(day,lo,hi) {
  // At most a one-hour offset swing in this timetable. Two service days
  // on either side also cover the previous day's after-midnight journeys.
  return [-2,-1,0,1,2].map(n=>shiftDay(day,n)).map(d=>({day:d,start:anchor(d)}))
    .filter(d=>d.start<hi && d.start+48*60>lo);
}
export function departures(start,way) {
  if(start?.kind!=="ok" || !Number.isSafeInteger(start.instant)) throw new TypeError("Resolve the clock first.");
  const lo=start.instant, hi=lo+horizon;
  const rows=[];
  for(const {day,start:zero} of candidates(start.day,lo,hi)) {
    for(const entry of roster(day,way)) {
      const depart=zero+entry.minutes;
      if(depart<lo || depart>=hi) continue;
      const arrive=depart+crossing;
      const id=[way,entry.serviceDay,entry.time].join("/");
      rows.push({id,serviceDay:day,calendar:entry.service,serviceTime:entry.time,depart,arrive,
        from:ports[way][0],to:ports[way][1],departure:wall(depart),arrival:wall(arrive),wait:depart-lo,bikes:entry.bikes});
    }
  }
  return rows.sort((a,b)=>a.depart-b.depart||a.id.localeCompare(b.id,"en"));
}

export function bikeCheck(rows) {
  const permitted=rows.filter(row=>row.bikes===1);
  return {permitted,forbidden:rows.filter(r=>r.bikes===2).length,unknown:rows.filter(r=>r.bikes===0).length};
}
export function pick(rows,which) {
  if(!["first","last"].includes(which)) throw new RangeError("Unknown selection.");
  return (which==="first"?rows[0]:rows.at(-1))??null;
}
