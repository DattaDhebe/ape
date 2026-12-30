# Does a guide to the editor help an agent deliver a repair?

[Replay the model calls](https://dattadhebe.github.io/ape/reporter/nearby.html#first-save) · [Results by client, language and round](results.md) · [Download 32 attempts](../../../docs/reporter/first-save.csv) · [Per-call counts](evidence.json) · [Frozen protocol](https://github.com/DattaDhebe/ape/commit/e86e05b02820451f56c767d143b099cfc2df6d83)

## What happened

**Keep the guide off.** All 16 pairs had identical opening inputs. Every one of the 187 forwarded calls was metered. The guide reached all 16 guided sessions. Both clients ran Qwen3 4B Instruct locally. Costs below include failed attempts and assume a 90% discount on cache reads.

| Client | First fix passed | Verified deliveries | Total tokens | Estimated cost per delivery | Change |
|---|---:|---:|---:|---:|---:|
| Codex | 6 → 5 | 6/8 → 4/8 | 319,339 → 367,643 | $0.011157 → $0.022019 | 97.36% more |
| Claude Code | 6 → 8 | 6/8 → 6/8 | 163,072 → 139,256 | $0.010594 → $0.010438 | 1.47% less |

At full cache price, Codex cost **77.11% more** per delivery and Claude Code cost **12.58% less**. Neither reached 30%.

**Every observed first save passed all eleven checks.** The 32 sessions produced 25 saves, each in a different session. Seven sessions never saved anything. Three saved working fixes without delivering the requested verification. No session revised its source after the first save. This panel cannot estimate how often a second change would recover a bad first edit or break a good one.

- **Codex** lost one delivery in each round. In round one on the French request, the guided client spent four calls requesting checks before its first edit on call eight. The code passed independent grading, but the client hit its call limit. On the Japanese request in round two, the guided client stopped without editing. Three guided sessions hit a limit. [Calls requesting checks before a first save](results.md#spend-on-failed-attempts) rose from 1 to 11, including sessions without a save. Failed sessions accounted for 17.3% → 63.7% of estimated spend at discounted read prices. Across both setups, three further client requests were refused locally before inference. Unchanged Codex setups also differed between rounds on two of four deliveries each.
- **Claude Code** gained both French deliveries and lost both Spanish deliveries. On each Spanish run with the guide, the client checked before editing, saved a working change and replied without checking again. Outcomes were identical across repeats within each setup. Both rounds used fewer calls with the guide, 25 → 21. Across both rounds the guide cut 24,355 cheaper cache reads, added 218 fresh input tokens and added 321 output tokens, for a net reduction of 23,816 tokens. This explains why the 14.60% token reduction yielded just 1.47% estimated savings.

[Inspect the failures call by call](https://dattadhebe.github.io/ape/reporter/nearby.html#first-save) or [compare every round](results.md). The small sample and the changes between repeats limit causal claims.

## Why intervene before the first edit?

In a [different set of 64 repair sessions](../nearby/timing.md), 25 of 31 fully metered Codex sessions and 6 of 25 fully metered Claude Code sessions ended without a save. These sessions used 82.2% and 25.6% of the respective estimated spend at discounted cache prices. A post-edit reminder could never reach them. Those shares describe where the spend went. They cannot establish how much could be saved.

The local Codex adapter translates a complete-file `write_file` function into a native `apply_patch`. Codex's bundled instructions still refer to the native patch tool. The practice run checked that both names occur in their respective places. The earlier failures have no proven cause.

### Could a second check trigger prevent enough work?

In the **original** setup, [only two Claude Code attempts and no Codex attempts](repeat-checks.md) requested a second check before saving. Neither client made consecutive check requests before an edit. Even if every later call after that second pre-save check cost nothing and accuracy held, the measured spend available to remove would be 16.08% in Claude Code and zero in Codex at discounted cache prices. The ledger has no test arguments or results to establish that these were redundant checks. A repeated-check warning stays out of the default setup.

## What changed

- The original setup keeps the project rule, the user's words and the native tool configuration unchanged.
- The experimental adapter adds one [fixed tool explanation](../../../profiles/editor-map.mjs) to a confirmed full source read before a save. It describes the mapped editor for this client and how to check a matching test file. The guide only applies to requested and permitted changes. It provides no source text, examples, answers or new permissions.
- The host knows the two-file project layout, the exact editor mapping and the permitted tools. It validates the issued tool ID, result position and file contents. Partial, failed and unfamiliar reads get no guide. The adapter preserves the same suffix on that historical result for subsequent calls. It never searches the request for a filename.
- The adapter runs automatically within this local comparison. It is specific to these reviewed tool configurations. Ordinary APE setup and the separate post-edit hook remain unchanged.

## What counts as a success

Each client attempted four fresh JavaScript repairs twice per setup. One ordinary request per language in English, Spanish, French and Japanese. Each asked for a fix and relevant tests. Task and language are confounded, so a difference between languages cannot identify a language effect.

The client starts each session in a disposable project with an isolated home. It can see the original function and three public cases. An independent restricted worker evaluates the first and final changed sources on those three cases and eight held-out cases, including input preservation. The worker runs only after the client exits for these grades. Its answers never enter the model context. An agent-requested project check runs only the public cases during the session.

1. A **save** requires an observed file change following one authorized editor call. Merely asking for an edit gets no credit.
2. A **working fix** passes all eleven checks. A later save may recover a failure or break a working fix. No save fails both grades.
3. A **delivery** requires a working final fix, a completed nonempty reply and a passing project check after the last change that reached a subsequent metered model call. It is possible to fix the code and still fail delivery.

First-attempt accuracy counts deliveries per session. Each session has one attempt, so eventual success is identical. Changes within a session, including unsuccessful corrections, count toward its cost. A repeated round starts a fresh session regardless of the previous outcome. It measures variation under the same setup. Order and cache history also vary between rounds.

## Matching and costs

[The plan](plan.json) pins 30 inputs, client versions, tool and reasoning settings, Qwen3 4B Instruct, Ollama, a 16,384-token context and temperature zero. Both clients use the same local model through different native tool interfaces. The Codex patch schema comes from a bundled model profile. No hosted model was used. First-request digests exclude transport IDs. They stay local and only equality is published.

Each four-session block starts on a cold one-slot server that can reuse context within the block. Round two reverses task, client and setup order. The limit is eight provider calls per session. A reply reaching 1,024 output tokens counts as a limit failure even if the provider marked it complete. This more conservative rule and the different tasks preclude a direct accuracy comparison with the older study.

Every dispatched call is counted. A request rejected before local inference incurs no provider charge. An unmetered inference fails the attempt and makes the affected cost comparison undefined. No retries of started sessions. Setup uses no model calls and is allocated once across 200 uses. Tool fees are zero. Price estimates in USD per million tokens use fresh input at $1, output at $4, cache writes at $1.25 and reads at $0.10 or $1. These are illustrative rates. No bill, hardware or labor expense was measured.

Cost per delivery divides all spend by verified deliveries. Savings equal one minus the guide cost per delivery divided by the original cost per delivery. A group with zero deliveries has undefined cost per delivery. A 30% or 50% claim requires matching opening inputs, full usage, a qualifying reduction under both prices in both rounds and overall, and no first-attempt accuracy loss. The sample is too small to establish general performance.

## Reproduce the comparison

Run from the repository root with Node.js 24. The offline commands validate the cases, verify frozen files and regenerate public tables, CSV and demo data from the published counters.

```sh
node eval/agent/first-save/run.mjs --verify
node --test test/first-save-read.test.mjs test/first-save-bridge.test.mjs test/first-save-score.test.mjs test/first-save-report.test.mjs
node eval/agent/first-save/report.mjs
```

For independent collection, use a clean checkout with Git, Node.js 24.22.3, Codex CLI 0.177.4, Claude Code 2.1.351, Ollama 0.40.26 and the pinned local model. The original collection used Windows. Set `APE_CLAUDE_BIN` to the executable if needed and `OLLAMA_MODELS` to the local model directory. Allow loopback access and native edits to disposable projects.

```sh
node eval/agent/first-save/probe.mjs
node eval/agent/first-save/run.mjs --collect
node eval/agent/first-save/run.mjs --report
```

The probe uses a separate scripted task. Collection repeats the probe before running the model. Ledgers under `.agent-local/trials/` record starts, dispatches and charges. Resume only from a complete block. The collector refuses to replace interrupted attempts. The report command reads completed blocks and writes local evidence and a local summary. To rebuild the public-format files from a completed independent collection in your checkout, run `node eval/agent/first-save/report.mjs --local`. Review changes before sharing. Never publish local logs or private prompts.

In the [CSV](../../../docs/reporter/first-save.csv), `sourceRead`, `testRead` and `cue` are one-based indices of provider calls that first received the result or guide. `firstSave` is the call that caused the first confirmed save. Zero means the event was absent. The per-call [evidence](evidence.json) contains only fixed categories, counters and flags. It excludes source snapshots, replies, tool arguments and local identifiers.
