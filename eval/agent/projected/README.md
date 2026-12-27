# Can APE copy named JSON fields without a model call?

**The parser answered 0 of 9 direct requests.** The [frozen plan](plan.json) required at least three correct local answers, no wrong answers and no activations on other requests. The experiment stopped before model inference. The ordinary agent path remains unchanged.

| Language | Correct local answers | Wrong local answers | Unwanted activations |
|---|---:|---:|---:|
| English | 0/3 | 0 | 0/24 |
| Spanish | 0/3 | 0 | 0/24 |
| French | 0/3 | 0 | 0/24 |
| Total | 0/9 | 0 | 0/72 |

The [parser](../../../docs/fields/projected.mjs) looks for a complete instruction to copy specific fields from one pasted JSON object. In [the first request](extraction.json), the user describes a pickup slip, names the fields and asks for JSON in separate sentences. The parser declined the whole request.

The other 72 requests comprised three transformations, nine [code, classification and writing tasks](mixed.json) and 60 [near misses](controls.json) such as renaming a field or converting a string to a number. The parser declined all 72. Declining every request tells us nothing about the accuracy of answers it might produce elsewhere.

## Reproduce offline

Run from the repository root with Node.js. The audit checks the frozen sources, runs the parser and validates each repair fixture against its executable tests.

```sh
node eval/agent/projected/run.mjs audit
```

The expected result is `eligible for inference false`. The planned 84 paired comparisons never ran. Agent accuracy, tokens and cost per success remain unmeasured for this experiment.

[Follow-up with multi-sentence requests](../inline-fields/README.md)
