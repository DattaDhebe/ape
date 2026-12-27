# Interrupted trial of retries for unchanged code

**Inconclusive. Automatic retries remain off.** The [frozen plan](plan.json) called for 252 first attempts across two rounds on local Qwen3 4B Instruct. Collection stopped after four of twelve complete blocks. The next Claude Code block recorded one start with no receipt or completion marker. Its usage is unknown. The remaining 167 attempts never started.

All three policies used the same first request. Stock stopped there. Repeat would have retried an exact copy once, and feedback would have added a correction request to that retry. **No retry fired in the 84 completed attempts.** The policy therefore cannot explain differences between these blocks. No answers were graded.

In a separate offline check, the detector selected 7 of 12 repair requests, no other workload requests and **2 of 24 controls** that should have been left alone. These false triggers alone rule out release under the plan.

## Recorded usage in round one

| Client | Policy | Receipts | Tokens | Estimated USD |
|---|---|---:|---:|---:|
| Codex | Stock | 21 | 119,584 | 0.0333211 |
| Codex | Repeat | 21 | 118,909 | 0.0306211 |
| Codex | Feedback | 21 | 119,745 | 0.0339651 |
| Claude Code | Feedback | 21 | 38,854 | 0.0437959 |
| Recorded total | | 84 | 397,092 | 0.1417032 |

The [aggregate audit](interruption.json) counts 64,360 fresh input, 11,300 output and 321,432 cached input tokens. The illustrative rates per million are $1 for input, $4 for output, $0.10 for cache reads and $1.25 for writes. No writes or additional fees were recorded. Pricing reads as fresh input gives $0.430992. Both estimates cover only the recorded calls. There was no provider invoice.

## Verify offline

From the repository root with Node.js 22 or 24, check the frozen source hashes, control selection, block schedule and arithmetic.

```sh
node eval/agent/echo/interruption.mjs verify
```

Only the original collector with the private records can independently check the recorded counts. The following command reads the four completed blocks, checks each receipt and copy decision, verifies the incomplete fifth block and compares the totals. Neither command runs a model or resumes collection.

```sh
node eval/agent/echo/interruption.mjs replay
```
