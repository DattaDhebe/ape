# Does the installed hook deliver the result seen with an adapter?

[Compare the installed hook](https://dattadhebe.github.io/ape/row-hook/?trial=native&play=1) · [Codex adapter](https://dattadhebe.github.io/ape/row-hook/?trial=adapter&play=1) · [Every workload](results.md) · [Download CSV](../../../docs/row-hook/delivery.csv)

## Findings

All 180 sessions matched at opening and all 372 model calls had final counters. The new measurements do not replace the [four earlier missing charges](../repair-usage/README.md).

| Client | First passes | Tokens | Total estimated spend | Cost per success |
|---|---:|---:|---:|---:|
| Codex | 10/36 → 16/36 | 427,746 → 426,375 | $0.0880872 → $0.0855522 | 39.30% lower |
| Claude Code | 7/36 → 12/36 | 176,255 → 165,253 | $0.1172753 → $0.1123477 | 44.12% lower |

The table compares baseline with native installation at discounted cache rates. The overall change varied from 38.42% to 40.18% in Codex and from 36.00% to 52.20% in Claude Code. **The goal remains open.** Only lookups cleared the threshold across rounds and prices. Both clients passed all six attempts where the hook attached a field, yet each passed just 8/24 lookups including fallbacks. Neither answered a Spanish lookup correctly.

**The original Codex position worked in this test.** Codex counted an additional 27–31 input tokens on the three eligible questions in round one. Native placement passed 8/24 lookups. Moving the data before the question passed 6/24. This contradicts the earlier assumption that local Qwen would ignore the late field. The adapter also lost a previously correct repair and gained another. No repair received a field, so variation on those tasks cannot be attributed to direct attachment.

Claude Code's extra verified repair came in a round where the baseline had zero repair passes. Classification stayed at 0/4. Neither workload supports a cost claim. The hook remains a separate experiment for reviewed public data.

## Why repeat these questions?

The [original study](../row-hook/README.md) measured a real project hook in both clients. In Codex a local adapter also moved the selected field before the question. That adapter is absent from [project setup](../row-hook/README.md#try-a-public-example). The replication checks how much the distinction matters on the same local model.

The [frozen plan](plan.json) repeats the entire set of 18 public tasks without changing the selector. These questions were already measured. A new, independent sample would be needed to establish generalization.

| Setup | What reaches local Qwen3 4B Instruct | Sessions |
|---|---|---:|
| Baseline | Same project rule and original request without field selection | 36 Codex + 36 Claude Code |
| Installed hook | Codex keeps the original developer message after the question. Claude Code keeps native system context. | 36 Codex + 36 Claude Code |
| Codex adapter | An extra comparison places the same verified literal data in a user message immediately before the question. | 36 Codex |

The two Codex comparisons share one baseline. Each task gets a single attempt per setup per round. All 180 sessions count once. No post-processing retries or answer edits. The original 144 sessions remain separate.

## What stays fixed

- Both clients use their native CLI, a fresh home and a disposable Git project with the same starting commit, inventory, two source files and existing rule. Neither comparison tests installation of the general APE rule. Each hook project goes through install, check and undo. Codex trust of this exact command is simulated in the disposable home. A no-inference probe checks activation and fallback in each client.
- Local provider translations for repository tools and initial Codex instructions are common to every setup. The [bridge](transport.mjs) validates the emitted field, preserves the original question and restores the exact late message in the installed arm. It compares opening inputs after removing only the attachment and transport IDs. The provider receives and meters the full treatment.
- The clients, tools, reasoning, model digest and grading criteria are pinned in the [original protocol](../row-hook/plan.json). Temperature is zero, output is capped at 512 tokens per call and context at 16,384. An unfinished session fails at six calls. Every 18-task block starts cold and shares a single cache slot. Round two reverses both block and task order.
- All 12 lookups count, including nine the hook skipped. The selector recognized 2/4 English, 0/4 Spanish and 1/4 French questions, with no false selections on 72 negative controls. It missed the predeclared two-per-language requirement. Keep the hook experimental.
- Exact trimmed text decides lookups and classifications. A repair needs a changed file, two public and eight hidden tests passing and a successful public check after the final edit. Three independent AI reviewers vote on anonymous writing replies. Each of four criteria needs a majority. Identical replies to the same task share votes across clients, rounds and setups.
- First and eventual accuracy coincide. Cost divides all estimated charges by correct completions. The local installer runs once per 200 uses at zero provider cost. Local tools cost zero. Model calls include tool output, corrections, failed work and context. Fresh input, output, cache reads and writes use illustrative USD rates of $1, $4, $0.10 and $1.25 per million. We also price reads at $1. These estimates exclude hardware, electricity, grading, probes and human time.
- Missing usage fails its attempt and rules out a total price for affected groups. Only unstarted tasks can resume, with a fresh cache. Differing restart positions can affect later tasks. A zero-success group has undefined cost per success. The 30% target and 50% stretch require both prices in each round and pooled, matched conditions and no lost passes. Every workload must qualify before an overall claim.

## Reproduce

From the checkout root, verify the frozen inputs, anonymous [evidence](evidence.json) and public tables offline.

```sh
node eval/agent/hook-delivery/run.mjs --verify
node eval/agent/hook-delivery/report.mjs --check
node --test test/hook-delivery-transport.test.mjs test/hook-delivery-review.test.mjs test/hook-delivery-report.test.mjs
```

For a separate development run, use the [pinned Windows prerequisites](../row-hook/README.md#reproduce) in an isolated checkout. The first command runs native probes without inference. Collection repeats those probes and runs the model locally.

```sh
node eval/agent/hook-delivery/run.mjs --probe
node eval/agent/hook-delivery/run.mjs --collect
node eval/agent/hook-delivery/review.mjs --blind
```

Follow the [anonymous review procedure](../row-hook/README.md#reproduce) with `hook-delivery-review.json` and three `hook-delivery-votes-1.json` through `hook-delivery-votes-3.json` ballots. Keep all private files under the ignored `.agent-local/trials/` directory. Never replay started attempts. Collection can resume after fully completed blocks only.

```sh
node eval/agent/hook-delivery/review.mjs --grade
node eval/agent/hook-delivery/report.mjs --local
node eval/agent/hook-delivery/report.mjs --check
```

Local export replaces the public comparison in that checkout. Inspect changes before sharing. The public files allow independent arithmetic and vote checks. Raw replies and opening digests stay private.
