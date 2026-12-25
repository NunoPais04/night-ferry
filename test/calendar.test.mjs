import test from "node:test";
import assert from "node:assert/strict";
import {shiftDay,anchor,wall,occurrences,resolveClock} from "../src/clock.mjs";
import {departures,roster,ports} from "../src/timetable.mjs";

test("each timetable day has a unique noon, including four seasonal transitions",()=>{
  const counts={};
  for(let i=0;i<730;i++) {
    const d=shiftDay("2026-01-01",i);
    const zero=anchor(d);
    const span=anchor(shiftDay(d,1))-zero;
    counts[span]=(counts[span]??0)+1;
    assert.equal(wall(zero+720).day,d);
    assert.equal(wall(zero+720).clock,"12:00");
    for(const dir of Object.keys(ports)) {
      const ids=roster(d,dir).map(r=>r.time);
      assert.equal(ids.length,new Set(ids).size);
      assert.deepEqual(ids,[...ids].sort());
    }
  }
  assert.deepEqual(counts,{1380:2,1440:726,1500:2});
});
test("match an exhaustive week at date boundaries with six start times and both directions",()=>{
  for(const d of ["2026-01-01","2026-03-29","2026-10-25","2026-12-25","2026-12-26","2027-03-28","2027-10-31","2027-12-31"]) {
    for(const way of Object.keys(ports)) {
      // Generate all occurrences in a week before restricting the time range.
      const all=[];
      for(let j=-3;j<=3;j++) {
        const day=shiftDay(d,j);
        const noon=occurrences(day,"12:00")[0];
        for(const entry of roster(day,way))all.push({
          when:noon+entry.minutes-720,key:day+"/"+entry.time,bikes:entry.bikes
        });
      }
      for(const clock of ["00:00","00:37","01:15","02:00","18:45","23:59"]) {
        for(const instant of occurrences(d,clock)) {
          const fold=instant===occurrences(d,clock)[0]?"earlier":"later";
          const start=resolveClock({day:d,clock,fold});
          const actual=departures(start,way);
          const expected=all.filter(r=>r.when>=instant&&r.when-instant<180).sort((a,b)=>a.when-b.when||a.key.localeCompare(b.key,"en"));
          assert.deepEqual(actual.map(r=>[r.wait,r.serviceDay+"/"+r.serviceTime,r.bikes]),
            expected.map(r=>[r.when-instant,r.key,r.bikes]));
          assert.ok(actual.every(r=>r.arrive-r.depart===23));
        }
      }
    }
  }
});
