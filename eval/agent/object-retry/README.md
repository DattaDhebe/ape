# Can a program skip a JSON formatting retry?

A program requiring one JSON object could have skipped **43 retries** by accepting a valid object inside a single Markdown fence. **Two unwrapped replies contained wrong values.** One of the skipped Codex retries would have fixed the answer. Keep a separate check for the required fields and their values.

This is a retrospective replay of the [installed coding study](../installed/README.md), with no new model calls. The host already knows which requests require one object. It does not infer a user's intent. These results cannot qualify a change to automatic delivery or predict a hosted bill.

## Raw parser → APE object check

Each client answered the [same 16 English extractions](../installed/extraction.json) twice on local Qwen2.5 Coder 7B. Each path paid for the same opening call plus one recorded retry if its parser rejected the first reply. Only an exact match to the expected keys, types and values counted as success.

| Client | First passes / 32 | Eventual / 32 | Calls | Tokens | Estimated USD | USD per success | Savings per success |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Codex | 17 → 29 | 25 → 29 | 45 → 32 | 241,407 → 171,587 | 0.2030646 → 0.1749770 | 0.008123 → 0.006034 | 25.7% |
| Claude Code | 2 → 31 | 6 → 31 | 62 → 32 | 104,833 → 53,896 | 0.0669853 → 0.0572920 | 0.011164 → 0.001848 | 83.4% |

Codex used 28.9% fewer tokens and spent 13.8% less at the example rates. Claude Code used 48.6% fewer tokens and spent 14.5% less. Many retry tokens were discounted cache reads. More correct answers account for much of the improvement in cost per success.

### Failures

- **Codex** accepted two wrong objects before and three after. One of 13 unwrapped answers had wrong bin and part codes in task 08, round 1. The original retry recovered that task. Two unchanged failures in round 2 were tasks 08 and 09.
- **Claude Code** accepted zero wrong objects before and one after. One of 30 unwrapped answers had the wrong medium in task 14, round 1. The original retry also failed the raw parser. No eventual passes were lost.
- Each newly accepted error had the expected field names and types. An object parser alone cannot verify the facts. Raw rejections still count as failed deliveries when the retry also fails.

### Variation and prices

| Client and round | First / 16 | Eventual / 16 | Calls | Tokens | USD per success | Savings | Full-price savings |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Codex 1 | 8 → 15 | 13 → 15 | 24 → 16 | 128,713 → 85,734 | 0.008046 → 0.005817 | 27.7% | 42.3% |
| Codex 2 | 9 → 14 | 12 → 14 | 21 → 16 | 112,694 → 85,853 | 0.008205 → 0.006266 | 23.6% | 34.6% |
| Claude Code 1 | 1 → 15 | 2 → 15 | 31 → 16 | 52,427 → 26,948 | 0.016768 → 0.001910 | 88.6% | 93.1% |
| Claude Code 2 | 1 → 16 | 4 → 16 | 31 → 16 | 52,406 → 26,948 | 0.008362 → 0.001790 | 78.6% | 87.1% |

Prices in USD per million tokens are 1 for input, 4 for output, 0.10 for cache reads and 1.25 for cache writes. Charging 1 for all input changes pooled savings per success to 38.7% for Codex and 90.0% for Claude Code. Codex crossed 30% only under this alternative. Claude Code exceeded 50% in both rounds at both prices for this specific consumer. The small repeated panel and previously observed results limit generalization.

The [original protocol](../installed/plan.json) used Codex CLI 0.177.4 and Claude Code 2.1.351 on Ollama 0.40.22. Each task started cold on an isolated server. The optional retry reused that server. The estimated cost includes failed attempts. Both paths have zero model setup charges over the declared 200 uses, no tool fees and no optimizer calls. The [other workloads](../installed/README.md#other-workloads) are unchanged. Code, classification and writing passes per ten stayed at 0, 0 and 4 for Codex and 2, 2 and 4 for Claude Code. Cost per success is undefined where nothing passed.

## Reproduce offline

```sh
node eval/agent/object-retry/run.mjs verify
node --test test/object-retry.test.mjs
```

The [verified ledger](../installed/results.json) supplies all usage and raw outcomes. The [37 additional decisions](observations.json) follow block, trial and call order for extraction calls where both `object` and `changed` were false. Each pair records whether the fence was removed and whether the result matched exactly. Retry outcomes are available for audit even when the new consumer stops after the first call.

With the original private records, `node eval/agent/object-retry/run.mjs replay` verifies all 167 receipts, rechecks the 107 extraction replies using `acceptJSON(text, oneObject)` and compares the extra decisions. Public verification checks the evidence and recomputes totals without access to private replies. No original requests, generated replies or local logs are copied into this report.
