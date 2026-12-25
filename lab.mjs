import {labCases,laboratory,asEnvelope} from "./src/lab.mjs";
const args=process.argv.slice(2);
if(args.length===1 && labCases.includes(args[0])) {
  const measure=laboratory();
  process.stdout.write(asEnvelope(measure(args[0])));
} else {
  console.error("Choose an experiment: node lab.mjs "+labCases.join(" | "));
  process.exitCode=2;
}
