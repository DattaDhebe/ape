# Does a reminder help agents return one label?

**Keep the reminder off.** Neither client gained or lost a single exact pass. With discounted cache reads, both spent more per correct label. The reminder reached just three of the 24 requests and none of the 36 controls.

[Explore the results and try a request](https://dattadhebe.github.io/ape/languages/label-hook.html) · [Results by language and round](results.md) · [Download CSV](https://dattadhebe.github.io/ape/languages/label-hook.csv)

## What changed

Each client answered the same 24 requests twice per setup. Every attempt used one metered call. The arrows compare the original client with the same client running the hook. The estimates below discount cache reads. All 192 sessions count, including failures.

| Client | First and final passes | Total tokens | Estimated spend | Estimated USD per success |
|---|---:|---:|---:|---:|
| Codex | 20/48 → 20/48 | 254,864 → 255,010 | $0.0398528 → $0.0457828 | $0.0019926 → $0.0022891 |
| Claude Code | 24/48 → 24/48 | 99,082 → 99,334 | $0.1003720 → $0.1006240 | $0.0041822 → $0.0041927 |

**Codex** passed 10 of 24 in each round with either setup. The number of wrong but valid choices rose from eight to ten. In each setup two responses contained the correct label inside Markdown, which failed the exact output requirement. The remaining failures fell from 18 to 16.

**Claude Code** passed 12 of 24 in each round with either setup. In each setup it returned ten wrong choices and 14 other failures. No reply contained a single recognized Markdown wrapper around a choice.

### Why the price changed

| Client | Fresh input | Cache reads | Cache writes | Output | Cost per success with discounted reads | Cost per success with full input price |
|---|---:|---:|---:|---:|---:|---:|
| Codex | 13,900 → 20,750 | 240,488 → 233,848 | 0 → 0 | 476 → 412 | 14.88% higher | 0.02% lower |
| Claude Code | 97,378 → 97,630 | 980 → 980 | 0 → 0 | 724 → 724 | 0.25% higher | 0.25% higher |

Codex used 6,850 more fresh input tokens and read 6,640 fewer tokens from cache. At the discounted rate that added $0.006186 in input charges. Saving 64 output tokens offset only $0.000256. Pricing all inputs equally nearly erased the difference. Spanish requests illustrate why cache history matters. None received the reminder, yet Codex used fewer cached tokens on those sessions. This experiment measures a sequence of requests and cannot isolate the cost of one reminder.

On the [42 Codex pairs without a reminder](results.md#cost-on-requests-without-a-reminder), discounted spend rose from $0.0312788 to $0.0342668. That accounts for $0.002988 of the $0.005930 total increase, about half. Full-price spend on these pairs was identical. Claude Code's spend on its 42 pairs without a reminder stayed the same under either price.

### How many failures could the reminder reach?

The selector matched two English, zero Spanish and one French request out of eight per language. After two rounds, each client had already answered four of those six attempts correctly without the reminder. Suppose both remaining failures had passed while total spend and every other answer stayed fixed. Codex would have gone from 20 to 22 correct, reducing cost per success by **9.09%**. Claude Code would have gone from 24 to 26, a **7.69%** reduction. These hypothetical improvements would still fall short of 30%.

On a [separate offline screen](../choice-screen/README.md), a second selector looked for an explicit single answer and a list of alternatives. It matched 7 of 24 fresh requests compared with zero for the original selector on that set. Both stayed silent on all 48 controls. Neither met the minimum in any language, so the second selector stopped before model testing.

## Earlier project failures

In the [earlier project comparison](../workbench-role/README.md), all 72 classification attempts failed. A [retrospective breakdown](previous.json) found 22 wrong but allowed choices and 50 other outputs, including prose or unrecognized values. All attempts completed. None returned just a recognized Markdown wrapper around an allowed choice. Of the 36 attempts requiring a source file, 24 had no record of receiving the source. These overlap the answer categories. The current trial uses self-contained requests and different tasks, so comparing the pass counts between studies cannot establish an improvement.

## What ships in tracking

In the optional read-only launcher, `ape ask codex --4b --track` or `ape ask claude --4b --track` can now flag one word copied from the request and wrapped in Markdown. The [notice](../../../profiles/markdown-notice.mjs) appears on stderr at most once per session. It costs no model tokens and changes neither the reply nor its rating. Use `--full` to silence it. A word may be incorrect or intentionally formatted. Check the requested format and meaning before removing anything.

A [retrospective replay](notice.mjs) of all 192 replies triggered four notices. All four came from **one Spanish request** in Codex, repeated in both rounds and setups. The hook stayed silent on that request. The replay left all four failures in place. It cannot establish how often users would avoid a retry or save money. Normal project setup installs neither experimental selector.

## How the hook runs

The [frozen implementation](https://github.com/DattaDhebe/ape/commit/ef9e49560ee92e39c6b46320a0ef061af194a944) preceded the comparison. The [hook](../../../profiles/label-hook.mjs) runs locally on `UserPromptSubmit`. It checks for a standalone instruction to give one label, rejects competing requests and emits only a fixed reminder on a match. It never inserts user text into instructions or accesses the project. Either way, the user sends the original request once.

In fresh temporary projects the collector checked project rules, user text, tool definitions and reasoning settings. The baseline had no hook. The second setup included the hook for every session, even if it stayed silent. We modeled review of that exact command in an isolated Codex home. No user configuration changed. These checks do not establish activation on other client versions.

The local model template ignores late Codex developer messages. The [adapter](transport.mjs) moved only the exact verified reminder to the end of the existing developer instructions. Claude Code kept its native reminder placement. A comparison copy removed the reminder and session identifiers when matching the openings. All delivered text counted toward usage. Both setups retained the same five limited project tools and original client roles.

### Cases, grading and cost

One author supplied [eight scenarios in three languages](choices.json). A different author supplied [36 controls](controls.json), including coding requests, mixed tasks and quoted instructions. Each control ran with and without the hook in each client against a scripted refusal before inference. All 144 openings matched after accounting for the expected activation. Controls have no model scores or usage estimates.

Each setup ran all 24 classification requests twice per client. One session allowed up to three model calls with 256 output tokens per call. Internal tool calls count toward that limit. First and final passes coincide. Only the exact expected option after removing outer whitespace passed. The scorer received the three allowed options and the answer key. The hook saw only the request. The [local format checker](../labels/README.md) identified Markdown wrappers for diagnostics. It never changed the answer or grade.

We used Codex CLI 0.177.4, Claude Code 2.1.351, Node.js 24.22.3, Ollama 0.40.22 and local Qwen3 4B Instruct at temperature zero with 16,384 context tokens. Each setup started with a cold process and shared a single model cache across its 24 sessions. The second round reversed request, client and setup order. Changing one input can change the cost of later inputs even when the hook stays silent.

Ollama issued no bill. Estimated USD per million tokens were $1 fresh input, $0.10 cache reads, $1.25 cache writes and $4 output. The full-price view charges all input at $1 on the same calls. Setup once over 200 uses, the hook and local tools added no provider fees. Estimates exclude grading, hardware and electricity. Cost per success includes charges for failures and all internal calls, divided by correct deliveries. A zero-pass or incomplete bill leaves the affected price and savings undefined.

The [plan](plan.json) requires at least four selections per language, no unwanted activations, complete usage, no matched losses and at least 30% lower cost per success per language and overall. This must hold for each client at both prices in each round and pooled. The stretch target is 50%. This trial covers only single labels in small repeated sets.

## Reproduce the comparison

From the repository root, run these offline checks. No model or account is required.

```sh
node eval/agent/label-hook/run.mjs audit
node eval/agent/label-hook/report.mjs verify
node eval/agent/label-hook/previous.mjs verify
node eval/agent/choice-screen/screen.mjs
node scripts/export-label-hook.mjs
node --test test/label-hook.test.mjs test/label-hook-previous.test.mjs test/label-hook-results.test.mjs test/choice-screen.test.mjs test/markdown-notice.test.mjs
```

The [public observations](evidence.json) contain only outcomes and call counters. The [CSV](../../../docs/languages/label-hook.csv) has one row per attempt. Public checks recompute the decisions, charges and totals. Regrading actual responses requires the private collection.

For a separate replication use a trusted fresh checkout, the pinned binaries and local model from the plan, Git and an empty private trial directory. You can set `APE_CLAUDE_BIN` to the Claude executable.

1. Run `node eval/agent/label-hook/run.mjs mock` once for the activation checks. Run `node eval/agent/label-hook/run.mjs collect` for the 192 classification sessions. The collector refuses to overwrite starts and resumes only after two complete matched blocks.
2. Preserve the original evidence under a different name in that checkout. Run `node eval/agent/label-hook/report.mjs record` and then `node eval/agent/label-hook/report.mjs replay` to compare the anonymous record to the private files. The website exporter accepts only the original published digest.
3. Run `node eval/agent/label-hook/notice.mjs` for the retrospective notice check. `node eval/agent/label-hook/previous.mjs replay` separately requires the earlier workbench records. Keep all raw answers, client sessions and local ledgers private.
