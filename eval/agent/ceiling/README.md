# Does a 16-token limit reduce the cost of a correct answer?

[Explore results](https://dattadhebe.github.io/ape/languages/ceiling.html#limits) · [Download CSV](../../../docs/languages/ceiling.csv) · [Plan committed before inference](https://github.com/DattaDhebe/ape/commit/e2eb53f427b53461aed4f982cebbb42bd1d52f22) · [Anonymous evidence](evidence.json) · [Bilingual follow-up](../gloss/README.md)

**Keep the limit experimental.** Reducing the first response limit from 128 to 16 tokens saved 7.47% per correct task in Codex and 10.43% in Claude Code at discounted cache prices. At full input price the reductions were 1.25% and 4.57%. Neither agent reached 30%. All savings came from shorter failed replies to Kiswahili requests.

## First and final answers

[Compare each language, workload and round](results.md)

Each setup made 36 initial attempts and 12 retries per client. Both clients got the same 24 first attempts right and the same 28 right after retries in both setups. No first or final passes changed within matched pairs. Every client and setup had four successful retries and eight retries with a valid but incorrect answer.

| Client | First passes | Final passes | Output tokens | Total tokens | Estimated USD | USD per success |
|---|---:|---:|---:|---:|---:|---:|
| Codex, 128 | 24/36 | 28/36 | 1,128 | 236,052 | 0.0401346 | 0.0014334 |
| Codex, 16 | 24/36 | 28/36 | 378 | 235,302 | 0.0371346 | 0.0013262 |
| Claude Code, 128 | 24/36 | 28/36 | 1,328 | 78,626 | 0.0361934 | 0.0012926 |
| Claude Code, 16 | 24/36 | 28/36 | 384 | 77,682 | 0.0324174 | 0.0011578 |

Output fell 66.5% and 71.1% respectively. **Total tokens fell just 0.32% and 1.20%.** The clients used far more tokens on input. Codex had 13,478 fresh input tokens and 221,446 cache reads per setup. Claude Code had 25,724 fresh and 51,574 cached. Neither recorded cache writes. Retry costs are already in the totals, including 59,172 tokens and $0.0063102 per Codex setup and 19,770 tokens and $0.0023934 per Claude Code setup.

### Why output alone cannot reach 30% on these calls

Hold every input, cache charge, retry and correct result fixed. Even if **all output were free**, the 128-token setup would save only **11.24% for Codex** and **14.68% for Claude Code** at discounted rates. For Codex, 1,128 output tokens at $4 per million account for $0.004512 of the $0.0401346 total. For Claude Code, 1,328 account for $0.005312 of $0.0361934. This is an arithmetic upper bound on output-only savings with those conditions held fixed. Reaching 30% on this mix requires fewer input charges, fewer calls or more correct results.

### Workloads and variation

Both rounds had six first passes and seven final passes in nine attempts per client, workload and setup. The round columns give estimated savings per success at discounted prices. Full input prices use the same calls. Each client saw the same three scenarios per workload in three languages twice. Repetition checks sensitivity to order and cache history. It does not provide independent new scenarios.

| Client | Task | First → final in either setup | Tokens, 128 → 16 | USD per success, 128 → 16 | Round 1 | Round 2 | Pooled | Full price |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| Codex | Classification | 12 → 14/18 | 118,205 → 117,606 | 0.0014896 → 0.0013185 | 8.55% | 15.83% | 11.49% | 1.99% |
| Codex | Extraction | 12 → 14/18 | 117,847 → 117,696 | 0.0013771 → 0.0013340 | 4.06% | 2.55% | 3.13% | 0.51% |
| Claude Code | Classification | 12 → 14/18 | 39,215 → 38,784 | 0.0012687 → 0.0011456 | 11.35% | 7.99% | 9.71% | 4.21% |
| Claude Code | Extraction | 12 → 14/18 | 39,411 → 38,898 | 0.0013165 → 0.0011700 | 11.81% | 10.44% | 11.13% | 4.93% |

**English and Arabic** each passed 12 of 12 on the first attempt for both clients in both setups, with no retries or savings. **Kiswahili** passed 0 of 12 initially and 4 after retries for each client and setup. First-only cost per success is undefined for that language. Under the shorter limit all 12 initial Kiswahili answers hit the ceiling in each client. Under 128, three Codex and four Claude Code replies reached the limit. The rest failed the format check. This motivated a [separate trial with a bilingual note](../gloss/README.md).

## Method and limitations

The [earlier six-language study](../constrained/README.md) supplied a reason to test shorter output. On the 240 original calls, 38 failures at the ceiling consumed 4,864 generated tokens. No correct answer needed more than seven. We kept these development cases out of the comparison. A [separate formatting replay](../labels/README.md) recovered zero passes.

Two authors prepared [support reports](classification.json) and [pickup notes](extraction.json) independently. A third reviewer checked translations and exact keys before inference. Each application provided the same [ordinary instructions](instructions.json) and a fixed answer format to both setups. The format contains no case-specific answer key. These tasks are intentionally narrow. We did not test coding, open-ended writing, tools or a general user intent classifier here.

- **Pairing.** Codex CLI 0.177.4 and Claude Code 2.1.351 ran with the same local Qwen3 4B Instruct, Ollama 0.40.22, Node.js 24.22.3, temperature zero and 12,288-token context. The [adapter](../constrained/native.mjs) keeps native instruction and message text, pins volatile settings, translates both clients to local Responses and disables project tools. Each fresh CLI session used disposable Git state and client home. The harness checked the rule, user request, client settings and paired opening hashes before changing the limit. Eight 18-request blocks began cold and shared a cache internally. Round two reversed task, client and setup order.
- **Grading.** Only the first call in the candidate used [the 16-token limit](../../../profiles/literal-budget.mjs). Both setups treated a response at its cap as incomplete. One failed format check or incomplete reply triggered one fresh 128-token retry with the same request and the same fixed decoder contract. A valid wrong answer stood. Exact case-sensitive matches after delivery counted. First passes exclude retries. All 192 provider calls have usage. One initial local server startup timed out before any benchmark request or charge.
- **Prices.** No provider issued a bill. All charges include failures and retries exactly once. Per million tokens we estimate $1 fresh input, $0.10 reads, $1.25 writes and $4 output. Full pricing charges $1 for all input. One setup spread over 200 uses and local tools cost zero provider dollars. Electricity, equipment and evaluation are excluded. Cost per success divides spend by final successes. Savings are one minus the ratio of candidate to original cost per success. Zero successes leave that side and the comparison undefined.
- **Decision.** The [plan](plan.json) requires at least 30% savings per correct task, no first or eventual losses, each round and pooled, both prices. The stretch goal is 50%. Results apply only to these clients, adapter, model and task mix.

## Reproduce

From a checkout with Node.js 22 or 24, verify the frozen inputs, recompute every published group and regenerate the demo data offline.

```sh
node eval/agent/ceiling/run.mjs audit
node eval/agent/ceiling/report.mjs verify
node scripts/export-ceiling.mjs
node scripts/report-limits.mjs
node --test test/literal-budget.test.mjs test/ceiling-report.test.mjs test/ceiling-page.test.mjs
```

To collect in a fresh checkout use the [pinned runtime and client setup](../constrained/README.md), then run `node eval/agent/ceiling/run.mjs collect`. Use `node eval/agent/ceiling/report.mjs replay` to regrade local replies against the published evidence. Independent reruns can differ. Public verification checks selection, counts, charges and arithmetic from anonymous grades. Raw replies stay in ignored local files. The CSV contains overlapping subtotals by task, language and round. Select one grouping before summing.
