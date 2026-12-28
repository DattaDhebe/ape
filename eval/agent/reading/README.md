# When does a project file belong in the answer?

[Inspect all 108 synthetic requests](https://dattadhebe.github.io/ape/reporter/source-check.html) · [Frozen criteria](screen.json) · [Previous test](../approved/README.md) · [Earlier agent trial](../tool-guide/README.md)

**Automatic attachment stays off.** A local rule that looked at the requested answer found three of nine required files. It also selected a local project file when a French user was asking about an email attachment with the same name. A filename alone cannot establish which copy the user meant.

| Method on these 54 new requests | Correct / 9 | Missed | Wrong path | Unwanted selections / 45 |
|---|---:|---:|---:|---:|
| [Source phrase](../../../profiles/approved-request.mjs) | 0 | 9 | 0 | 0 |
| [Requested answer](../../../profiles/reading.mjs) | 3 | 6 | 0 | 1 |

The [second frozen test](https://github.com/DattaDhebe/ape/commit/7cccc84845c900ec3da6bf8bfa3fab86e1394f95) used independently authored [answer tasks](tasks.json), [controls](controls.json) and [repair projects](repairs.json). The new rule looks for a requested record, classification or written answer and checks for competing instructions. It found one document in each language, with one extraction, two classifications and no writing tasks. Neither rule selected a document on any of the six repairs or three self-contained requests.

The rule needed at least six correct documents, a correct choice in each language and workload, no wrong paths and no unwanted selections. We made no changes to either selector after its own freeze. No model answered the screening tasks. Both selectors stay outside normal setup and the package.

## Why source delivery matters

In a [separate earlier trial](../tool-guide/results.md), 72 attempts required a document. A receipt means the required source actually appeared in a model call after a tool result. All 57 attempts without a receipt failed the answer check itself, even before applying the requirement for evidence. Five of the 15 attempts with a receipt passed. The client chose whether to look up the file, so these figures cannot establish what would happen if the host supplied it automatically.

| Client | Source received | Attempts | Answer correct | Calls | Tokens | Estimated USD |
|---|---|---:|---:|---:|---:|---:|
| Codex | No | 32 | 0 | 32 | 174,411 | $0.0312171 |
| Codex | Yes | 4 | 0 | 12 | 67,531 | $0.0112450 |
| Claude Code | No | 25 | 0 | 25 | 55,498 | $0.0600397 |
| Claude Code | Yes | 11 | 5 | 33 | 75,769 | $0.0368731 |

This [replay](receipts.mjs) groups repeated attempts across three earlier setups. All 72 had usage. The two interruptions in that trial were on repairs and make some comparisons inconclusive. Attempts without a source consumed 229,909 tokens. We cannot infer how much of that usage could be saved. The local model issued no bill. Estimates use the earlier [discounted rates](../tool-guide/plan.json). Cost per success is undefined for groups with zero passes.

## What ships in the read-only launcher

In `ape ask --track`, the first mention of a supported document name now triggers a reminder on the status stream. This mode has no file-reading tools. Include any needed public text and check the answer before accepting or reusing it. The notice also works in `--reuse`. Use `--full` with ordinary tracking to disable it.

The [notice](../../../profiles/source-notice.mjs) detects literal names ending in .txt, .md, .csv, .tsv, .json, .yaml or .yml. It never opens a file, infers permission, changes the answer or sends an extra request. It stores one flag per session. A mention can be a quotation or a prohibition. In an offline check treating each of the 108 cases as a fresh session, the notice appeared on 18 of 18 document requests and 68 of 72 negative controls. It stayed silent on all 12 repairs and six inline requests. It makes no judgment about whether the user needs a file.

In four completed local Qwen3 4B Instruct checks, both clients showed one reminder for a filename and none for a self-contained control. The reminder appeared only on stderr. The test file held a unique marker, which appeared on neither output stream. This alone cannot prove what the client read. The checks used fresh projects and processes. A unit test verifies that a second mention in the same session stays silent.

| Client | File request, fresh input + output | Control, fresh input + output | Reminders, file / control |
|---|---:|---:|---:|
| Codex CLI 0.177.4 | 5,259 + 135 | 5,262 + 3 | 1 / 0 |
| Claude Code 2.1.351 | 1,407 + 13 | 1,410 + 3 | 1 / 0 |

Both cache counters were zero. The file request and control have different inputs, so these are activation checks only. An earlier check stopped without a verified usage record. A subsequent run finished the two Codex checks and stopped during the Claude Code version check. We ran the two Claude Code checks separately. The table covers the four completed checks and cannot establish total spend across all starts.

## Reproduce

Run the following checks from the repository root. They verify 54 independent requests, exercise the six broken projects and their reference fixes, regenerate the example viewer and audit the earlier anonymous records.

```sh
node eval/agent/reading/screen.mjs
node eval/agent/reading/receipts.mjs
node scripts/export-source-check.mjs
node --test test/reading.test.mjs test/source-notice.test.mjs test/source-check-demo.test.mjs test/source-check-results.test.mjs
```

The [separate live check](../../../scripts/check-source-notice.mjs) requires Git, Node.js 24, Codex CLI 0.177.4, Claude Code 2.1.351 and local Ollama 0.40.22 with Qwen3 4B Instruct. Set `OLLAMA_MODELS` to the absolute location of the local model store. Run `node scripts/check-source-notice.mjs` for both clients or append `codex` or `claude` to test one. This launches real local inference on two synthetic prompts per client and checks the output channels. It does not grade the answers or measure a cost change.
