# When can a saved answer skip a model call?

[Compare costs and accuracy](https://dattadhebe.github.io/ape/repeat/) · [Results](results.md) · [Frozen plan](plan.json) · [Synthetic tasks](tasks.json) · [Anonymous evidence](evidence.json)

**Use `/keep` only after checking an answer that will stay correct.** Reuse can save a call on an exact repeat. It can also repeat a mistake. Ordinary project setup leaves this option off.

## What happened

**Neither client met the full target.** Each client skipped 16 of 40 calls on this deliberately repetitive mix. We simulated keeping all 48 eligible new answers across the four Reuse blocks. Half of the 32 replays repeated a wrong answer.

| Original → Reuse | Correct out of 40 | Wrong replays out of 16 | Estimated savings per success with discounted reads | With full input price |
| --- | --- | --- | --- | --- |
| Codex | 18 → 15 | 9 | 61.8% | 27.0% |
| Claude Code | 18 → 21 | 7 | 20.2% | 45.0% |

Codex lost three correct extractions. Claude Code gained three correct repairs. **The same gains and losses were already present before replay.** Stable and Reuse passed exactly the same requests. Against Stable, skipping repeat calls reduced estimated cost per correct delivery by 32.0% in Codex and 12.7% in Claude Code with discounted cache reads. At full input price the reductions were 40.0% and 39.6%.

Holding the empty client home path fixed explains much of the discounted Codex result. Compared with Installed, cache reads rose from 139,273 to 203,737 tokens across 40 calls. The estimated cost per success fell 54.4% with discounted reads and rose 0.2% at full price. In Claude Code the same change left cache reads unchanged.

On first occurrences alone, Codex passed 10 → 8 of 24 and Claude Code passed 11 → 12. Neither cleared the savings and accuracy checks. All 80 writing deliveries missed at least one criterion. Three blinded AI reviewers agreed on all 34 distinct responses. A separate local word count confirmed that 32 were too short. The two within range missed another requirement. Writing cost per success is undefined.

These are small, paired samples on one local model. The [round-by-round tables](results.md) include failures, price sensitivity and every workload. There were no missing charges.

## Try a checked answer

From the root of a trusted Git project, choose one command. You need Node.js 22 or later, the corresponding native client and Ollama with `qwen3:4b-instruct` installed locally. The isolated Claude Code runner requires a project without `.claude/settings.json`.

```sh
npx --ignore-scripts github:DattaDhebe/ape#c5b3522a281429fd6f3fc035b8601e2c2afbe32c ask codex --4b --track --reuse
npx --ignore-scripts github:DattaDhebe/ape#c5b3522a281429fd6f3fc035b8601e2c2afbe32c ask claude --4b --track --reuse
```

1. Enter `Which number is larger, 14 or 19? Return only the number.` Check for `19`.
2. If correct, type `/keep` and check the save notice. Enter the same line again. A match shows “Reused reply · no model call.”
3. Rate the second answer too. Use `/pass` to accept without saving a new reply. Use `/fail` to reject and remove it, or `/retry` to reject it and ask the model again.
4. Use `/forget` to clear all saved replies or `/exit` to end the session. Omitting `--reuse` restores ordinary tracking.

In a separate terminal check both clients returned the correct number twice with one model call each. In another check the same local model gave a wrong answer to a simple sorting request in Claude Code. We rejected it with `/fail`. These examples are outside the measured comparison.

The interactive launcher takes one independent, read-only request per line. Paste all relevant code or data. Avoid actions, time-sensitive facts and answers that depend on unseen files. Reuse requires `--4b --track` and is incompatible with piped input and `--full`.

APE holds up to 16 approved replies in memory, evicting the oldest first. Requests and replies must each fit in 16 KiB of text. The [matcher](../../../profiles/remember.mjs) checks the exact request, project root, model, client, instructions and tools, ignoring known per-launch identifiers. A changed input needs a fresh answer. A client version change ends the session.

## What the comparison measures

Each client runs four setups in the same disposable project. Every turn starts a fresh client with an empty home. The home path can appear in the model input, so the study measures its effect separately.

| Setup | Project instructions | Client home path | Saved answers |
| --- | --- | --- | --- |
| Original | Existing rule | New each turn | None |
| Installed | Existing rule plus [APE](../../../profiles/coding.md) | New each turn | None |
| Stable | Same as Installed | Fixed | None |
| Reuse | Same as Installed | Fixed | Kept for one block |

Compare Reuse with Original for the whole change, Installed for the optional feature, or Stable to isolate replay. Installed versus Stable measures the path change. The runner checks setup and undo, clean Git status, request text, project rules and client settings. Stable and Reuse must have matching request fingerprints.

Each block starts with a cold local server, one model slot and a 12,288-token context. The first 12 requests cover three tasks per workload. Then the first eight recur once each. Round two reverses task and client order. The full study covers 2 clients × 4 setups × 2 rounds × 20 requests = 320 deliveries.

**The simulation saves every eligible answer before grading.** This deliberately tests a 40% duplicate rate and counts incorrect replays as failures. It cannot predict real approval rates, editing performance or hosted bills. The duplicate-only view excludes the cost of generating the original answers. Use the full mix for total cost and first occurrences to check new work.

### Scoring and prices

Each delivery gets one attempt, so first-pass and eventual accuracy coincide. JavaScript fixes must pass eight executable cases each and preserve inputs. Extraction requires exact typed JSON. Classification requires the exact case-sensitive label. Writing must pass all four rubric criteria by majority vote on each.

Estimated cost per success divides spend across **all** attempts by correct deliveries. Savings equal one minus the ratio of new to baseline cost per success. The rates per million tokens are $1 fresh input, $0.10 cache reads, $1.25 cache writes and $4 output. The second estimate prices all input at $1. Local Ollama issues no bill. Setup over 200 uses, tools and extra model calls cost zero here. Estimates exclude hardware, power, approval and grading.

A replay adds no model charge. An unmetered call counts as a failure with unknown cost. Missing charges or zero passes leave the affected cost per success undefined. The target requires at least 30% savings (50% stretch) without losing any previously correct delivery, for each client and workload at both prices, in each round and pooled. New requests must also pass these checks.

## Verify the public report offline

From the current repository root, check the frozen sources and reference fixes, anonymous records and exported report. Regrading answers requires the private trial files.

```sh
node eval/agent/repeat/run.mjs audit
node eval/agent/repeat/evidence.mjs verify
node scripts/export-repeat.mjs --check
```

## Run an independent comparison

Use a disposable checkout of the [frozen revision](https://github.com/DattaDhebe/ape/commit/c5b3522a281429fd6f3fc035b8601e2c2afbe32c). Use Git, Node.js 24.22.3, Codex CLI 0.177.4, Claude Code 2.1.351 and Ollama 0.40.22 on PATH. You can set `APE_CLAUDE_BIN` to the Claude executable and `OLLAMA_MODELS` to the local model directory. Match the model digest in the plan. No provider keys are needed.

```sh
git clone https://github.com/DattaDhebe/ape.git ape-repeat
cd ape-repeat
git checkout --detach c5b3522a281429fd6f3fc035b8601e2c2afbe32c
node eval/agent/repeat/run.mjs audit
node scripts/check-remember.mjs
node eval/agent/repeat/run.mjs mock
node eval/agent/repeat/run.mjs collect
node eval/agent/repeat/evidence.mjs blind
```

The first two client checks use mock providers. Collection runs the local model and can resume only after complete groups of four matched blocks. Keep the logs and review forms in `.agent-local/trials/` private.

Give each of three independent reviewers one `repeat-review-N.local.json` file without revealing the client or setup. Change only `checks` to four characters in rubric order, using `1` for met and `0` for missed. Count whitespace-separated pieces containing a letter or digit. Word limits are inclusive. Empty answers receive `0000`. Save as UTF-8 without a byte order mark and preserve row order.

```sh
node eval/agent/repeat/evidence.mjs replicate
```

This grades the run and writes `.agent-local/trials/repeat-replication.local.json`. To reproduce publication in the disposable checkout, run the following once. `record` creates a new `evidence.json` only if absent. `replay` compares it against the same private runs and votes.

```sh
node eval/agent/repeat/evidence.mjs record
node eval/agent/repeat/evidence.mjs replay
node eval/agent/repeat/evidence.mjs verify
```
