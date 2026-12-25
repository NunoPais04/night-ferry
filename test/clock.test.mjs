import test from "node:test";
import assert from "node:assert/strict";
import {serviceMinute,asClock,anchor,wall,occurrences,resolveClock} from "../src/clock.mjs";
import {departures,bikeCheck,pick,roster,service} from "../src/timetable.mjs";
const query=(day,clock,way="out",fold)=>departures(resolveClock({day,clock,fold}),way);

test("GTFS hours may exceed a day, ordinary form times may not",()=>{
  assert.equal(serviceMinute("24:17"),1457);
  for(const s of ["48:00","00:60","7:10","00:1","-1:00",null,[]]) assert.throws(()=>serviceMinute(s),RangeError);
  for(let i=0;i<2880;i++) assert.equal(serviceMinute(asClock(i)),i);
  assert.throws(()=>occurrences("2026-04-04","24:17"));
});
test("civil time is validated without rolling the date",()=>{
  for(const day of ["2026-02-29","2027-14-03","2026-04-31","2025-01-01","2026-10-25/"]) assert.throws(()=>resolveClock({day,clock:"12:00"}));
  assert.throws(()=>resolveClock({day:"2026-10-25",clock:"01:01",fold:"auto"}));
  assert.throws(()=>query("2026-08-01","08:00","return"));
});
test("Lisbon spring-forward gap is not silently shifted",()=>{
  for(const day of ["2026-03-29","2027-03-28"]) {
    assert.equal(resolveClock({day,clock:"01:34"}).kind,"gap");
    assert.equal(wall(anchor(day)).clock,"23:00");
    assert.equal(wall(anchor(day)+120).clock,"02:00");
    assert.throws(()=>query(day,"01:34"));
  }
});
test("the first and second 01:15 lead to different boats",()=>{
  for(const day of ["2026-10-25","2027-10-31"]) {
    const clock="01:15";
    assert.equal(resolveClock({day,clock}).kind,"fold");
    const a=resolveClock({day,clock,fold:"earlier"}),b=resolveClock({day,clock,fold:"later"});
    assert.equal(b.instant-a.instant,60);
    assert.deepEqual([a.offset,b.offset],[60,0]);
    assert.equal(wall(anchor(day)).clock,"01:00");
    assert.equal(departures(a,"out")[0].serviceTime,"25:20");
    assert.equal(departures(b,"out")[0].serviceTime,"26:20");
    assert.equal(departures(a,"out")[0].departure.clock,departures(b,"out")[0].departure.clock);
  }
});
test("holiday override beats Friday's timetable across midnight",()=>{
  assert.equal(service("2026-12-25"),"special");
  assert.equal(service("2026-12-18"),"fri");
  const rows=query("2026-12-26","00:09");
  assert.deepEqual(rows.map(r=>r.serviceTime),["24:12","24:17","25:05","25:35"]);
  const {permitted,forbidden,unknown}=bikeCheck(rows);
  assert.deepEqual([permitted.length,forbidden,unknown],[2,1,1]);
  const boat=pick(permitted,"first");
  assert.deepEqual([boat.serviceDay,boat.departure.day,boat.departure.clock,boat.wait],["2026-12-25","2026-12-26","00:17",8]);
  assert.equal(pick(permitted,"last").arrival.clock,"01:58");
});
test("half-open window, reversed crossing and exactly empty result",()=>{
  const edge=query("2026-12-26","00:17");
  assert.equal(edge[0].wait,0);
  assert.equal(query("2026-12-25","21:17").at(-1).serviceTime,"24:12");
  assert.equal(query("2026-12-26","00:15","back")[0].departure.clock,"00:26");
  assert.equal(pick(query("2026-12-26","02:00"),"last"),null);
  assert.equal(bikeCheck(query("2026-12-28","00:05")).permitted.length,0);
});
test("boundary service years are padded by the fictional calendar",()=>{
  assert.equal(query("2026-01-01","00:00")[0].serviceDay,"2025-12-31");
  assert.equal(query("2027-12-31","23:59")[0].arrival.day,"2028-01-01");
  assert.equal(roster("2026-12-25","out").some(r=>r.time==="24:17"),true);
});
