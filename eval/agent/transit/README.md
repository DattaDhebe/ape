# Can a named reference improve accuracy and cost?

[**▶ Compare all attempts**](https://dattadhebe.github.io/ape/scope/transit.html?play=1) · [**▶ Isolate extraction**](https://dattadhebe.github.io/ape/scope/transit.html?workload=extraction&play=1) · [Inspect cache reuse](https://dattadhebe.github.io/ape/scope/transit.html#layout) · [All prices and rounds](results.md) · [Attempt CSV](../../../docs/scope/transit.csv)

**Leave the local adapter off by default.** Across 144 sessions, all 301 calls had usage and all 144 openings matched. Both clients improved their total first-pass count. They also lost previously correct answers. A separate ambiguity check showed why a single name can be a poor basis for discarding information.

| Original → Selection | Correct on first try | Total tokens | Estimated USD per success | Saving at 10% reads | At full price |
| --- | ---: | ---: | ---: | ---: | ---: |
| Codex | 6/24 → 8/24 | 433,263 → 348,449 | $0.023433 → $0.014741 | 37.09% | 39.57% |
| Claude Code | 6/24 → 7/24 | 280,675 → 282,113 | $0.028938 → $0.022677 | 21.64% | 13.86% |

At discounted cache rates Codex’s estimated spend fell 16.12%, with 36.49% and 37.68% savings per correct result across the rounds. Claude Code’s spend fell 8.57%, with 3.28% and 35.25% savings per correct result. Claude Code used 0.51% more tokens overall. At full input prices its cost per success rose 8.25% in round one.

| First passes | Repairs | Extraction | Classification | Writing |
| --- | ---: | ---: | ---: | ---: |
| Codex | 2/6 → 0/6 | 2/6 → 6/6 | 0/6 → 2/6 | 2/6 → 0/6 |
| Claude Code | 2/6 → 1/6 | 4/6 → 4/6 | 0/6 → 2/6 | 0/6 → 0/6 |

- **Codex** gained four extractions and two labels. It lost two verified repairs and two writing passes.
- **Claude Code** gained two labels and lost one verified repair. Both clients failed every original classification, so classification savings are undefined.
- **Rule only** passed 5/24 in Codex and 7/24 in Claude Code. Moving from Rule only to Selection lost one writing pass in Codex and two in Claude Code. No repair used a shorter guide. Differences in repairs cannot be attributed to directly removing text from repair requests.
- Three independent AI reviewers agreed unanimously on 75 of 76 rubric decisions across 19 distinct replies. A two-vote majority decided the remaining criterion. A repeated identical answer to the same question uses the same vote.

## Where the target held

**Extraction alone** cleared the threshold for both clients without any lost first passes. Three independent questions each ran twice. Only the Spanish and French prompts triggered selection. Claude Code missed the Spanish one both times with every setup.

| Extraction only | Total tokens | Estimated USD per success | Savings by round at 10% reads | Pooled at 10% reads | Pooled at full price |
| --- | ---: | ---: | ---: | ---: | ---: |
| Codex | 50,259 → 40,630 | $0.010228 → $0.002202 | 75.05%, 81.05% | 78.47% | 73.27% |
| Claude Code | 30,610 → 21,126 | $0.007652 → $0.005281 | 30.99%, 30.98% | 30.99% | 30.87% |

The original-to-Selection comparison includes the coding rule. Holding that rule fixed, extraction passes went from 4 to 6 in Codex and stayed at 4 in Claude Code. Estimated cost per correct extraction fell 57.92% and 32.10%, respectively, at discounted prices. These are results for three specific questions on a local model. They do not establish savings across all lookups or hosted agents.

## The next request can cost more

In Codex round two the four full openings immediately following a shorter guide used **6,448 additional fresh input tokens** compared with those same openings under Rule only. Cache reads fell by exactly 6,448. At the study’s discount this adds $0.0058032 to the estimate for those four openings combined. At full input prices the difference is zero. In round one the counts matched. The corresponding counts in Claude Code matched in both rounds.

The totals above already include those charges. This observation depends on the task sequence. It shows why a decision based only on the current prompt size can miss a cost on the next request.

## What reaches the model

All three setups begin with the same [transport handbook](handbook.md), three JavaScript source files and five local project tools. Every user request is sent unchanged. Each attempt starts a native CLI with a new home and an isolated Git project.

| Setup | On disk | Local model input |
| --- | --- | --- |
| Original (`baseline`) | Complete reference and shared project rules | Same |
| Rule only (`scoped`) | Original plus the APE coding rule | Same |
| Selection (`optimized`) | Same as Rule only | Shared instructions, APE rule and one complete reference entry when the adapter selects it, otherwise the full guide |

The [client harness](client.mjs) installs the two APE configurations with `setup --agent=both --yes`, checks the result and verifies undo after each session. The [local adapter](../../../profiles/local-reference.mjs) is a separate experiment. Standard APE setup leaves it off. A local host binds the exact project guide and the independently reviewed handbook to two digests. The adapter can only replace that reference inside the current opening. It leaves the original files available through tools. Removing the adapter restores full delivery.

### Where selection failed

In the [earlier museum study](../museum/README.md), the selector required specific action words and accepted too few routine requests to run inference. The new approach checks a complete name and looks for evidence that the user needs more context. A separate author supplied the transport project, the [repair fixtures](repairs.json), the [other tasks](requests.json) and [24 controls](controls.json). The study deliberately favors requests naming one company. These results cannot predict how often names appear in other projects.

| Language | Repair | Extraction | Classification | Writing | Full-context controls kept intact |
| --- | --- | --- | --- | --- | ---: |
| English | Full | Full | Full | Full | 7/8 |
| Spanish | Full | One entry | One entry | One entry | 8/8 |
| French | Full | One entry | Full | Full | 8/8 |

Every selected task retained its entire matching entry, including exceptions. Those four openings used 3,001–3,095 bytes of project text. The other eight kept all 14,912 bytes, including the rule. Byte counts omit client instructions, tools and model replies. Token measurements include those costs. The CSV column `active` means APE’s rule was installed. Only `shortened` identifies a dispatch with one entry.

Control 8 describes a journey in two stages. The request names the first company explicitly and refers to the next by its destination. Keeping only the named company drops information needed for the total. That one failure rules out rollout. Controls ran offline and contribute no model calls or accuracy observations.

## How to read the evidence

- The [frozen plan and cases](https://github.com/DattaDhebe/ape/commit/f4bd8e39c026a401eae6d72388ba1f3bd16bd1a5) came before the [selector evaluation](https://github.com/DattaDhebe/ape/commit/14b430911dcd9005fc1856b16a49bcd3986ecdc3). The [measurement harness](https://github.com/DattaDhebe/ape/commit/288ceef6eda2e022c99b8b24c1c6c3c7ca2f5bbb) followed practice checks with inference blocked. The [source manifest](sources.json) fixes the data, selection decisions, tools and measurement code.
- Each client attempts every task once per setup per round. The 144 sessions repeat 12 distinct tasks. Each setup uses the same Qwen3 4B Instruct build, five tools, temperature zero, 24,576-token context, 768 output tokens per call and at most six model calls. Each 12-task block starts cold with one shared slot. Round two reverses both task and block order. The local bridge flattens tool names for Codex, pins the date and checks the guide sent to the provider. For pairing it masks only the verified guide and the initial Git commit in a separate copy of the opening.
- Repairs must change the implementation, pass two visible and eight hidden tests, preserve the input and run a passing public check after the last edit. Extraction and classification require an exact answer after trimming outer whitespace. Three AI reviewers grade each distinct anonymous writing reply independently. Every one of four criteria needs majority support. No external retries were allowed. First and eventual success coincide. A limit or missing completion counts as a failure.
- Input, output, cache traffic, tool results and internal corrections count across all attempts. Local setup over 200 uses, the adapter and local tools incur no provider fees. The report uses illustrative USD per million tokens of $1 fresh input, $4 output, $1.25 writes and $0.10 reads, then reprices reads at $1. There was no provider bill. Estimates exclude hardware, electricity, human time and outside grading.
- Cost per success divides all spend by the number of correct tasks. Zero correct tasks leave unit cost undefined. Unknown charges or incompatible cache restarts withhold affected comparisons. The primary comparison uses Original → Selection. The other two comparisons isolate the rule and the adapter. These comparisons share attempts. Count them once. The 30% and 50% thresholds require both prices, both rounds and the pooled comparison, with no lost matched first passes. The overall goal requires all workloads and both agents.
- The [cache analysis](../../../docs/scope/transit-cache.mjs) is exploratory. It groups first calls by their position in the Selection sequence and compares those same requests against Rule only. The four shorter requests are separated in each round. All four next requests return to full context. The remaining three warm requests follow a full guide. The first task starts cold. These figures are already included in the totals.

## Verify the public results

Use a checkout with Node.js 22 or 24. These commands need no model, credentials or private trial files.

```sh
node eval/agent/museum/screen.mjs
node eval/agent/transit/screen.mjs
node eval/agent/transit/run.mjs --verify
node eval/agent/transit/report.mjs --check
node --test test/museum-screen.test.mjs test/local-reference.test.mjs test/transit-panel.test.mjs test/transit-cache.test.mjs test/transit-evidence.test.mjs
```

The public export contains usage, test outcomes, votes and identifiers for synthetic cases. It supports recalculating counts, prices and comparisons. It cannot reconstruct private model replies or regrade their content.

## Collect an independent run

Use a separate Windows checkout with Git, Node.js 24.22.3, Codex CLI 0.177.4, Claude Code 2.1.351, Ollama 0.40.26 and the model digest in [plan.json](plan.json). Put the matching Codex and Ollama binaries on PATH. Set `APE_CLAUDE_BIN` to the Claude Code executable and `OLLAMA_MODELS` to the local model directory. Allow loopback and isolated project edits. Use only the reviewed synthetic test project.

```sh
node eval/agent/transit/run.mjs --probe
node eval/agent/transit/run.mjs --collect
node eval/agent/transit/review.mjs --blind
```

The collector repeats the practice probes before dispatch. A completed block can be skipped. A partial block cannot be replayed as a clean comparison. Preserve all incurred charges. Keep `.agent-local/trials/` private. Have three independent reviewers read `transit-review.json` and each supply one of `transit-votes-1.json`, `transit-votes-2.json` and `transit-votes-3.json`. Each file maps every anonymous reply ID to four bits in rubric order, using one for a met criterion.

```sh
node eval/agent/transit/review.mjs --grade
node eval/agent/transit/report.mjs --local
node eval/agent/transit/report.mjs --check
```

The local report command writes the four sanitized artifacts in that checkout. Keep private prompts, project paths, tool output, model replies and raw logs out of Git.
