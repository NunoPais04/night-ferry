// Reusable fixtures for the demo and the opt-in lab. No visitor text.
const base={day:"2026-12-26",clock:"00:09",way:"out",fold:"ask"};
export const cases=Object.freeze({
  bicycle:{...base,question:"Which is the next ferry I can take with a bicycle?"},
  late:{...base,question:"A que horas sai a última lancha?"},
  first:{...base,question:"A que horas sai a primeira lancha?"},
  plain:{...base,question:"Which is the next crossing?"},
  gap:{...base,day:"2026-03-29",clock:"01:10",question:"When is the next ferry?"},
  fold:{...base,day:"2026-10-25",clock:"01:15",question:"When is the next ferry?"},
  unknown:{...base,day:"2026-12-28",clock:"00:05",question:"Can I take my bike on the next boat?"},
  rush:{...base,day:"2026-07-14",clock:"17:09",way:"back",question:"What is the latest departure for cyclists?"}
});
for(const item of Object.values(cases)) Object.freeze(item);
