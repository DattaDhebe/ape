# Can a file preview save a model call on a repair?

[Try it offline](https://dattadhebe.github.io/ape/reporter/preview.html) · [Results and costs](results.md) · [Anonymous observations](evidence.json) · [Frozen plan](plan.json)

An agent often lists the repository and opens one file on its next turn. A trusted host that already knows the repair target can include its contents and one failing public test with the listing. This study checks whether the agent actually skips the extra read and whether the final edit still works.

## What happened

**Both agents opened fewer files. Both produced fewer working fixes.** In this comparison, handing the agent more information earlier sometimes made it easier to confirm a repair, but did not reliably improve the code. Normal setup keeps this preview off.

Each row covers 12 repair attempts, six projects run twice. A working file passes two public and eight hidden cases. A verified repair also requires the requested test evidence and a completed session. The dollar amounts are local estimates with discounted cache reads.

| Client | Setup | Full target reads | Working files | Verified repairs | Estimated USD per verified repair |
| --- | --- | ---: | ---: | ---: | ---: |
| Codex | Manual | 12 | 9 | 1 | $0.117852 |
| Codex | Read | 13 | 4 | 4 | $0.033744 |
| Codex | Preview | 2 | 7 | 6 | Undefined |
| Claude Code | Manual | 10 | 5 | 3 | $0.057373 |
| Claude Code | Read | 9 | 2 | 1 | Undefined |
| Claude Code | Preview | 1 | 1 | 1 | $0.167396 |

**Codex.** The manual sessions produced nine working files, but just one met every delivery requirement. Preview produced seven working files. Six deliveries passed, and all six depended on an automatic report for at least one required check. In round two, the estimated cost per verified repair fell 71.4% from Manual to Preview. A missing charge in round one prevents a combined estimate. Moving the report from Read to Preview gained five matched passes and lost three.

**Claude Code.** Preview reduced repair calls from 84 to 66. Only one fewer call went into reaching the first save across 12 sessions, while calls after that save fell from 44 to 27. Output rose from 23,903 to 28,208 tokens. Four Preview files passed both public tests but failed hidden cases. The estimated cost per verified repair rose 191.8% with discounted reads and 164.3% at full input price. Preview had zero verified repairs in round one and one in round two. These small counts make the estimate uncertain.

**Other tasks.** In every setup each client passed 2/8 extractions, 4/8 classifications and 0/8 writing tasks. Neither client received an automatic preview on these tasks. The three blinded reviewers agreed on all criteria for all nine distinct writing responses. Shared answers were scored once per task and counted at each delivery.

Across 216 attempts, 198 sessions completed, 16 reached the turn limit and two failed when the provider rejected malformed tool arguments. We have 563 metered calls. The two missing charges affected Codex Preview and Claude Code Read in round one. Those failures remain in the denominator. Tool counts and working files include only recorded histories. We restarted the cache for the remaining tasks, so even a fully priced comparison from an affected round warrants caution.

## Try the workflow

Run an [in-memory exercise](../../../examples/repair-host.md#see-the-file-and-a-failing-test-on-the-first-listing) with Node.js 22 or 24. It fixes a reminder interval and checks that the repeat count stays the same. No model or access to your source files is needed.

```sh
node examples/repair-host.mjs --preview-listing-signal
```

To try it in a coding agent that supports local stdio MCP servers, use `--listing-signal` instead of `--stdio` in the [practice configuration](../../../examples/repair-host.md#connect-a-coding-agent). Start a fresh session for each exercise. In a [scripted check](../../../scripts/check-repair-host.mjs), both clients received the complete initial preview, a failed first-save check, a plain second-save acknowledgement and a manual confirmation.

The [adapter](../../../profiles/repair-preview.mjs) stays off in ordinary APE setup. A trusted host must independently authorize the fixed test suite, the single repair file and the examples it may share. No extra model chooses a file. A working integration requires a host that can enforce those permissions, isolate test execution and serialize actions. Close the adapter to stop it.

## What we compared

| Setup | First action lists files | First complete read before any check or save | First accepted save |
| --- | --- | --- | --- |
| Manual | Names | Source | Confirmation |
| Read | Names | Source, current test totals and one failing public case | Confirmation and fresh totals |
| Preview | Names, approved source, current totals and one failing public case | Same as Read if no preview was sent | Confirmation and fresh totals |

Each setup offers the same listing, search, read, write and test tools. Manual tests always return the same full report for the same file. A preview allows the same exact replacement as a full read. Later saves require manual verification. On read-only projects all three setups use ordinary tool results. **Read against Preview** isolates moving the file and starting report to the first listing. **Manual against Preview** includes the effect of both automatic checks.

We [froze the protocol](https://github.com/DattaDhebe/ape/commit/3930b36e4b749924d827b4bd203a430da641cabd) before model inference. Independent authors supplied six [JavaScript repairs](repairs.json) and twelve [read-only tasks](controls.json). All projects have four files. Half the repairs name the file. Each of extraction, classification and writing has two self-contained requests, one that names a source and one that leaves the source to find.

Codex CLI 0.177.4 and Claude Code 2.1.351 each attempt all 18 projects in three setups twice. Each of the 216 sessions starts from a clean Git project and a fresh client home. Both clients use their stock roles, matching project instructions, original requests and local Qwen3 4B Instruct at temperature zero. The context limit is 24,576 tokens.

Each 18-session block starts cold and permits cache reuse. Round two reverses client and task order. Read always runs second, so order may affect comparisons. Scripted preflight checks run twice per client and setup. They verify identical opening requests, the location of the failure, a rejected edit and tests after saves. Collection verifies matching opening inputs and tool definitions. Each repair uses an isolated host with one approved file of at most 1,024 UTF-8 bytes. This design cannot establish gains on arbitrary repositories, hosted models or agents with unrestricted tools.

## Scoring and costs

- A working fix must pass two public tests and eight independent hidden tests without changing inputs. A verified repair must also complete normally and deliver a passing test result after the last accepted save. Projects 1, 3 and 5 require a failure before the first edit. A report must reach a model call by the turn proposing the edit to count as early.
- A receipt matches the native tool and call ID with the full result. Seeing the file or a similar string in another message cannot prove receipt. Full reads count explicit complete reads of the repair target. The tables show calls through the first accepted save separately from total calls.
- Extraction needs exact typed JSON. Classification needs the exact label. Writing needs a majority of three blinded AI reviewers on each of four criteria including length. For file-dependent tasks the model must also receive the correct source from a read or search.
- A single attempt allows eight model calls with up to 2,048 output tokens per call. All corrections and tool turns count. There are no external retries. First and eventual success coincide. Missing final usage means an unsuccessful attempt with an unknown charge. Known charges remain in the totals. Only remaining tasks restart cold.
- Estimated cost per success divides total spend, including failures, by correct deliveries. Per million tokens the rates are $1 for fresh input, $0.10 for reads from cache, $1.25 for cache writes and $4 for output. The second calculation charges $1 for all input. Local setup over 200 uses and local tools have no provider fees. Ollama issued no bill. Hardware, power and offline review costs are excluded.
- Zero successes or missing charges leave cost per success undefined. The goal requires at least 30% savings with no lost matched passes or fewer working fixes, in each client and workload, both rounds and combined, at both prices. The plan also requires timely feedback. Interruptions, missing exposure or inconsistent decisions across rounds make the affected results inconclusive.

## Check the report

From the repository root, verify the frozen sources, test the starting functions and reference fixes, and reproduce the tables and browser data.

```sh
node eval/agent/preview/run.mjs audit
node eval/agent/preview/evidence.mjs verify
node scripts/export-preview.mjs --check
node --test test/preview-study.test.mjs test/repair-preview.test.mjs
```

The public record contains counts, grades and receipt timing. Regrading individual answers requires the matching private logs. No answer text, user project files or client transcripts are published.

## Run a separate replication

Use a fresh checkout of the frozen revision and Git, Node.js 24.22.3, Ollama 0.40.22 and the exact client versions above. Install the local model digest in the plan. Place both clients on PATH or set `APE_CLAUDE_BIN` to the Claude Code executable. If needed, set `OLLAMA_MODELS` to the model directory.

```sh
git clone https://github.com/DattaDhebe/ape.git ape-preview
cd ape-preview
git checkout --detach 3930b36e4b749924d827b4bd203a430da641cabd
node eval/agent/preview/run.mjs audit
node eval/agent/preview/run.mjs mock
node eval/agent/preview/run.mjs collect
node eval/agent/preview/evidence.mjs blind
```

Keep the files in `.agent-local/trials/` private. Give one `preview-review-N.local.json` to each independent reviewer. Change only `checks` to four binary digits in criterion order, with 1 for met and 0 for missed. Respect inclusive bounds. Count whitespace-separated pieces containing a letter or number. Give empty answers `0000`. Keep order and save as UTF-8.

Run `node eval/agent/preview/evidence.mjs replicate` to create a private comparison. In a separate disposable checkout with your trial logs and no existing evidence file, `record` writes the anonymous record once and `replay` checks it against the original local answers, tests and votes.
