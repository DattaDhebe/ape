# Five models on the same four-language practice set

[▶ Play the five comparisons](https://dattadhebe.github.io/ape/benchmarks/?play=1#models) · [Filter by language, task and round](https://dattadhebe.github.io/ape/languages/models.html) · [225 views in CSV](../../docs/languages/models.csv) · [Check another model](PORTABLE.md)

Every model used fewer tokens with the supplied shorter prompt. Cost per correct answer went down for two, rose for two, and could not be calculated for one. This is a test of two instruction variants on direct local model calls. It cannot establish whether APE saves money in a repository or which model to use for coding.

## Original prompt → shorter prompt

| Model | Correct / 64 | Lost / gained | Total tokens | Estimated USD per pass | Change per pass |
|---|---:|---:|---:|---:|---:|
| Qwen2.5 Coder 7B | 46 → 48 | 6 / 8 | 11,034 → 7,674 | $0.0002557 → $0.0001735 | 32.13% lower |
| Qwen3 4B Instruct | 48 → 38 | 10 / 0 | 12,410 → 10,105 | $0.0003597 → $0.0004751 | 32.08% higher |
| DeepSeek-R1 1.5B | 0 → 0 | 0 / 0 | 18,329 → 14,912 | — → — | Undefined |
| SmolLM2 1.7B | 9 → 12 | 6 / 9 | 18,899 → 12,459 | $0.0032316 → $0.0015850 | 50.95% lower |
| Phi-4 Mini 3.8B | 52 → 34 | 24 / 6 | 6,688 → 4,854 | $0.0001391 → $0.0001728 | 24.19% higher |

- **Qwen2.5 Coder 7B** gained eight passes and lost six. Each round improved by one pass.
- **Qwen3 4B Instruct** lost five passes per round. Truncated answers rose from 7 to 18 across both rounds. Output grew from 1,618 to 2,649 tokens.
- **DeepSeek-R1 1.5B** had 62 original and 63 shorter responses cut off at the shared limit. The other three also missed the exact answer. Zero successes make cost per pass and savings undefined. This result applies only to the [small local model](https://ollama.com/library/deepseek-r1:1.5b) at this budget. A larger output budget would require a separate comparison.
- **SmolLM2 1.7B** improved from five to six passes in round one and four to six in round two. The combined improvement hides six losses and only 12 correct answers out of 64 after shortening.
- **Phi-4 Mini 3.8B** fell from 26 to 17 passes in each round. Neither prompt hit the output limit.

**Grok remains unmeasured.** No hosted service was called. A lack of evidence differs from a measured zero. The [portable run pack](PORTABLE.md) supports a separate run using a runner that records the requested model, responses and full usage. Keep those results separate if the provider cannot match the local settings.

## Which calls count?

The [extension plan](https://github.com/DattaDhebe/ape/commit/49906b0f835870e60bbd81fb5ff8436d2bd66114) pins the original public cases, runner, grader and reference rates. We kept the published [Qwen2.5 Coder](coder.json) and [Qwen3](qwen3.json) measurements. We added 384 calls across [DeepSeek-R1](deepseek.json), [SmolLM2](smollm2.json) and [Phi-4 Mini](phi4-mini.json). The two Qwen models also have [six additional languages](INTERNATIONAL.md) on a different set. We exclude those here.

All five models ran under local Ollama 0.40.22 with temperature zero, seed 42, context length 4,096 and a shared 128-token output limit. The runner requests `think: false` for every model. It gives each independent chat either the original or shorter prompt and the same case. The [practice set](practice.json) contains four classification cases and four extraction cases in each of English, Hindi, Japanese and Spanish. Within each language, both rounds use the same cases. Languages share underlying examples. They are translations, so this is a small practice set.

Each model had 32 matched pairs in round one and the same pairs with both orders reversed in round two. The runner started a new single-slot server per round. A pass requires the exact case-sensitive answer after trimming outer whitespace. A truncated answer fails. There are no retries. First and eventual accuracy coincide. “Lost” means a pair went from correct to wrong, and “gained” means the reverse.

Cost per pass is estimated spend on all attempts divided by exact passes. We use $1 per million reported input tokens and $4 per million output tokens. No cache discount, setup model calls or tool charges apply. Local power, hardware and the effort to write prompts are excluded. No provider issued a bill. Each model may tokenize the same text differently. The CSV contains overlapping selections. Choose one round, language and task, or their combined fields. Adding the rows would count the same attempts repeatedly.

## Replay the public numbers

```sh
node scripts/export-models.mjs
node --test test/export-models.test.mjs test/model-explorer.test.mjs test/global-portable.test.mjs
```

The [hashes](model-hashes.json) identify the five records. Offline replay checks the inputs, ordering, model identities, settings, token counts and saved grades. The records omit generated text. A new inference run can produce different answers.

With a model already available in local Ollama, run the following from the repository root. Replace the model tag and use a fresh output filename for each run. This calls the model 128 times.

```sh
node eval/global/run.mjs --model deepseek-r1:1.5b --out deepseek.local.json
node eval/global/report.mjs deepseek.local.json --rates 1,4
```

The [coding agent studies](../agent/README.md) test client behavior separately. For example, [Qwen Code](../agent/extra-clients/README.md) is a client that ran with the Qwen3 model.
