# Does one revision fix a missed word count?

**Only Claude Code’s writing results cleared the price and accuracy thresholds.** The check raised delivered writing passes from 4 to 8 of 24 for Claude Code and from 10 to 12 of 24 for Codex. Neither client improved first-draft accuracy. Both used more tokens. An unrelated request also triggered the selector in a separate check, so **automatic retries stay off**.

[Try the local preview and compare results](https://dattadhebe.github.io/ape/length/) · [Study plan frozen before inference](https://github.com/DattaDhebe/ape/commit/faaf061) · [Anonymous counts and grades](evidence.json)

## Results

We ran 144 sessions in 72 matched pairs. Each agent ran 18 tasks twice per setting. All 154 calls had usage records. First passes were identical within every matched pair. The baseline had no revisions, so its first and final results are the same. Prices below are estimated US dollars per delivered success at the illustrative cache discount. Positive savings mean lower cost per success. The last column removes the discount.

| Client | Workload | Off | On first | On final | Retries | Cost off | Cost on | Savings | Full-price savings |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Codex | code | 2/4 | 2/4 | 2/4 | 0 | $0.00427 | $0.00427 | 0.0% | 0.0% |
| Codex | extraction | 4/4 | 4/4 | 4/4 | 0 | $0.00059 | $0.00059 | 0.0% | 0.0% |
| Codex | classification | 4/4 | 4/4 | 4/4 | 0 | $0.00053 | $0.00053 | 0.0% | 0.0% |
| Codex | writing | 10/24 | 10/24 | 12/24 | 4 | $0.00249 | $0.00237 | 4.9% | 2.4% |
| Codex | all | 20/36 | 20/36 | 22/36 | 4 | $0.00190 | $0.00188 | 0.7% | -1.3% |
| Claude Code | code | 2/4 | 2/4 | 2/4 | 0 | $0.00304 | $0.00304 | 0.0% | 0.0% |
| Claude Code | extraction | 4/4 | 4/4 | 4/4 | 0 | $0.00149 | $0.00149 | 0.0% | 0.0% |
| Claude Code | classification | 4/4 | 4/4 | 4/4 | 0 | $0.00143 | $0.00143 | 0.0% | 0.0% |
| Claude Code | writing | 4/24 | 4/24 | 8/24 | 6 | $0.00986 | $0.00561 | 43.1% | 33.5% |
| Claude Code | all | 14/36 | 14/36 | 18/36 | 6 | $0.00408 | $0.00348 | 14.8% | 4.2% |

### Variation by repeat

| Client | Workload | Repeat | Off | On first | On final | Retries | Cost off | Cost on | Savings | Full-price savings |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Codex | writing | 1 | 5/12 | 5/12 | 6/12 | 2 | $0.00207 | $0.00202 | 2.7% | 2.5% |
| Codex | writing | 2 | 5/12 | 5/12 | 6/12 | 2 | $0.00291 | $0.00272 | 6.5% | 2.4% |
| Codex | all | 1 | 10/18 | 10/18 | 11/18 | 2 | $0.00188 | $0.00187 | 0.7% | -1.3% |
| Codex | all | 2 | 10/18 | 10/18 | 11/18 | 2 | $0.00191 | $0.00190 | 0.7% | -1.3% |
| Claude Code | writing | 1 | 2/12 | 2/12 | 4/12 | 3 | $0.00982 | $0.00559 | 43.1% | 33.5% |
| Claude Code | writing | 2 | 2/12 | 2/12 | 4/12 | 3 | $0.00989 | $0.00564 | 43.0% | 33.4% |
| Claude Code | all | 1 | 7/18 | 7/18 | 9/18 | 3 | $0.00407 | $0.00347 | 14.9% | 4.3% |
| Claude Code | all | 2 | 7/18 | 7/18 | 9/18 | 3 | $0.00409 | $0.00349 | 14.7% | 4.2% |

Each control workload had the same outcome in each repeat for both clients. Both repaired the trailing slash function and missed the inclusive bounds fix. Both passed the two extractions and two classifications. No control received a retry. The [interactive breakdown](https://dattadhebe.github.io/ape/length/#results) includes every workload, repeat, token category and price.

### What changed

- **Codex** made four revisions. Both radio briefs moved into range and passed. Both pottery signs grew from 13 to 26 words, overshooting the 15–22 word request. At full input prices the entire mix became 1.3% more expensive per success.
- **Claude Code** made six revisions. Both radio briefs and both relay speeches moved into range and passed. Both pottery signs reached the required length but still missed a content requirement. Only 8 of 24 delivered writing responses met all requirements.
- **Costs** rose in total. Codex went from 36 to 40 calls and Claude Code from 36 to 42. The extra passes lowered estimated cost per success under discounted cache pricing. The gain came from two distinct writing requests across both clients. No previously successful task failed with the check.
- **Review** covered 43 distinct writing answers. The three AI reviewers agreed on every criterion. They may share biases. The findings do not demonstrate lower bills or better coding accuracy.

## When should a check run?

We [froze the first selector](https://github.com/DattaDhebe/ape/commit/1d79bfe) before checking its independent examples. We used those results to develop the [second selector](https://github.com/DattaDhebe/ape/commit/f0eacfa) and its failures to develop the [third](https://github.com/DattaDhebe/ape/commit/974f6ff). Each had fresh examples and a separate writing panel. No model answers informed these revisions.

| Selector | Eligible requests recognized | Ineligible requests selected | Writing tasks recognized |
| --- | ---: | ---: | ---: |
| [First](../../../profiles/word-range.mjs) | [7/20](audit.json) | 2/40 | [0/10](tasks.json) |
| [Second](../../../profiles/draft-range.mjs) | [8/30](holdout.json) | 2/50 | [0/12](replication.json) |
| [Third](../../../profiles/word-budget.mjs) | [15/20](screen.json) | 1/40 | [4/12](final.json) |

The first two policies could never request a revision on their panels, so neither went to inference. The last one treated “Write it in 32–44 words, using the same tone as before” as self-contained. It needs earlier context. Even one false activation disqualifies automatic use in general projects. The [offline preview](https://dattadhebe.github.io/ape/length/) reproduces the tested behavior, including this error.

We measured the third policy on all twelve self-contained writing tasks, including the eight it skipped. The check selected the pottery sign, ferry announcement, radio brief and relay speech. A selected request can still run once if its first answer fits or looks like a question, refusal or code. The [six controls](controls.json) include word ranges that describe a program or quoted text. None qualified.

## How the experiment works

- **Activation** uses temporary [Codex](https://developers.openai.com/codex/hooks/) and [Claude Code](https://code.claude.com/docs/en/hooks) hooks in synthetic Git projects. Each session starts with a fresh home. Both arms observe submission and completion. Only the optimized arm can request a single revision. The observer checks session and turn identity. The model receives the original request unchanged. No tool definitions reach the model. No hook runs in the user's own projects.
- **Delivery** uses the first assistant answer to score first-attempt accuracy. A revision adds a second charge and replaces the draft for the final score. Each session still represents one task. Codex can expose both messages, so a real integration would need to handle intermediate output. A failed delivery never receives final credit.
- **Comparison** uses local Qwen3 4B Instruct, temperature zero, a 12,288-token context and up to 512 output tokens per call. The adapter pins the environment date and preserves the client’s opening instructions. We compare opening inputs within each matched pair, excluding only session metadata, cache keys and Codex message IDs. Client settings and raw tool inventories must match the development probe. Each 18-task block starts with a cold server and allows reuse within the block. Repeat two reverses task and client order and swaps which arm goes first. A revision can change the cache available to later tasks.
- **Accuracy** requires four frozen rubric criteria and the inclusive length range. Three independent AI reviewers see anonymous task, answer and rubric records. Each criterion needs two votes. Identical answers to the same task receive one shared review. The counter splits on whitespace and counts tokens containing a letter or number. Controls require a bare JavaScript function passing executable tests, exact typed JSON or one exact label.
- **Cost per success** divides all attempt costs by delivered passes. Per million tokens we assume $1 for fresh input, $0.10 for cache reads, $1.25 for cache writes and $4 for output. The full-price sensitivity values cache reads and writes at $1. Every measured call counts once. Setup adds no model call or fee over 200 uses. There are no paid tools. Hardware, electricity and independent grading are excluded. These are price estimates. Missing usage or zero successes make cost per success undefined.
- **Decision** requires at least 30% savings at both prices in each repeat and combined for each workload and agent, with no lost matched first or final passes. The stretch threshold is 50%. A screen failure alone rules out adoption. Two repeats on the same synthetic tasks cannot establish general performance on other models, real codebases or hosted services.

## Reproduce

From the repository root, check the [frozen protocol](plan.json) and recompute grades and prices from [anonymous evidence](evidence.json) without inference.

```sh
node eval/agent/length/run.mjs audit
node eval/agent/length/evidence.mjs verify
node scripts/export-length.mjs
```

For new trials use a disposable checkout, Git, Node.js 24.22.3, Codex CLI 0.177.4, Claude Code 2.1.351 and Ollama 0.40.22. Put the native binaries on PATH or set `APE_CLAUDE_BIN` for Claude. Use a local `OLLAMA_MODELS` directory containing the pinned `qwen3:4b-instruct` digest. The mock uses fixed responses and no inference. Collection starts private loopback servers. No provider key is needed.

```sh
node eval/agent/length/run.mjs mock
node eval/agent/length/run.mjs collect
node eval/agent/length/evidence.mjs blind
```

Give each independent reviewer only one `.agent-local/trials/length-review-N.local.json` file. Set `checks` to four bits in rubric order, using 1 for met and 0 for missed. Judge the rubric separately from length. Keep requests, replies and other fields unchanged. Run `node eval/agent/length/evidence.mjs replicate` for a new local result. The original collectors can use `replay` to compare their private records against the public aggregates. Keep all local records private. Public verification can reproduce the arithmetic and rubric majorities, but cannot independently reassess undisclosed answers.
