# Can APE recognize field requests across sentences?

**The revised parser answered 1 of 18 direct requests.** The [frozen plan](plan.json) required at least four correct local answers, no wrong answers and no unwanted activations. The experiment stopped before model inference. The shortcut stays off.

| Language | Correct local answers | Wrong local answers | Unwanted activations | Prior controls triggered |
|---|---:|---:|---:|---:|
| [English](en.json) | 1/6 | 0 | 0/19 | 0/20 |
| [Spanish](es.json) | 0/6 | 0 | 0/19 | 0/20 |
| [French](fr.json) | 0/6 | 0 | 0/19 | 0/20 |
| Total | 1/18 | 0 | 0/57 | 0/60 |

The [revised parser](../../../docs/fields/inline-fields.mjs) can recognize a field list and JSON output instructions in separate sentences. Its only match, `inline-en-03`, used a single sentence. It returned `{"title":"A Garden at Dusk","copies":0}`, preserving the numeric zero and excluding two unrequested fields. It deferred the other 17 direct requests, including requests to copy arrays and nested objects.

Independent authors supplied 24 new extraction requests and 42 new near misses. The 57 requests that required the ordinary agent path include those 42 near misses, six transformations and the same nine [code, classification and writing tasks](../projected/mixed.json) as before. The [original 60 controls](../projected/controls.json) were checked separately. The [first screen](../projected/README.md) informed development, so its extraction cases were excluded. The two screens use different requests and cannot establish a before-and-after accuracy gain.

## Reproduce offline

Run from the repository root with Node.js.

```sh
node eval/agent/inline-fields/run.mjs audit
node --test test/projected-screen.test.mjs
```

The audit reports `old control activations 0` and `eligible for inference false`. The test checks both frozen plans and the exact local answer. The planned 132 paired comparisons never ran. The single match provides no measurement of agent accuracy, token savings or cost per success.
