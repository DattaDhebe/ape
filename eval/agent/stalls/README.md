# Can a warning prevent enough repeated work?

**Leave automatic warnings off.** The candidate found 4 of 24 stuck requests and interrupted one productive sequence with an unnecessary suggestion. Only four of the 497 baseline sessions with complete records even showed a pattern consistent with a repeated tool error and another model call. Seven other sessions were incomplete. We found no evidence that this approach can deliver a general [30% saving per successful task](../../../GOAL.md).

[Explore the cost estimates](https://dattadhebe.github.io/ape/reporter/stalls.html) · [Frozen comparison](https://github.com/DattaDhebe/ape/tree/2f18363df63c83689efc4e295e7fcca3f4f8e479/eval/agent/stalls) · [Practice with a client](#try-it-locally)

## Independent detection test

Two independent authors supplied new synthetic [stalls](failures.json) and [controls](controls.json) without reading the detector. We used the earlier [within-request panel](../work/README.md) during development. The new test covers 247 observations in 60 traces. We read events as data and executed none of the commands in those files.

| Policy | Detected / 24 | Missed | False alarms / 36 | Quiet controls | Passed |
| --- | --- | --- | --- | --- | --- |
| [Earlier](../../../profiles/work.mjs) | 2 | 22 | 1 | 35 | No |
| [Candidate](../../../profiles/repeated-failure.mjs) | 4 | 20 | 1 | 35 | No |

Both needed at least 12 detections and zero false alarms. The earlier policy found stalls 05 and 17. The candidate found 04, 05, 06 and 09. It recognized none of the twelve cycles with more than one operation. Many actual errors lacked a recognized diagnostic line, and the candidate declined exit codes above 127, including Git exits of 128.

Both warned on the third failure in control 31. The fourth attempt found the build manifest. Three real failures can look identical while a background job is about to finish. A suggestion has a cost and can distract the agent. Neither policy cancels a command, suppresses a retry or reuses an earlier test result.

The candidate needs explicit host approval. The trusted host supplies the full diagnostic, command, exit status, monotonically increasing event number, request number and state revision. It must report every completion in order and invalidate the streak on progress, parallel activity, uncertainty or an intentional repetition. The observer keeps at most eight keyed digests in memory and can return one fixed advisory per request. It matches three identical failures or two consecutive copies of a sequence of two to four failures. Do not treat arbitrary text from a file or model as a verified observation.

## How much work comes after a failure?

We analyzed the 504 original project attempts in [initial](../initial/README.md), [readback](../readback/README.md), [recovery](../recovery/README.md), [example](../example/README.md), [listing](../listing/README.md), [grounded](../grounded/README.md) and [contextual](../contextual/README.md). Each study used both native clients, two repeats, local Qwen3 4B Instruct, six repairs and four requests per other workload. We counted sessions with **at least one model call after** the selected failure. A failed tool here includes a failed test the user needed to see. It does not imply an agent mistake.

| Agent | Workload | Attempts | Missing usage | After first failure | After third failure | Possible repeated pattern |
| --- | --- | --- | --- | --- | --- | --- |
| Codex | Repair | 84 | 3 | 45 | 6 | 0 |
| Codex | Extraction | 56 | 0 | 10 | 0 | 0 |
| Codex | Classification | 56 | 0 | 7 | 0 | 0 |
| Codex | Writing | 56 | 0 | 12 | 0 | 0 |
| Claude Code | Repair | 84 | 4 | 48 | 10 | 4 |
| Claude Code | Extraction | 56 | 0 | 8 | 0 | 0 |
| Claude Code | Classification | 56 | 0 | 8 | 0 | 0 |
| Claude Code | Writing | 56 | 0 | 8 | 0 | 0 |

**Frozen analysis.** We allowed any three tool failures, even different operations separated by progress. All 16 recorded attempts that reached this point failed. For a generous upper bound, make every later model call free and grant every affected task a pass. Keep earlier charges, all unrelated results and the original cache history fixed. At the first failure we applied the same calculation separately. The later a warning arrives, the less work it can change.

For a given client, study, workload and repeat, let total spend be C, later spend L, original successes S and affected unsuccessful attempts F. The original estimate per pass is C / S. The best possible estimate under these assumptions is (C − L) / (S + F). We report the proportional reduction between them. Zero original passes or missing charges leave that percentage undefined. Costs include failed attempts. There were no external retries and first and eventual passes were equal. Local setup had zero provider cost over 200 uses. Ollama issued no bill. Assumed prices per million tokens were $1 input, $4 output, $0.10 cached read and $1.25 cached write. The full price comparison values all inputs at $1. Hardware, power and grading are excluded.

Only the Codex repair baselines in Recovery and Grounded and the Claude Code repair baseline in Contextual potentially reached 30% after three failures in both repeats and overall at both prices, even with perfect free corrections. No non-code workload had a third failure followed by a model call. We did not pool costs across studies.

**Additional check after the screen.** In four of those 16 sessions, consecutive failures repeated the same tool names and response byte lengths. The two Listing attempts alternated between testing and writing. Missing charges elsewhere in the same workload prevent a price estimate. The two Contextual attempts repeated a check on one project. The remaining calls accounted for 7.2% of that workload's spend at discounted prices. The optimistic reduction in cost per success reaches 33.7% only by also turning both attempts into passes. Identical lengths cannot establish identical diagnostics, unchanged state or whether advice would help.

These are descriptive limits on recorded calls. The original agents had no warning. The assumptions exclude any change to unrelated work, cache conditions or tool charges. The [interactive comparison](https://dattadhebe.github.io/ape/reporter/stalls.html) shows both prices and each repeat, including inconclusive rows.

## Try it locally

For a disposable exercise with Node 22 or 24, use the GitHub package or run the example from a checkout.

```sh
npx --yes --ignore-scripts --package=DattaDhebe/ape ape-retries --preview
```

```sh
node examples/retry-host.mjs --preview
```

In an MCP client, start a fresh local stdio process with command `node`, the absolute path to [retry-host.mjs](../../../examples/retry-host.mjs) and argument `--stdio`. Use `--manual` for the control. This practice host treats the entire connection as one exercise. Disconnect after the exercise. It allows just two fixed Node options and cannot execute a command supplied by the model. Normal APE project setup never starts it.

[Four isolated sessions](../../../scripts/check-stalls.mjs) installed and checked APE with a pre-existing rule. Codex CLI 0.177.4 and Claude Code 2.1.351 received matching opening inputs across modes. A scripted local provider chose four obsolete-option calls, followed by a successful version check. Both clients received an advisory with the third failure only in the enabled session. The fourth attempt still ran. This verifies delivery through an MCP tool. Model behavior and general shell hooks remain untested here.

## Reproduce

Run the first four commands offline from a checkout. The last command requires both local CLIs. Set `APE_CLAUDE_BIN` for an alternate Claude executable.

```sh
node eval/agent/stalls/screen.mjs --details
node eval/agent/stalls/opportunity.mjs --details
node scripts/export-stalls.mjs
node --test test/repeated-failure.test.mjs test/stalls-study.test.mjs
node scripts/check-stalls.mjs
```

After scoring, the practice tool began using `node` as the executable label in its diagnostic. This prevents a local path containing a word such as “network” from suppressing the practice advisory. We updated only that host's digest in the [plan](plan.json), repeated all four client checks and verified that the [original plan and practice host](../../../test/stalls-study.test.mjs) reproduce after reversing this one-line change. The observer, traces, thresholds and scoring code stayed frozen.
