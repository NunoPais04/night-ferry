// Wall clocks are in Europe/Lisbon. All arithmetic after resolving a wall time
// is in elapsed minutes since the Unix epoch, independent of the host's TZ.
export const zone = "Europe/Lisbon";
const fmt = new Intl.DateTimeFormat("en-GB", {
  timeZone: zone, calendar:"iso8601", numberingSystem:"latn",
  year:"numeric", month:"2-digit", day:"2-digit", hour:"2-digit",
  minute:"2-digit", hourCycle:"h23"
});

const pad = n => String(n).padStart(2, "0");
export const asClock = minute => pad(Math.floor(minute/60)) + ":" + pad(minute%60);

function dateKey(value) {
  if(typeof value !== "string" || !/^202[5-8]-\d\d-\d\d$/.test(value)) throw new RangeError("Choose a date in the timetable.");
  const zero = Date.parse(value+"T00:00:00Z");
  if(!Number.isFinite(zero) || new Date(zero).toISOString().slice(0,10)!==value) throw new RangeError("That date does not exist.");
  return zero / 60000;
}

export function shiftDay(day, n) {
  return new Date((dateKey(day) + n*1440)*60000).toISOString().slice(0,10);
}

export function wall(minute) {
  const part = {};
  for(const {type,value} of fmt.formatToParts(minute*60000)) if(type!=="literal") part[type]=value;
  const day = [part.year,part.month,part.day].join("-");
  const clock = part.hour+":"+part.minute;
  const diff = dateKey(day)+Number(part.hour)*60+Number(part.minute)-minute;
  return {day,clock,offset:diff};
}

// In Lisbon in 2025–28, legal time is either UTC or UTC+1. Test both
// candidates against the runtime's time-zone data. Never invent a gap time.
export function occurrences(day,clock) {
  const zero = dateKey(day);
  if(typeof clock!=="string" || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(clock)) throw new RangeError("Use a clock time from 00:00 to 23:59.");
  const base = zero + Number(clock.slice(0,2))*60 + Number(clock.slice(3));
  return [base-60,base].filter(minute=>{
    const loc=wall(minute);
    return loc.day===day && loc.clock===clock;
  });
}

export function resolveClock({day,clock,fold="ask"}) {
  if(typeof day!=="string" || day<"2026-01-01" || day>"2027-12-31") throw new RangeError("Use a date in 2026 or 2027.");
  if(!["ask","earlier","later"].includes(fold)) throw new RangeError("Unknown clock preference.");
  const options=occurrences(day,clock);
  if(!options.length) return {kind:"gap"};
  if(options.length===2 && fold==="ask") return {kind:"fold"};
  const instant=fold==="later"?options.at(-1):options[0];
  return {kind:"ok",instant,...wall(instant)};
}

// GTFS Time is measured from "noon minus 12h" in the service time zone.
// This need not be the same as the local midnight on the date in question.
export function anchor(day) {
  const noon=occurrences(day,"12:00");
  if(noon.length!==1) throw new RangeError("The service day has no unique noon.");
  return noon[0]-720;
}

export function serviceMinute(text) {
  if(typeof text!=="string" || !/^(?:[0-3]\d|4[0-7]):[0-5]\d$/.test(text)) throw new RangeError("Use a service time under 48 hours.");
  return 60*Number(text.slice(0,2))+Number(text.slice(3));
}
