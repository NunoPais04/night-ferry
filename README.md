# Night Ferry

A local English/Portuguese agent for a fictional ferry. Ask for the next or last crossing within three hours of a time in Lisbon, with an optional bicycle. The demo can replay a real model error and compare the token costs of two ways to feed observations back to the model.

At **00:09 on 26 December**, the next boat leaves at 00:12, but it does not take bikes. The next one that does leaves at 00:17. Both are still part of the 25 December service day. Choose **Última lancha** to see a change in a single word move the answer by 83 minutes.

## Run locally

Use a current Node.js 24 LTS installation and a modern browser. There are no package installs, hosted inference calls, API keys, build steps or browser trackers. From the project directory, run

```sh
node serve.mjs
```

Open the loopback address that it prints. The browser trains the model in a worker. Click **Replay the error** to fit the earlier model too. Use Ctrl+C to stop the server. The same browser assets can be hosted on a static server serving JavaScript modules with the right MIME type.

## Reproduce the measurements

```sh
node --test --test-isolation=none test/*.test.mjs
node bench.mjs
node lab.mjs wording
node lab.mjs context
node lab.mjs bicycle
```

The test command checks the two model fits, three controlled experiments, 64 labelled prompts, both years of service, clock transitions and a short-lived loopback server. Tests request no internet resources.

The benchmark alternates full and compact contexts, discards 20 warm-up pairs, and reports the median and 95th percentile of 200 runs per format and fixture. It reports model fitting separately. Time includes the tool calls and policy decisions. Browser rendering and telemetry transfer are outside these measurements. Latency varies by host.

The three lab commands each print a Sentry transaction in an **unauthenticated envelope** on stdout. They make no network request. Each envelope contains fresh IDs and timestamps for a single execution of a controlled experiment. These files alone do not demonstrate delivery to Sentry. A private operator may send them to a dedicated project using Sentry's [envelope endpoint](https://develop.sentry.dev/sdk/foundations/envelopes/). Do not publish an authenticated envelope or client configuration.

| Experiment | What changes | Expected result |
| --- | --- | --- |
| `wording` | First reduce the input, then change the trained weights and enable the guard. | v1 picks 00:12 twice. v2 picks 01:35. |
| `context` | Keep v2 and the guard, swap the history format. | 00:17 in both. Input drops from 2,796 to 112 tokens. |
| `bicycle` | Keep v2 and the summary, toggle the guard. | An unfiltered 00:12 becomes a clarification. |

## How it works

The date, time and direction are structured inputs. Free text controls order and bicycle permission. A maximum-entropy policy trained from scratch predicts **one action token** per turn. Its six choices are `sailings`, `bikes`, `first`, `last`, `report` and `clarify`. This small model does not generate prose or fares. It uses question words, interactions with the most recent action and normalized token frequencies from the tool history. The harness limits execution to five turns and supplies tool arguments from the form and the state it owns.

- [Lessons](src/lessons.mjs) and [training](src/train.mjs) build two reproducible sets of weights using a fixed shuffle. v2 adds contrast pairs. It has 6,780 learned parameters and uses 957 training conversations, including repetitions, for 3,186 labelled decisions.
- [Policy](src/policy.mjs) defines a token as a normalized word, a number, punctuation, a role marker or a replayed action. Counted inputs include previous tool messages at each inference. Token counts are specific to this model.
- [Agent](src/agent.mjs) can decline a contradictory decision before a tool executes. Only the diagnostic code runs the older version. The browser's main card always uses guarded v2 with summaries.
- [Trace adapter](src/lab.mjs) uses the [manual Sentry AI span conventions](https://docs.sentry.io/platforms/javascript/guides/node/agent-tracing/manual-instrumentation/). A transaction contains one agent span per run. Each model and tool call has a child span. Usage fields live on the model spans only. Tool summaries and action scores help distinguish incorrect selection from an execution failure.
- [Schedule](src/timetable.mjs) uses a purpose-built example, not an imported transit feed. The [clock](src/clock.mjs) follows [GTFS time semantics](https://gtfs.org/documentation/schedule/reference/) with a service day beginning at local noon minus 12 hours. The lookup includes the starting minute and excludes the upper limit. It asks which occurrence of a repeated civil time to use and refuses nonexistent times.

## Limitations and accountability

This project is an experiment with a fictional route. It does not provide real-world travel advice, ticketing, live capacity or a general GTFS importer. The bicycle filter accepts only explicit permission. Short questions work best. Ambiguous, unsupported or unfamiliar questions can still be misread. The test corpus is authored for this problem and is too small to estimate real-world accuracy. The decision scores are uncalibrated. No paid model calls are used. Local computation still consumes resources.

AI disclosure — OpenAI Codex developed the code, bilingual training examples, tests, original SVG artwork and documentation. No external model weights or third-party timetable data are bundled.

[MIT license](LICENSE).
