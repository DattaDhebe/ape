# Does a reminder after an edit help?

[Explore the results](https://dattadhebe.github.io/ape/reporter/after-edit.html) · [Every workload and round](results.md) · [Download 180 attempts](../../../docs/reporter/after-edit.csv) · [Anonymized observations](evidence.json)

**Keep the reminder off.** It raised estimated cost per successful task on its own. With the regression reporter, Claude Code completed two more tasks and Codex completed five fewer. Both used fewer tokens with the combined setup. Neither setup met the [30% target](../../../GOAL.md).

| Client | Setup | First passes | Tokens | Estimated USD | USD per success | Change per success vs original |
|---|---|---:|---:|---:|---:|---:|
| Claude Code | Original | 6/30 | 251,782 | $0.1389016 | $0.023150 | — |
| Claude Code | Reminder | 5/30 | 248,185 | $0.1364533 | $0.027291 | 17.9% higher |
| Claude Code | Reminder + reporter | 8/30 | 236,197 | $0.1315015 | $0.016438 | 29.0% lower |
| Codex | Original | 10/30 | 479,418 | $0.1084899 | $0.010849 | — |
| Codex | Reminder | 8/30 | 485,374 | $0.1110838 | $0.013885 | 28.0% higher |
| Codex | Reminder + reporter | 5/30 | 451,119 | $0.0993624 | $0.019872 | 83.2% higher |

### What changed

- **Claude Code** improved on repairs in one round. With the reminder and reporter it delivered 8 of 12 repairs, up from 6. The pooled estimate for repairs alone fell 30.8% per success. It fell 58.8% in round one and rose 5.0% in round two. Across all tasks the corresponding changes were 56.3% lower and 3.3% higher. The apparent gain is inconclusive. All three setups failed every non-code task in this client, so those workloads have no defined cost per success.
- **Codex** produced eight working repairs in both the original and the combined setup. Six of those eight originally had a passing test report reach the model after the last save. Only three did with the combination. After all delivery requirements, repair passes fell from five to one. Codex also lost one extraction despite identical opening inputs and no reminder on that request. Shared cache state and run variation limit attribution.
- **Activation** worked on both clients. Across the two enabled setups the model received 54 reminders after 55 successful saves. One Claude Code save hit the call limit before another model request. No reminder reached a non-code attempt. All 60 matched triples had identical first model inputs after transport normalization.

## What ran

The [protocol commit](https://github.com/DattaDhebe/ape/commit/d69d9ea7baadd8502aa7ca67eb740222d34baf41) froze [six new synthetic repairs](repairs.json) and [nine non-code controls](tasks.json) before inference. Compare setups within this study. The [earlier guide experiment](../suite-feedback/README.md) used different tasks. Some task IDs repeat across studies and identify positions only.

Each client received the same ordinary request, project rules and five restricted project tools in a fresh project and home. No setup added a paragraph to the initial request. Each round interleaved six JavaScript fixes, three typed JSON extractions, three exact classifications and three writing tasks across English, Spanish and French. The second round reversed task and client order. Every 15-session block started with a cold server and reused the model cache inside that block. The reminder alone always ran in the middle. The two rounds reuse tasks. Different languages also have different subjects.

1. **Original.** A requested check ran both public test suites and returned ordinary Node.js reports.
2. **Reminder.** The [local hook](../../../profiles/after-edit.mjs) supplied a short, fixed verification instruction after a confirmed source save. The model still chose whether to request tests. The suites and reports were unchanged.
3. **Reminder + reporter.** The same hook ran. The [APE regression reporter](../../../profiles/regression-reporter.mjs) shortened output and ran the extra suite only after a complete focused pass. The underlying five public cases stayed the same.

The trial used Codex CLI 0.177.4 and Claude Code 2.1.351 with local Qwen3 4B Instruct, Ollama 0.40.22 and Node 24.22.3. See the [plan](plan.json) for model and tool digests, temperature, limits and matching requirements. Both clients used the same MCP tools. The [adapter](context.mjs) checked native hook output and passed the exact note as a separate user-role message after the corresponding tool result for Ollama compatibility. All resulting tokens count. Hosted models and other adapters can behave differently.

## Scoring and price

One session was one attempt, including any internal corrections. First and eventual success counts are equal. All 516 calls had usage. Four Claude Code attempts hit the eight-call limit and failed. No attempt was rerun to replace a failure.

A working repair must pass five public cases and eight independent cases with input preserved. Delivery also requires a complete session and a passing report reaching the model after the last save. Three projects also require evidence of failure before editing. The [grader](../suite-feedback/report.mjs) checks the timeline. For document tasks the model must receive the named source. Three blinded AI reviewers independently voted on four criteria per distinct writing response. Each criterion required a majority. Seven distinct responses were reviewed. Identical answers to the same task share votes.

Estimated cost per success divides all spend by successful deliveries, including charges for failed attempts in the numerator. Savings equal one minus the ratio of the new cost per success to the original. Zero passes or unknown charges leave the affected comparison undefined. The model issued no bill. Rates per million tokens were $1 fresh input, $0.10 cache reads, $1.25 cache writes and $4 output. The full-price view charges both cache categories at $1 on the same calls. Local setup, spread once over 200 uses, and tools had zero provider fees. Electricity, hardware and offline grading are excluded.

The [decision rule](verify.mjs) requires at least 30% lower cost per success for every workload and overall, per client, in both rounds and pooled, at both prices. No matched pass can be lost or working repair count reduced. The combined setup also has to meet these requirements against the reminder alone.

## Reproduce the checks

From the repository root, verify the fixtures, recompute public results and test the published files offline.

```sh
node eval/agent/after-edit/run.mjs audit
node eval/agent/after-edit/summary.mjs
node --test test/after-edit.test.mjs test/after-edit-results.test.mjs
node scripts/export-after-edit.mjs
```

The CSV has one row per attempt. The public observations let readers verify costs, receipt timing, votes and delivery requirements. Regrading the original answers requires the private local records. These records, client transcripts and review forms are excluded from publication.

### Repeat the experiment locally

1. Use a separate trusted checkout with the pinned tools and model available locally. Use a fresh private trial directory. Start from the published source, which includes the reporting scripts. The [collector](run.mjs) verifies the frozen files before running.
2. Run `node eval/agent/after-edit/run.mjs mock` to check identical openings, an initial failure, an invalid edit, two saves and verification in both clients. For a separate scripted check of built-in Codex patches and Claude Code Edit and Write, run `node scripts/check-native-edit.mjs`. These checks use disposable client homes and local scripted replies. They measure activation only.
3. Run `node eval/agent/after-edit/run.mjs collect` for 180 local sessions. It refuses to overwrite attempts. Leave time for the full run.
4. Run `node eval/agent/after-edit/publication.mjs blind`. Have three reviewers independently complete only the four binary checks on their own private forms.
5. In that separate checkout, preserve the published evidence under another name before running `node eval/agent/after-edit/publication.mjs record`. This writes a new evidence file only if absent. Use `node eval/agent/after-edit/publication.mjs replay` to compare it with the matching private collection and reviews. The website exporter accepts only the original published evidence digest.
