# Do nearby test hints help a model finish a repair?

[Compare the two setups](https://dattadhebe.github.io/ape/reporter/nearby.html#repairs) · [Every round and language](results.md) · [64 attempts as CSV](../../../docs/reporter/native-repairs.csv) · [Per-call counts](evidence.json) · [Frozen protocol](https://github.com/DattaDhebe/ape/commit/978b451e4d053cf1c3e66d01642c3f982548c69a)

**Keep the hook off by default.** It gained no verified deliveries in either client. With local Qwen3 4B Instruct, Codex completed zero repairs under the full rubric. Claude Code delivered the same three correct repairs with and without a hint. Neither comparison establishes a reduction in cost per successful task.

[Where did the spend go?](timing.md) Sessions without a save accounted for 82.2% of estimated Codex spend and 25.6% for Claude Code among fully metered attempts at discounted read prices. These figures include failures. They do not measure avoidable cost. Run `node eval/agent/nearby/timing.mjs` to reproduce the breakdown. A [separate trial](../first-save/README.md) tests an earlier guide on four new repairs.

| Client and setup | First and eventual passes | Metered calls | Known tokens | Estimated USD on known usage | Attempts with incomplete usage |
|---|---:|---:|---:|---:|---:|
| Codex original | 0/16 | 93 | 678,976 | $0.1613524 | 0 |
| Codex with hook | 0/16 | 101 | ≥746,637 | ≥$0.1864977 | 1 |
| Claude Code original | 3/16 | 97 | ≥341,675 | ≥$0.1532525 | 3 |
| Claude Code with hook | 3/16 | 89 | ≥305,840 | ≥$0.1391468 | 4 |

These estimates price cache reads at 10% of fresh input. There were 380 metered calls. Eight of 64 starts have incomplete usage. Incomplete sessions are failures. Estimated amounts shown with ≥ are lower bounds. **Aggregate cost per success and savings are undefined for each comparison.** There is no basis for treating the smaller recorded Claude Code token total as a saving.

### Why the hint missed the target

- **Codex** made a confirmed edit in only three of 16 attempts in each setup. In the hook arm, 12 fully metered attempts had no saved change and one attempt lacked complete usage. Only two sessions received hints. A post-edit instruction cannot help the agent get to its first edit. The hook arm also reached the call or output limit five times, up from one. Even its known token count exceeded the full original count.
- **Claude Code** received 11 hints across ten sessions. In both setups four fixes passed all executable cases, but the first Japanese seating repair finished without a recorded passing check after the last edit. Three deliveries counted. Round one yielded 1/8 and round two 2/8 under both setups.
- **Variation** matters. Claude Code's Spanish slice had complete usage and 2/4 passes under each setup. Estimated cost per success fell 20.56% at discounted reads, below the target. This represents two distinct tasks repeated twice. Results in other languages and under different cache histories do not justify extending it.
- **Limits on interpretation** include small samples, repeated tasks, incomplete usage, local client adapters and unmatched openings. [The interruption record](continuation.md) explains why all starts remain in the denominator and how the remaining cases ran. The comparison cannot isolate the effect of the hint from differences in earlier turns or cache history.

## What the client did

Each request asks for a change to a named JavaScript file and a test run. The agent must find the test file on its own. In the original setup, only the existing project rules apply. In the comparison, [the optional setup](../on-demand/README.md#try-it-in-a-project) also installs a local hook. It can send one test naming hint after a successful save beside a single matching test. Both setups can list the files, read the source and visible test, edit the source and run the test by name. Neither setup has a general shell.

The model sees the ordinary request and unchanged project instructions. It decides whether to read, edit, verify and finish. A hint cannot help an agent that never saves. A successful tool call alone does not earn a pass.

### What changed since the delivery check

The [22 earlier sessions](../on-demand/README.md) used scripted replies. On a separate practice task with a real local model, Claude Code saved a file but received no hint. We reproduced the problem with a relative filename. The tool input used an absolute path while the result retained the relative spelling. The hook now accepts that pair only when both identify the same permitted file. We checked the fix on the practice example before freezing this trial. No practice results count toward the scores.

## Scope and matching

- The [eight new tasks](repairs.json) cover two requests each in English, Spanish, French and Japanese. Each starts with one broken exported JavaScript function and a matching test file. Each language has different tasks. Two rounds reuse the tasks. Language slices are descriptive.
- Two client versions, two setups, eight tasks and two rounds yield 64 sessions. Each attempt gets a fresh home and project. The installation uses the shipped CLI. Only isolated Codex homes receive simulated approval after verifying the exact command and script digest. No personal project or client settings are used.
- All inference uses local Qwen3 4B Instruct on Ollama 0.40.26 at temperature zero. Both clients use the same model digest, a 16,384-token context, a maximum of eight calls per session and 1,024 output tokens per call. The [plan](plan.json) pins tool and reasoning settings per client. Compare setups within a client. This trial does not benchmark hosted GPT or Claude models.
- The harness verified matching first inputs for **23 of 32 pairs**, excluding transport identifiers. An interrupted Claude Code session and a server startup failure before the last Codex block prevented checking nine first-input pairs. See [the continuation record](continuation.md). It keeps the initial guide, request, test behavior and tool list fixed. Round two reverses request order, client order and the order of setups within each client. Each planned eight-session block starts with a cold local server. One cache slot stays warm inside the block. An interruption starts the remaining tasks cold, so actual cache histories can differ. The order is matched, but earlier generated responses can affect later cache hits.
- Codex CLI 0.177.4 uses its bundled patch schema and instructions under the actual Qwen model name with deferred search disabled. To support local JSON tools, the [adapter](codec.mjs) translates a model-selected full-file replacement into one native `apply_patch` update. The [client harness](client.mjs) verifies the target and proposed change. Claude Code 2.1.351 uses its own Read, Edit and Write. A fixed [project server](tools.mjs) provides file listing and checks to both clients and file reading to Codex.
- The local provider receives fixed hook text as a separate user-role message following the corresponding tool result. Codex's initial developer instructions enter the application instructions. These adaptations are identical across setups. There is no routing, rewriting of user requests, automatic test execution or stored answer reuse.

## What counts as success

Each session is one attempt, including all corrections. The first-attempt and eventual success rates coincide. A delivery requires all three of the following.

1. The agent finishes normally with a nonempty reply.
2. Its saved function passes three visible cases and eight independent cases with inputs unchanged. The [grader](grade.mjs) requires the named export. All original functions failed both sets before collection and all reference fixes passed. Only the three public cases are available to the agent's project tools.
3. A passing report for the correct test reaches the next metered model request following that check, after the last edit. A later edit clears that evidence. Seeing a previous pass or merely stating that tests passed earns no credit.

The trusted test runner evaluates the single declaration using the existing [restricted worker](../code-grade.mjs). It never imports the edited file. The check tool grades the same cases as the visible sibling and returns a compact pass or fail. The separate hidden cases are scored after the session. Use this local harness for these synthetic functions only.

**Working fixes**, **verified changes** and **successful deliveries** count different things. A verified change can fail a hidden case. A working fix can lack a test receipt. The status column distinguishes completed responses, native exits, limits, invalid outputs and missing usage. Invalid responses include rejected or ambiguous calls. These records cannot identify a more specific cause for every model failure.

## Accounting

Sum fresh input, cache reads, cache writes and output across every provider call, including failures and internal corrections. Price each token once. Add any extra charges and the one-time setup allocation, then divide by successful deliveries. Savings equal one minus the ratio of the hook's cost per success to the original project's cost per success. Zero successes leave cost per success undefined. An unknown charge invalidates the affected price comparison. The tables show the price of the known tokens separately as a lower bound. When a session is interrupted, reported counts of saved files, hints and verified checks can also be lower bounds.

The declared reuse volume is 200 requests. Installation, hook approval, local test execution and the hook make zero extra model calls and have no provider fee. There is no inference warmup. The estimates assume USD per million tokens of $1 for fresh input, $4 for output, $1.25 for writes and either $0.10 or $1 for reads. There was no hosted bill. Local hardware, energy, human time, test preparation and grading are excluded.

For each client, the 30% target requires at least that reduction in both rounds and pooled at both read prices, with first-pass accuracy maintained or improved each time. The stretch target is 50%. Undefined costs, conflicting decisions or accuracy losses make the comparison inconclusive. The hook stays optional. The trial covers code repair only. See [the separate workload comparison](../recurring/README.md) for extraction, classification and writing under a different intervention.

## Reproduce

From the repository root, verify the frozen sources, run the offline tests and regenerate public tables from committed counters.

```sh
node eval/agent/nearby/run.mjs --verify
node --test test/nearby-codec.test.mjs test/nearby-score.test.mjs test/nearby-report.test.mjs
node eval/agent/nearby/report.mjs
```

For independent collection, use a clean checkout with the pinned clients, Git, Node 24.22.3, Ollama and the exact local model in [the plan](plan.json). The original run used Windows. Set `APE_CLAUDE_BIN` if needed and point `OLLAMA_MODELS` at the local model directory. The harness requires loopback access and permission for the clients to edit disposable files.

```sh
node eval/agent/nearby/probe.mjs
node eval/agent/nearby/run.mjs --collect
node eval/agent/nearby/run.mjs --report
```

The first command uses a separate scripted example. Collection verifies that example in both clients before inference. Collection and reporting keep local ledgers under `.agent-local/trials`. Resume only after a complete matched pair of blocks. Preserve interrupted attempts.

For the published run, the first process stopped after 17 starts. [A separate collector](follow-up.mjs) preserved them and ran the remaining tasks until a local server failed to start. The [final block](last-block.mjs) preserved all 56 starts and finished the untouched eight. The historical collectors check the exact original ledger digests. They are specific to this interrupted run. Use the ordinary collector above for a new comparison.

The published run used `node eval/agent/nearby/follow-up.mjs --report` to assemble the full ledger, then `node eval/agent/nearby/report.mjs --local` to rebuild the public artifacts. The second command also works on a completed ordinary collection. Review the changes before publishing. Only the fixed experiment fields and aggregate counts are exported.
