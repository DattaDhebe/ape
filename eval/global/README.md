# Can a shorter prompt keep the same meaning in your language?

[**Play the five-model comparison**](https://dattadhebe.github.io/ape/benchmarks/?play=1#models) · [Review 640 direct calls](MODELS.md) · [Grade another model offline](PORTABLE.md)

The five-model comparison uses the original four-language practice set. The ten-language comparison below adds six languages for the two Qwen models.

**[Compare ten languages and add yours](https://dattadhebe.github.io/ape/languages/practice.html)** · [Six-language extension](INTERNATIONAL.md) · [Agent study](../agent/languages/README.md)

[Join the challenge](https://github.com/DattaDhebe/ape/issues/1) · [Read the examples](practice.json) · [Check the protocol](PLAN.md) · [Contribute](../../CONTRIBUTING.md)

Anyone can contribute in any language, from anywhere, year-round. Start with one example or a review. The project welcomes translators, developers, researchers, teachers and open-source groups. No event registration, paid API or model is needed to start.

## Does a fixed answer format help in your language?

[Explore the six-language agent benchmark](https://dattadhebe.github.io/ape/languages/constraints.html) or [review the method](../agent/constrained/README.md). These 480 sessions kept the prompts identical and varied how the model could answer. The experiment below varies the prompts themselves.

## Ten languages, two local models

[English](https://dattadhebe.github.io/ape/languages/practice.html?lang=en) · [العربية](https://dattadhebe.github.io/ape/languages/practice.html?lang=ar) · [简体中文](https://dattadhebe.github.io/ape/languages/practice.html?lang=zh-Hans) · [Français](https://dattadhebe.github.io/ape/languages/practice.html?lang=fr) · [Deutsch](https://dattadhebe.github.io/ape/languages/practice.html?lang=de) · [हिन्दी](https://dattadhebe.github.io/ape/languages/practice.html?lang=hi) · [日本語](https://dattadhebe.github.io/ape/languages/practice.html?lang=ja) · [Português do Brasil](https://dattadhebe.github.io/ape/languages/practice.html?lang=pt-BR) · [Español](https://dattadhebe.github.io/ape/languages/practice.html?lang=es) · [Kiswahili](https://dattadhebe.github.io/ape/languages/practice.html?lang=sw)

[Choose your language](https://dattadhebe.github.io/ape/languages/practice.html) or [add a translation](https://dattadhebe.github.io/ape/languages/practice.html#translate). The editor pairs your translated instructions and messages with the English originals, preserves the answer key and checks repeated order codes. Download the JSON to run offline. You can submit a review in your own language.

**German and French illustrate why the model matters.** Short instructions raised the number of German tasks passed on both models. In French, Qwen2.5 Coder improved from 8 to 12 passes and Qwen3 fell from 14 to 6. In Kiswahili, Qwen3 had zero correct replies on either instruction. The exact answers and failed cases are useful starting points for contributors.

Each cell shows **passes out of 16 · previous passes lost · total tokens · change in estimated cost per success**. Arrows go from original to short. A minus sign means cheaper. A dash marks zero successes. Each language has eight distinct messages tested twice.

| Language | Qwen2.5 Coder 7B | Qwen3 4B Instruct |
|---|---:|---:|
| English | 14 → 12 · 4 · 1,476 → 1,026 · −17.0% | 14 → 14 · 0 · 1,512 → 1,050 · −29.2% |
| Spanish | 12 → 12 · 2 · 1,892 → 1,450 · −22.7% | 12 → 10 · 2 · 2,289 → 1,934 · +15.9% |
| Hindi | 6 → 10 · 0 · 5,706 → 3,806 · −59.4% | 12 → 6 · 6 · 6,176 → 4,784 · +103.1% |
| Japanese | 14 → 14 · 0 · 1,960 → 1,392 · −26.8% | 10 → 8 · 2 · 2,433 → 2,337 · +66.2% |
| Arabic | 12 → 14 · 0 · 2,462 → 1,556 · −44.6% | 10 → 6 · 4 · 3,116 → 2,544 · +79.3% |
| Simplified Chinese | 8 → 14 · 0 · 1,502 → 1,028 · −59.9% | 14 → 10 · 4 · 1,623 → 1,422 · +77.9% |
| Kiswahili | 4 → 2 · 2 · 3,796 → 2,647 · +47.0% | 0 → 0 · 0 · 4,514 → 3,990 · — |
| French | 8 → 12 · 0 · 2,146 → 1,568 · −50.7% | 14 → 6 · 8 · 2,260 → 2,453 · +340.6% |
| Brazilian Portuguese | 12 → 14 · 0 · 2,006 → 1,484 · −35.9% | 14 → 14 · 0 · 2,092 → 1,494 · −33.8% |
| German | 10 → 12 · 0 · 2,192 → 1,486 · −42.5% | 8 → 12 · 0 · 2,552 → 1,700 · −56.4% |

The [first four languages](PLAN.md) used 256 model calls. A [separate extension](INTERNATIONAL.md) added 384 calls under the same settings. The two models kept their original digests. These are public prompt examples with shared labels. They cannot establish a language ranking or predict a coding agent's cost. We priced all input at $1 and output at $4 per million tokens, with no provider invoice.

Recalculate the six-language extension from the public results with the command below.

```sh
node eval/global/report.mjs --cases eval/global/international.json eval/global/international-coder.json eval/global/international-qwen3.json --rounds
```

## Original four-language starter set

- **Español** · [Revisa un ejemplo](practice.json#L26-L49) y comenta en tu idioma si la versión corta cambia el sentido.
- **हिन्दी** · [एक उदाहरण देखें](practice.json#L50-L73) और अपनी भाषा में बताएं कि छोटे निर्देश से अर्थ बदलता है या नहीं।
- **日本語** · [例を一つ選び](practice.json#L74-L97)、短い指示で意味が変わるかどうかを、使いやすい言語で教えてください。

**Try the duplicate charge case.** A parcel is late and the customer was charged twice. The rule says billing takes precedence. Would a reader of the shorter instruction in your language still know which team should help? In both rounds, Qwen2.5 Coder passed this case with the original English and Spanish instructions and missed it with both shorter versions.

## First contribution in five minutes

1. Open [practice.json](practice.json) and choose a ticket or order message. The input and both instructions use the target language. Each answer uses the same machine label or identifier across translations.
2. Read the instructions independently. Check for changes to priority, negation, ambiguity, formatting or the required language. If the wording is unnatural, suggest a more natural way to ask.
3. [Comment on issue #1](https://github.com/DattaDhebe/ape/issues/1) with the language, task, case ID, expected answer and the distinction you noticed. Invent an example if that helps. Keep private conversations out of the issue.

With Node.js 22 or 24, these commands work offline from the repository root. No dependency installation is needed.

```sh
node eval/global/run.mjs
node eval/global/report.mjs --rounds
node --test test/global-practice.test.mjs test/global-report.test.mjs
```

## What changed in 256 local calls?

The shorter instructions cut input tokens on both models. **The results moved in opposite directions.** Qwen3 used 18.6% fewer total tokens, yet its estimated cost per success rose 32.1%. Output tokens grew from 1,618 to 2,649 and more responses hit the length limit. Qwen2.5 Coder used 30.5% fewer tokens and its estimated cost per success fell 32.1%. Six losses offset part of its eight gains.

| Model | First-pass accuracy | Tokens | Estimated spend | Cost per success |
|---|---:|---:|---:|---:|
| Qwen3 4B Instruct | 75.0% → 59.4% | 12,410 → 10,105 | $0.017264 → $0.018052 | $0.000360 → $0.000475 |
| Qwen2.5 Coder 7B | 71.9% → 75.0% | 11,034 → 7,674 | $0.011760 → $0.008328 | $0.000256 → $0.000174 |

Each round had 32 pairs. Correct counts repeated in both rounds, 24 → 19 for Qwen3 and 23 → 24 for Qwen2.5 Coder. The two rounds reverse the order of cases and prompts. They reuse the same examples and seed, so they do not double the number of independent examples.

These are direct comparisons of two supplied prompts on public practice data. The runs do not use coding agents or APE’s automatic setup. They cannot establish end-to-end savings or language-wide performance. Both prompts remain examples. APE keeps its usual behavior.

### How to read the results

Read each arrow as original → shorter. Each row combines four examples over two rounds. The last row combines all languages and tasks. Lost and gained count paired changes in correctness. The grader requires a case-sensitive exact answer after trimming outer whitespace. Extra text and responses truncated at 128 output tokens fail. There are no retries. Eventual and first-pass accuracy are the same.

The local models issued no bill. Estimates charge $1 per million input tokens and $4 per million output tokens, with no cache discount. Every call counts, including failures. Divide total spend by passes. A dash means zero successes and undefined cost per success. Percent changes use unrounded numbers.

### qwen3:4b-instruct

| Language | Task | Round | Passes | Lost / gained | Truncated | Input | Output | Total tokens | Est. spend | Per success |
|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| en | classification | both | 8/8 → 8/8 | 0 / 0 | 0 → 0 | 634 → 498 | 16 → 16 | 650 → 514 | $0.000698 → $0.000562 | $0.000087 → $0.000070 |
| en | extraction | both | 6/8 → 6/8 | 0 / 0 | 0 → 0 | 780 → 476 | 82 → 60 | 862 → 536 | $0.001108 → $0.000716 | $0.000185 → $0.000119 |
| es | classification | both | 8/8 → 8/8 | 0 / 0 | 0 → 0 | 866 → 722 | 16 → 16 | 882 → 738 | $0.000930 → $0.000786 | $0.000116 → $0.000098 |
| es | extraction | both | 4/8 → 2/8 | 2 / 0 | 1 → 4 | 964 → 676 | 443 → 520 | 1,407 → 1,196 | $0.002736 → $0.002756 | $0.000684 → $0.001378 |
| hi | classification | both | 8/8 → 6/8 | 2 / 0 | 0 → 0 | 2,990 → 2,022 | 16 → 16 | 3,006 → 2,038 | $0.003054 → $0.002086 | $0.000382 → $0.000348 |
| hi | extraction | both | 4/8 → 0/8 | 4 / 0 | 4 → 8 | 2,650 → 1,722 | 520 → 1,024 | 3,170 → 2,746 | $0.004730 → $0.005818 | $0.001182 → — |
| ja | classification | both | 8/8 → 8/8 | 0 / 0 | 0 → 0 | 880 → 656 | 16 → 16 | 896 → 672 | $0.000944 → $0.000720 | $0.000118 → $0.000090 |
| ja | extraction | both | 2/8 → 0/8 | 2 / 0 | 2 → 6 | 1,028 → 684 | 509 → 981 | 1,537 → 1,665 | $0.003064 → $0.004608 | $0.001532 → — |
| all | all | both | 48/64 → 38/64 | 10 / 0 | 7 → 18 | 10,792 → 7,456 | 1,618 → 2,649 | 12,410 → 10,105 | $0.017264 → $0.018052 | $0.000360 → $0.000475 |

### qwen2.5-coder:7b

| Language | Task | Round | Passes | Lost / gained | Truncated | Input | Output | Total tokens | Est. spend | Per success |
|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| en | classification | both | 8/8 → 4/8 | 4 / 0 | 0 → 0 | 634 → 498 | 16 → 16 | 650 → 514 | $0.000698 → $0.000562 | $0.000087 → $0.000140 |
| en | extraction | both | 6/8 → 8/8 | 0 / 2 | 0 → 0 | 780 → 476 | 46 → 36 | 826 → 512 | $0.000964 → $0.000620 | $0.000161 → $0.000077 |
| es | classification | both | 6/8 → 4/8 | 2 / 0 | 0 → 0 | 866 → 722 | 16 → 16 | 882 → 738 | $0.000930 → $0.000786 | $0.000155 → $0.000197 |
| es | extraction | both | 6/8 → 8/8 | 0 / 2 | 0 → 0 | 964 → 676 | 46 → 36 | 1,010 → 712 | $0.001148 → $0.000820 | $0.000191 → $0.000102 |
| hi | classification | both | 0/8 → 4/8 | 0 / 4 | 0 → 0 | 2,990 → 2,022 | 20 → 16 | 3,010 → 2,038 | $0.003070 → $0.002086 | — → $0.000522 |
| hi | extraction | both | 6/8 → 6/8 | 0 / 0 | 0 → 0 | 2,650 → 1,722 | 46 → 46 | 2,696 → 1,768 | $0.002834 → $0.001906 | $0.000472 → $0.000318 |
| ja | classification | both | 6/8 → 6/8 | 0 / 0 | 0 → 0 | 880 → 656 | 16 → 16 | 896 → 672 | $0.000944 → $0.000720 | $0.000157 → $0.000120 |
| ja | extraction | both | 8/8 → 8/8 | 0 / 0 | 0 → 0 | 1,028 → 684 | 36 → 36 | 1,064 → 720 | $0.001172 → $0.000828 | $0.000147 → $0.000103 |
| all | all | both | 46/64 → 48/64 | 6 / 8 | 0 → 0 | 10,792 → 7,456 | 242 → 218 | 11,034 → 7,674 | $0.011760 → $0.008328 | $0.000256 → $0.000174 |

[Qwen3 counts](qwen3.json) · [Qwen2.5 Coder counts](coder.json) · [Frozen inputs and scoring](https://github.com/DattaDhebe/ape/commit/88f2781d93a14792ba55363814ede7b26a694b0b)

The public records include model digests, case IDs, stop reasons, token counts and pass flags. The offline report checks the records and recalculates totals. Regrading a response requires a new run because raw responses are discarded.

## Run your own comparison

Use two distinct locally installed models that support these chat settings. The runner starts a temporary, cloud-disabled Ollama server for each round and closes it afterwards. The following commands use our model names. Replace them with the names of your installed models as needed. A single run is also a useful contribution.

```sh
node eval/global/run.mjs --model qwen3:4b-instruct --out first.local.json
node eval/global/run.mjs --model qwen2.5-coder:7b --out second.local.json
node eval/global/report.mjs first.local.json second.local.json --rounds --rates 1,4
```

Use a new output filename for each run. Add `--json` to the report for numeric accuracy, cost and savings by model, language, task and round. It checks model digests so an alias cannot count as a second model. A failed server or missing token counts invalidate the comparison. Disclose interruptions, including any partial costs, separately. The output records model names and case IDs. Check these for private details before sharing.

## Add a language or task

- Copy the practice array into a new file. For a new language, copy one group and change `language` to a language tag such as `fr-CA`, `ar` or `sw`. Adapt both instructions and all inputs in the new group. Keep its task name, case IDs, order and expected strings aligned with the original. Any writing system is welcome.
- For a new exact-answer task, choose a new lowercase task name and stable case IDs. Include a routine case, an exception and a counterexample. Add the same task in another language when you can. Use synthetic or openly licensed text with attribution. Ask a fluent reviewer to check equivalence and identify unreviewed translations.
- Run `node eval/global/run.mjs --cases my-cases.json` to validate the new array. For live runs and the report, pass the same `--cases my-cases.json` option each time. Keep the original practice file unchanged so its published measurements remain reproducible.
- Open a small pull request referencing [#1](https://github.com/DattaDhebe/ape/issues/1). Include the language, intended distinction, scoring rule and verification command. Explain any change in meaning that resisted translation.

## Extend the benchmark

The wider challenge includes tested code repairs in any programming language and writing tasks graded against a blinded rubric. Use the [agent evaluation guide](../agent/README.md) for those workloads. This starter runner supports exact text answers only.

**Try the [agent comparison](https://dattadhebe.github.io/ape/languages/).** See what happened when the project guide matched the language of each request. The [study](../agent/languages/README.md) compares three setups in Codex and Claude Code on one local model. A useful next contribution is to repeat it with a different model, new tasks or another language.

For a full study, predeclare fresh held-out cases in three or more languages using at least two scripts. Include two or more distinct local models and report each one separately. Match the agent version, model, reasoning, tools, project contents and cache conditions across both sides. Keep user requirements fixed. Price setup, optimization, cache reads and writes, tools, retries and failures once each. Publish only reviewed, nonprivate evidence. Flag losses per task even when pooled accuracy rises. The [30% goal](../../GOAL.md) concerns correctly completed tasks. **A well-documented failure is a useful result.**
