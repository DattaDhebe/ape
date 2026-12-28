# Can a bilingual note improve first attempts in Kiswahili?

[Compare the clients](https://dattadhebe.github.io/ape/languages/ceiling.html#gloss) · [Results by language, workload and round](results.md) · [Download CSV](../../../docs/languages/gloss.csv) · [Frozen plan](https://github.com/DattaDhebe/ape/commit/91d50af565bab1bcd930719c94c07accee1bd664) · [Anonymous evidence](evidence.json)

**Keep the note off by default.** With a short English explanation of Kiswahili terms, Codex got four additional first attempts right. Claude Code got two more right. Both cut retries in half. Both also lost two final answers that a retry had previously rescued. The losses came from the same support scenario in the two rounds for each client.

| Client and setup | First / 36 | Final / 36 | Retries | Calls | Tokens | Estimated USD | USD per success |
|---|---:|---:|---:|---:|---:|---:|---:|
| Codex, original | 24 | 28 | 12 | 48 | 235,953 | 0.0403962 | 0.0014427 |
| Codex, note | 28 | 30 | 6 | 42 | 206,492 | 0.0392951 | 0.0013098 |
| Claude Code, original | 24 | 28 | 12 | 48 | 78,379 | 0.0354490 | 0.0012660 |
| Claude Code, note | 26 | 29 | 6 | 42 | 68,520 | 0.0360030 | 0.0012415 |

Estimated cost per success fell **9.21%** in Codex and **1.94%** in Claude Code with discounted cache reads. The respective round results were 9.08% and 9.34% for Codex, and a 1.53% increase followed by a 5.17% reduction for Claude Code. With all input charged at the full rate the pooled reductions were 19.06% and 18.20%. The trials used local Qwen3 4B Instruct. Neither provider issued a bill.

## Where the note failed

| Client | Workload | First / 18 | Final / 18 | Final lost / gained | USD per success | Discounted savings | Full price |
|---|---|---:|---:|---:|---:|---:|---:|
| Codex | Classification | 12 → 16 | 14 → 16 | 2 / 4 | 0.0014936 → 0.0010243 | 31.42% | 35.84% |
| Codex | Extraction | 12 → 12 | 14 → 14 | 0 / 0 | 0.0013918 → 0.0016361 | −17.55% | −0.27% |
| Claude Code | Classification | 12 → 14 | 14 → 14 | 2 / 2 | 0.0012198 → 0.0010422 | 14.56% | 27.34% |
| Claude Code | Extraction | 12 → 12 | 14 → 15 | 0 / 1 | 0.0013123 → 0.0014275 | −8.78% | 10.04% |

- **Kiswahili support labels.** Both clients originally failed all six first attempts and recovered two correct labels on retry. The note produced six syntactically valid replies per client. Codex got four right and Claude Code two. The wrong labels skipped the retry, including the two previous successes. No original first passes were lost. Codex classification cleared 30% in the pooled numbers but lost two final passes and saved only 28.01% at discounted rates in round one.
- **Kiswahili pickup IDs.** Both clients failed every first attempt in both setups. Codex went from two to two correct final IDs and Claude Code from two to three out of six. In both clients every extraction still needed a retry. First-only cost per success remains undefined for this group.
- **English and Arabic controls.** Both clients passed all 12 attempts per language on the first call in each setup. The original requests and instructions stayed identical across arms. Codex spent an estimated $0.0072624 → $0.0074496 on Arabic. A changed cache history can affect later calls that receive no note.

A smaller total token count can still raise spend. In Claude Code, fresh input increased from 25,726 to 31,246 tokens, even as cached input dropped from 51,510 to 37,010 and output from 1,143 to 264. Estimated total spend rose 1.56%. One extra final success brought the cost per success down slightly. Codex fresh input rose from 13,524 to 18,941, cached input fell from 221,242 to 187,141, and output fell from 1,187 to 410. Cache writes were zero throughout.

## Design

The [output limit trial](../ceiling/README.md) exposed frequent failures on Kiswahili tasks. Two independent authors wrote [new reports](classification.json) and [new pickup notes](extraction.json) for this follow-up. A separate reviewer checked all 18 localized requests and expected answers. Only the fixed application instructions, schedule positions, model settings and grading rules carry over. Comparing the two experiments directly would mix different cases.

The trusted host already knows the workflow and locale. [The policy](../../../profiles/app-gloss.mjs) adds a fixed bilingual note only to initial Kiswahili calls for two registered contracts. It never copies the user's data into higher-priority instructions. The [runner](run.mjs) verifies matching native openings and the unchanged request, tools and project instruction. It checks the note is present only on eligible calls. A user needs no special syntax in this host. General project setup never activates this experiment.

Each client used two rounds of 18 requests per setup, once in each order. Sessions were fresh and read-only. Both configurations allowed 128 output tokens. The first invalid or truncated answer received one fresh same-model call with the original request and the fixed output schema, without a note. The [literal check](../labels/README.md) never consulted the answer key. A valid wrong answer stood. The independent grader compared exact case-sensitive values. Both setups paid for all calls including failures. There were 144 initial calls and 36 retries.

The [pinned setup](../constrained/plan.json) used Codex CLI 0.177.4, Claude Code 2.1.351, Node.js 24.22.3 and Ollama 0.40.22. Each block started with an empty cache and allowed reuse within it. One local setup over 200 uses and tools cost zero provider dollars. The illustrative rates per million tokens were $1 fresh input, $0.10 cache reads, $1.25 writes and $4 output. Full pricing charges $1 for every input token. Hardware, electricity and grading are excluded.

Cost per success divides all spend by final successes. Savings equal one minus the ratio of new to original cost per success. A zero count leaves that cost and comparison undefined. The decision requires at least 30% savings in each round and pooled under both prices with no first or eventual losses. The stretch goal is 50%. No group qualified. The small translated sample cannot establish a general language, coding or writing effect.

## Reproduce

The following checks use the anonymous grade and charge ledger. They need no agent or model.

```sh
node eval/agent/gloss/run.mjs audit
node eval/agent/gloss/run.mjs verify
node scripts/export-ceiling.mjs
node scripts/report-limits.mjs
node --test test/app-gloss.test.mjs test/ceiling-page.test.mjs
```

For a fresh collection, use the pinned setup in a clean checkout. Run `node eval/agent/gloss/run.mjs collect`. Use `node eval/agent/gloss/run.mjs replay` to verify local replies against the original anonymous results. New runs can differ. Raw replies remain in ignored local files. CSV totals overlap across language, workload and round groupings.
