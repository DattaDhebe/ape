# Check a TokenTrial cost report locally

Use this reader with a completed [TokenTrial v0.3 summary](https://github.com/bishtashish708/tokentrial/tree/3ae22864e90e5444940a9bf2bde29f9ba9427e29/results). It works offline in an APE checkout with Node.js 22 or 24. It only reads standard input and never starts an agent. Feed it a summary, keeping raw logs and account details private.

```sh
node integrations/tokentrial/compare.mjs < ../tokentrial/results/v0.3-sonnet/summary.json
```

In PowerShell use a UTF-8 pipe for the two published summaries.

```powershell
Get-Content -Raw -Encoding utf8 ../tokentrial/results/v0.3-sonnet/summary.json | node integrations/tokentrial/compare.mjs
Get-Content -Raw -Encoding utf8 ../tokentrial/results/v0.3-haiku/summary.json | node integrations/tokentrial/compare.mjs
```

[Results for the two samples](../../eval/agent/comparisons.md#which-tools-should-ape-use) use the matched control in each summary. For tools without a declared control, the reader falls back to baseline. It checks run totals, per-task solves, token categories and dollar arithmetic. It multiplies average spend by the number of runs and divides once by solves. Background costs already count. An arm with zero solves and a null price has no cost per solve. Invalid JSON, nonfinite prices and incomplete summaries are rejected. The reader accepts up to 65,536 UTF-16 code units. Use the v0.3 field names and task IDs made of letters, digits, dots, underscores or hyphens.

TokenTrial reports relative increases. APE reverses the signs and interval endpoints to express savings, and counts projects that solved fewer runs. The interval comes from TokenTrial. Its summary cannot tell which exact repetitions changed, whether retries were involved, or what happened in Codex. APE keeps these results separate from its own matched measurements.

The CLI emits model and setup names, counts and estimates. It omits task names and free-form result descriptions. Only share the output if the model and setup names are also safe to share.
