# Test the same prompts on another chat model

Use the [four-language practice set](practice.json) with a runner you control. You can use this format for a future Grok, DeepSeek, Qwen or other chat-model run if the runner accepts separate system and user messages and reports full token usage for each request. Each run covers **one model revision**. This page describes the protocol and adds no model results.

The exporter and grader use Node.js 22+ and local files only. Neither uses a network connection, credentials or a model. Inference happens separately. A hosted runner can incur charges for **128 requests per model**. Check its cost and privacy terms before sending anything.

## 1. Export from the repository root

```sh
node eval/global/portable.mjs export prompts.local.json
```

Choose an unused file. Both commands require the Git-ignored `*.local.json` suffix. Keep replies private and outside shared folders. Git ignore rules do not secure a file.

The pack includes a format version, fixture digest, requested settings and 128 ordered trials. Each trial has an opaque ID and two messages. Only send the messages as chat content. The runner needs neither the fixture nor the answer key. IDs distinguish repeated requests and detect order or content mismatches against the local fixture. They do not hide differences in prompt length or prove what a runner actually sent.

## 2. Collect one result per trial

The [practice schedule](PLAN.md) covers English, Spanish, Hindi and Japanese. Each language has four classification and four extraction cases. In the first 64 trials each original instruction precedes its shorter version. Trials 65–128 reverse both the case order and the instruction order.

- Process the array serially. Start a fresh chat for every trial. Keep the provided messages and roles exactly as given. Disable tools, extra instructions, prompt truncation and retries. Use one fixed model revision, reasoning mode and cache policy. Reset the runtime between rounds when possible and disclose any differences.
- Request temperature 0, seed 42, thinking off, a 4,096-token context and at most 128 output tokens. Preserve the requested `settings` object. List unavailable controls once each in `unsupported` using `temperature`, `seed`, `thinking` or `contextTokens`. An empty list means all were applied. The 128-token output cap is mandatory. If a control differs, document the actual setting and treat comparisons with the original run as inconclusive.
- Copy the exact ID and actual model revision for each reply. Use a public model identifier of up to 128 characters, starting with a letter or digit and containing only ASCII letters, digits or `_.:@+/-`. The report prints this name. Never put a key, account ID or private endpoint there.
- Record positive integer token counts, including message framing and cached input. Count each token once. Include any generated reasoning in output without recording its text. The combined count must fit 4,096 tokens. Use `stop` for a normal completion and `length` for output cut off at a limit. Record the final answer exactly, including whitespace and extra text. Use an empty string for an empty answer.
- If a request fails, a required count is unknown, or there is another finish reason, keep the run incomplete. Disclose the interruption and any spending separately. Never retry a single answer, invent a count or omit a failure to complete a comparison.

The following adapter sketch assumes your own `runOne` function converts the runner’s reply to the five fields shown. Keep the raw reply file local. Use one file per model. Write a single UTF-8 JSON object with unique fields, integer numbers in decimal notation and at most 2,097,152 UTF-16 code units.

```js
import { readFile, writeFile } from 'node:fs/promises';

const { format, fixture, settings, trials } =
  JSON.parse(await readFile('prompts.local.json', 'utf8'));
const run = { format, fixture, settings, unsupported: [], trials: [] };
for (const { id, messages } of trials) {
  const { model, input, output, reason, response } = await runOne(messages, settings);
  run.trials.push({ id, model, input, output, reason, response });
}
await writeFile('replies.local.json', JSON.stringify(run), { flag: 'wx', mode: 0o600 });
```

## 3. Grade locally

```sh
node eval/global/portable.mjs grade replies.local.json
node eval/global/portable.mjs grade replies.local.json --json
```

The grader regenerates all 128 IDs in order and rejects missing, repeated, mismatched or reordered entries, changed model identifiers and invalid usage. Both output formats omit individual replies and trial IDs. Inspect the model name and settings before sharing an aggregate report.

**Read original → shorter within one run.** Each answer gets one attempt. First and eventual passes coincide. Exact, case-sensitive answers pass after trimming outer whitespace. Truncated responses fail even if the visible text matches. A loss means only the original passed on that pair. A gain means only the shorter instruction passed. Check both counts and both rounds even if overall accuracy holds steady. Pooled rounds repeat the same 32 cases.

The JSON rows include individual rounds 1 and 2 and pooled round 0, per language and task, per task across languages, and overall. `accuracy` is passes divided by attempts. `saved` is 1 minus shorter cost per success divided by original cost per success. Positive values mean a reduction. With zero passes, cost per success on that side and the savings comparison are undefined (`null` or a dash).

Estimates use **$1 per million input tokens and $4 per million output tokens** for every attempt, including failures. Divide total estimated spend by passes. The two supplied prompts have zero generation cost, so the [reference volume of 200 uses](PLAN.md) adds no setup charge. There are no tools, retries or cache discounts in this calculation. Hardware and authoring time are excluded. Provider invoices can differ, and runtime versions, tokenizers, caching and reasoning settings vary across providers. Treat counts and model identity as runner-reported.

Use the results to compare these two public prompts on this model. They cannot establish a provider ranking, automatic optimizer savings, coding-agent accuracy or progress toward the end-to-end 30% target. For published local measurements see the [practice results](README.md).
