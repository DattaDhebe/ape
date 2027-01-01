# APE benchmark reports

[← APE overview](../README.md) · [Save button challenge](https://dattadhebe.github.io/ape/#practice)

[**▶ Play the agent and model comparisons**](https://dattadhebe.github.io/ape/benchmarks/?play=1) · [Explore all five local models](https://dattadhebe.github.io/ape/languages/models.html) · [Check another chat model](../eval/global/PORTABLE.md)

Compare each experiment with its own baseline. Check the number of correct answers, retries and missing charges before interpreting savings. The results below come from local runs with specific tasks and models.

- [Testing individual changes](#testing-individual-changes)
- [Automatic field selection](#automatic-field-selection)
- [Packing project data](#packing-project-data)
- [Semantic state across five clients](#semantic-state-across-five-clients)
- [Do plain-code replies pass more tests?](#do-plain-code-replies-pass-more-tests)
- [Does a shared opening improve results?](#does-a-shared-opening-improve-results)
- [Do shorter instructions pay off?](#do-shorter-instructions-pay-off)
- [Can a local JSON check avoid a retry?](#can-a-local-json-check-avoid-a-retry)
- [What reduced cost per correct task?](#what-reduced-cost-per-correct-task)
- [Repair checks, retries and document selection](#repair-checks-retries-and-document-selection)
- [Earlier trials with test feedback and reminders](#earlier-trials-with-test-feedback-and-reminders)
- [Automatic checks and first attempts](#automatic-checks-and-first-attempts)
- [Reduce token costs](#reduce-token-costs)
- [Memory, caching and model choice](#memory-caching-and-model-choice)

## Testing individual changes

[How much could cheaper opening calls save in a coding project?](../eval/agent/project-cache/README.md) Across 180 sessions, even the best possible discount on remaining fresh input for later openings fell short of 30% for every setup. [See the 90 comparisons by client, workload, setup and round](../eval/agent/project-cache/results.md).

In [288 new sessions](../eval/agent/cache-repeat/README.md), Codex passed 11 → 12 of 48 and Claude Code 22 → 22 with the guide and stable context. Both used more tokens. Estimated cost per success fell 37.29% and 42.00% with discounted cache reads. At full input price, Codex saved 6.48% and Claude Code cost 4.35% more. [Compare both studies without pooling them](https://dattadhebe.github.io/ape/languages/warm-path.html?study=repeat). [First study](../eval/agent/warm-path/results.md) · [Replication](../eval/agent/cache-repeat/results.md)

[Did a tested suggestion improve code repairs?](../eval/agent/patch-search/README.md) In 144 local sessions, Claude Code verified one more fix at 10.41% lower estimated cost per verified fix. Codex verified three fewer and one charge was missing. [See gains and losses](https://dattadhebe.github.io/ape/reporter/patch-search.html) or [try the three examples](https://dattadhebe.github.io/ape/reporter/patch-lab.html).

[What does a shorter first reply save?](../eval/agent/ceiling/README.md) At discounted cache prices, cost per correct task fell 7.47% for Codex and 10.43% for Claude Code. The two clients kept the same first and final passes. [Compare 192 calls including retries](https://dattadhebe.github.io/ape/languages/ceiling.html#limits).

[Can a Kiswahili task note help?](../eval/agent/gloss/README.md) On new requests, both clients halved retries but lost two previously correct final results each. [Explore the results](https://dattadhebe.github.io/ape/languages/ceiling.html#gloss) or [try the exact label and ID check](https://dattadhebe.github.io/ape/accept/labels.html).

[Can a filename identify the right document?](https://dattadhebe.github.io/ape/reporter/source-check.html) Inspect three local checks covering 162 requests in English, Spanish and French. On the [latest 54 requests](../eval/agent/whole-read/README.md), correct file choices rose from 1 to 4 of 9, while unwanted choices rose from 1 to 2 of 45. Automatic attachment remains off. A [replay of the earlier tool guide trial](../eval/agent/reading/README.md#why-source-delivery-matters) shows how many failed answers lacked a source receipt.

[Does naming tools in project rules help?](../eval/agent/tool-guide/README.md) With the guide and reporter, Codex went from 7 to 10 correct deliveries in 30 attempts and Claude Code from 12 to 13. Codex used 24.7% more tokens and cost an estimated 8.7% less per success. Missing usage rules out a Claude Code savings estimate. [Compare accuracy, document use and cost by round](https://dattadhebe.github.io/ape/reporter/tool-guide.html#codex-combined).

[Should the agent start?](../eval/reporter/regression/launch.md) Requiring a failure in two focused tests blocked six of 12 necessary repairs in a fixed replay. Testing all five public cases first blocked one. [Explore the launch decisions](https://dattadhebe.github.io/ape/reporter/proof.html#launch). In a separate [multilingual document check](../eval/agent/documents/README.md), the selector missed nine of nine required sources. Neither experiment used a model or established savings.

[Does an automatic reminder after an edit help?](../eval/agent/after-edit/README.md) With the reminder and shorter reports, Codex used 5.9% fewer tokens but lost five passes in 30 attempts. Claude Code used 6.2% fewer tokens and gained two passes. Its estimated cost per success improved in only one round. [Explore all three setups](https://dattadhebe.github.io/ape/reporter/after-edit.html).

[Compare the original project, APE’s guide and an experimental first read](../eval/agent/opening-read/results.md). Claude Code completed 11 of 24 tasks correctly, up from 7. Codex went from 4 to 6. All additional passes came from two Spanish requests. A pause left the full Codex cost unknown. [Explore both rounds and cache prices](https://dattadhebe.github.io/ape/opening-read/#sessions).

[Can an agent safely shorten a long project guide?](../eval/agent/component/README.md) On a print shop project, the selector dropped context on three requests that needed the full guide. Both guide selectors remain off.

### Does a conditional summary improve exact replies?

[Compare 512 fresh sessions](https://dattadhebe.github.io/ape/scope/contract.html?play=1). Across 64 replies per setup, the conditional instruction increased Codex first passes from 24 to 33 and reduced estimated cost per success by 26.31%. Claude Code fell from 32 to 26 and cost 29.44% more per success. Both used more tokens. Prices assume discounted cache reads. Every call had usage and both unchanged baselines matched.

Only [Codex repairs](https://dattadhebe.github.io/ape/scope/contract.html?agent=codex&workload=code#chart) cleared the gate. Four new passes on the same Japanese repair brought the total from 4/16 to 8/16. Cost per correct repair fell 49.11% at discounted reads and 49.14% at full price. Current APE produced eight working functions too, but three had unwanted Markdown. The candidate lost writing passes, so the deployed guide stays unchanged. [See the method and four rounds](../eval/agent/reply-contract/README.md).

### When usage is missing

[Explore the four missing charges](https://dattadhebe.github.io/ape/scope/clubs.html?agent=claude#missing). Even assuming the filtered calls were free, the missing original calls would need to average about $0.018584 at discounted prices to reach 30% pooled savings. The actual charges remain unknown. In [12 fresh repair sessions](../eval/agent/headroom/README.md), two failures followed edits, so the detector kept the original allowance. [Recalculate from the public evidence](../eval/agent/headroom/results.md) · [CSV](scope/headroom.csv).

### Exact lookups with unchanged project rules

[Compare 168 local sessions](https://dattadhebe.github.io/ape/scope/clubs.html?play=1). On 12 lookups twice, Claude Code went from 14/24 to 16/24. Its estimated cost per success fell 33.99% at discounted read prices. Codex held at 8/24 and cost 0.52% more. The extra Claude Code passes were the same French question in both rounds.

Across all workloads, Codex cost 7.76% more per success. Four repair calls lacked usage in Claude Code, leaving its overall cost unknown. A separate ambiguity check lost context. The filter remains off. [All prices and rounds](../eval/agent/clubs/results.md) · [CSV](scope/clubs.csv) · [Try a private check](tools.md#test-a-single-field-lookup-locally).

### Selecting a named reference

[Compare three setups in 144 sessions](https://dattadhebe.github.io/ape/scope/transit.html?play=1). Extraction cost per success fell 78.47% in Codex and 30.99% in Claude Code with discounted reads. Only three extraction questions ran twice. Across all workloads, Codex lost four passes and Claude Code lost one. On a separate control, one operator name hid a second leg of the journey. Leave automatic selection off. [Cache effects](https://dattadhebe.github.io/ape/scope/transit.html#layout) · [All prices and rounds](../eval/agent/transit/results.md) · [CSV](scope/transit.csv).

### Project guide size and accuracy

[Compare three layouts](https://dattadhebe.github.io/ape/scope/library.html?play=1) across 144 new sessions in Codex and Claude Code. Keeping module overviews at the root cut tokens, but Codex exchanged two correct extractions for two labels and Claude Code dropped from 12/24 to 2/24. Cost per success fell 38.30% in Codex and rose 295.42% in Claude Code under discounted cache prices. [Workload tables](../eval/agent/library/results.md) · [CSV](scope/library.csv).

### Multilingual lookup coverage

[Compare the two independent panels](https://dattadhebe.github.io/ape/row-hook/#languages). Dispatch improved from 1 to 4 matches out of 12 on its panel. Parcel improved from 2 to 7 on its own panel. Neither reached two matches in every language, so [both tests stopped](../eval/agent/field-screen/README.md) before inference. The estimates below come from the earlier inventory tasks.

### Automatic field selection

[**▶ Installed hook**](https://dattadhebe.github.io/ape/row-hook/?trial=native&play=1) · [**▶ Codex adapter**](https://dattadhebe.github.io/ape/row-hook/?trial=adapter&play=1) · [All 180 sessions](../eval/agent/hook-delivery/results.md) · [CSV](row-hook/delivery.csv)

We repeated the same 18 questions twice with both clients. The installed comparison used 144 sessions. Another 36 Codex sessions moved the field before the question, sharing the same baseline. All 372 calls had usage records. Both clients used the same local Qwen3 4B Instruct model as before.

| Installed workload | Codex first passes | Claude Code first passes | Codex cost per success | Claude Code cost per success |
|---|---:|---:|---:|---:|
| Lookups | 2/24 → 8/24 | 4/24 → 8/24 | 75.75% lower | 53.13% lower |
| Repairs | 2/4 → 2/4 | 1/4 → 2/4 | 3.24% lower | 50.00% lower pooled¹ |
| Classification | 4/4 → 4/4 | 0/4 → 0/4 | Unchanged | Undefined |
| Writing | 2/4 → 2/4 | 2/4 → 2/4 | Unchanged | Unchanged |
| All tasks | 10/36 → 16/36 | 7/36 → 12/36 | 39.30% lower | 44.12% lower |

¹ Claude Code had zero correct baseline repairs in round one. In round two both setups cost the same per successful repair. No repair received a field. This comparison is inconclusive.

The table prices cache reads at 10% of fresh input. Full-price reads gave 37.86% and 45.44% reductions across the sample. Only lookups consistently met the target. Total spend at the discounted rate fell 2.88% and 4.20%. Codex passed two fewer lookups with the adapter than with the native hook. Both clients missed every Spanish lookup. [See the limits of this replication](../eval/agent/hook-delivery/README.md).

#### Earlier experiment

[**▶ Compare all attempts**](https://dattadhebe.github.io/ape/row-hook/?play=1) · [Examples](https://dattadhebe.github.io/ape/row-hook/#try) · [Setup and method](../eval/agent/row-hook/README.md) · [Results by round](../eval/agent/row-hook/results.md) · [CSV](row-hook/attempts.csv)

Across 144 sessions, both clients used local Qwen3 4B Instruct with the same tools and project rule. Codex needed a local adapter to place the added data before the question. The baseline had no hook. Each setup saw 12 lookups, two repairs, two classification tasks and two writing prompts per round. Each task got one attempt, so eventual accuracy equals first-attempt accuracy.

| Workload | Codex first passes | Claude Code first passes | Codex cost per success | Claude Code cost per success |
|---|---:|---:|---:|---:|
| Lookups | 2/24 → 6/24 | 6/24 → 10/24 | 66.93% lower | 43.55% lower |
| Repairs | 2/4 → 3/4 | 0/4 → 0/4 | 27.65% lower | Unknown usage |
| Classification | 4/4 → 4/4 | 0/4 → 0/4 | Unchanged | Undefined |
| Writing | 2/4 → 2/4 | 2/4 → 2/4 | 0.26% higher | Unchanged |

These estimates price cache reads at 10% of fresh input. Full-price reads gave lookup reductions of 66.72% and 45.68%. Every lookup charge is known, including fallbacks. Codex spent slightly less on lookups and made the same 28 tool calls. Claude Code made 26 → 22 tool calls. The hook never fired on other workloads, so changes there could reflect ordinary variation or cache history.

Codex fell below the overall 30% threshold in round two. Four Claude Code attempts on the Spanish repair lack a final charge. Both setups restarted cold at the same point in each round. The comparison counts those failures and withholds total Claude Code cost. The hook missed all four Spanish lookup questions and stays off by default.

### Packing project data

[**▶ Explore all three setups**](https://dattadhebe.github.io/ape/catalog/?play=1) · [Frozen method](../eval/agent/catalog/README.md) · [Per-task outcomes](../eval/agent/catalog/results.md)

In 96 matched local sessions, both clients used fewer tokens with packed product data. Codex passed 6/16 with the original project, 5/16 with the ordinary APE guide and 2/16 with the guide plus packing. Claude Code passed 6/16, 6/16 and 3/16 respectively. With cache reads at 10% of fresh input, packing increased estimated cost per success 195.55% for Codex and 73.93% for Claude Code compared with the original. With reads at full price, increases were 171.41% and 99.45%. Packing remains experimental.

### Semantic state across five clients

[**▶ Replay 12 runs**](https://dattadhebe.github.io/ape/state/?play=1) · [**Check compatibility**](https://dattadhebe.github.io/ape/state/#decision) · [**Play cost, tokens and first passes**](https://dattadhebe.github.io/ape/benchmarks/?play=1#state)

The [new comparison](../eval/agent/state/README.md) uses the same eight synthetic histories in Codex, Claude Code, Pi, Qwen Code and OpenCode with local Qwen3 4B Instruct. The [three bars](https://dattadhebe.github.io/ape/state/#compare) separate the original project, the guide alone and the guide with only the latest complete run. Switch languages and rounds to see what the totals hide.

### Do plain-code replies pass more tests?

[Compare 360 calls](https://dattadhebe.github.io/ape/fields/repairs.html) across 20 JavaScript repairs in English, Spanish, French and Japanese. Codex and Claude Code each used local Qwen3 4B Instruct. A pass required the requested plain function and all ten executable checks. With one attempt per task per round, first and final passes are identical.

- **Original and Repeat** are independent runs without APE. They show how much scores can vary with the setup unchanged.
- **Installed and Delivered** are two grades of the same model response, before and after the experimental check. Each grade includes the full estimated cost of the call. Never add the two costs together.

The [wording check](../eval/agent/return-code/README.md) changed no replies. The [structure check](../eval/agent/plain-reply/README.md) removed three Markdown wrappers, but all three functions still failed. Two working functions remained wrapped. Neither check recovered a pass. Against the first original, estimated cost per success rose 6.56% and 7.87% for Codex and Claude Code in the first study and 119.44% and 73.47% in the second. These estimates use a 90% cache discount. Some rounds had no passes, leaving cost per success undefined. Both checks stay off.

The [line reminder](tools.md#track-attempts-and-retries-in-a-local-ollama-session) is a separate feature. It leaves the answer intact. No savings are credited for showing the reminder.

### Does a shared opening improve results?

**[Explore 128 local runs and the cache history](https://dattadhebe.github.io/ape/tail/)** · [See both rounds and every workload](../eval/agent/tail/README.md) · [Try the unchanged code check](https://dattadhebe.github.io/ape/tail/#unchanged)

Both agents used local Qwen3 4B Instruct on 16 new English, Spanish and French tasks twice. The experiment used the same short opening for selected tasks and put a specific reminder after the original request. Every attempt used one call. Prices are illustrative.

| Standard → experiment | Correct first try | Total tokens | Est. spend | Est. cost per success | Reduction per success |
|---|---:|---:|---:|---:|---:|
| Codex | 6 → 8 / 32 | 178,711 → 108,132 | $0.042010 → $0.035025 | $0.007002 → $0.004378 | 37.5% |
| Claude Code | 7 → 12 / 32 | 57,806 → 39,608 | $0.063864 → $0.044190 | $0.009123 → $0.003683 | 59.6% |

**The shared opening stays experimental.** Token counts fell 39.5% in Codex and 31.5% in Claude Code. Codex also lost both correct repairs, Claude Code lost one writing pass, and the selector activated on 14 of 36 requests it should have left alone. The overall averages hide these failures.

### Do shorter instructions pay off?

**[Explore 128 local runs by task, language and cache price](https://dattadhebe.github.io/ape/validated/)** · [Inspect both rounds](../eval/agent/validated/README.md) · [Track your own savings](https://github.com/DattaDhebe/ape#live-savings)

After project setup, we tested an experimental rule that picks shorter instructions from an ordinary request. Both agents used local Qwen3 4B Instruct on the same 16 English, French and Spanish tasks twice. No retries fired, so first and final scores match.

| Standard → experiment | Correct first try | Total tokens | Est. spend | Est. cost per success | Cost per success fell by |
|---|---:|---:|---:|---:|---:|
| Codex | 6 → 9 / 32 | 178,220 → 157,197 | $0.041909 → $0.045604 | $0.006985 → $0.005067 | 27.5% |
| Claude Code | 10 → 13 / 32 | 56,838 → 51,684 | $0.061649 → $0.056627 | $0.006165 → $0.004356 | 29.3% |

Codex used **11.8% fewer tokens** but spent an estimated **8.8% more** as it reused less cached input. Claude Code used **9.1% fewer tokens** and spent an estimated **8.1% less**. These are estimates at example prices.

**The experiment stays off.** Removing one French extraction from both rounds reduces the estimated savings per success to 7.8% for Codex and 14.2% for Claude Code. One Codex repair regressed with unchanged instructions. The rule missed every repair and classification and activated on 3 of 24 unsuitable requests. A [revised rule](../eval/agent/intent-check/README.md) also failed before model testing.

### Can a local JSON check avoid a retry?

[Try the checker](https://dattadhebe.github.io/ape/accept/) · [See the comparison](https://dattadhebe.github.io/ape/accept/#object-retry) · [Inspect both rounds and mistakes](../eval/agent/object-retry/README.md)

We replayed **107 recorded extraction calls** on local Qwen2.5 Coder 7B. A program expecting exactly one JSON object could have skipped 43 retries by accepting an object wrapped in a single Markdown fence. Each client tried the same 16 English requests twice.

| Before → after | First try | After retries | Total tokens | Est. spend | Est. cost per success |
|---|---:|---:|---:|---:|---:|
| Codex | 17 → 29 / 32 | 25 → 29 / 32 | 241,407 → 171,587 | $0.203065 → $0.174977 | $0.008123 → $0.006034 |
| Claude Code | 2 → 31 / 32 | 6 → 31 / 32 | 104,833 → 53,896 | $0.066985 → $0.057292 | $0.011164 → $0.001848 |

**Estimated cost per success fell 25.7% in Codex and 83.4% in Claude Code.** Total estimated spend fell 13.8% and 14.5%. Two newly accepted replies contained incorrect values. One skipped Codex retry would have fixed the mistake. This [optional application check](../docs/tools.md#check-a-json-reply-before-retrying) leaves ordinary agent behavior unchanged.

[Code repairs in three languages](https://github.com/DattaDhebe/ape#code-repairs-in-three-languages) · [Fixed answer formats in six languages](https://github.com/DattaDhebe/ape#fixed-answer-formats-in-six-languages)

## What reduced cost per correct task?

**[Do shorter prompts work in every language?](https://dattadhebe.github.io/ape/languages/practice.html)** The [ten-language comparison](../eval/global/README.md) covers 640 local model calls. In the six added languages, Qwen2.5 Coder went from 54 to 68 passes out of 96 and estimated cost per success fell 43.2%. Qwen3 went from 60 to 48 and cost per success rose 35.0%. Both used fewer tokens.

**[Does translating the installed guide help?](https://dattadhebe.github.io/ape/languages/)** In [168 matched agent sessions](../eval/agent/languages/README.md), the translated guide gained no passes and lost two against the existing project rules alone. Spanish completed both rounds. The [interruption log](../eval/agent/languages/interruption.md) accounts for 34 additional attempts in Hindi and Japanese. The installer still uses English.

**[Can verified test counts replace the last model call?](https://dattadhebe.github.io/ape/reporter/finish.html#comparison)** · [144 local sessions](../eval/agent/finish/README.md) · [Download CSV](https://dattadhebe.github.io/ape/reporter/finish.csv)

| Agent alone → automatic test results and eligible local replies | First passes | Tokens | Estimated spend | Cost per success |
|---|---:|---:|---:|---:|
| Codex | 0/24 → 7/24 | 388,225 → 406,329 | $0.09217 → $0.09628 | Undefined → $0.01375 |
| Claude Code | 7/24 → 12/24 | 282,844 → 250,191 | $0.14868 → $0.13453 | $0.02124 → $0.01121 |

Both clients used local Qwen3 4B Instruct. In Claude Code, supplying missing test evidence accounted for the five extra passes. Returning approved counts directly saved eight calls. Estimated cost per success fell 47.2% with both changes. Codex lost a previously working repair and its baseline had no fully verified successes. These results apply to this task mix and host. The [experimental callback](../examples/finish.md) stays off in normal setup.

**[Before and after APE in 96 local sessions](https://dattadhebe.github.io/ape/reporter/edges.html#comparison)** · [Download the CSV](https://dattadhebe.github.io/ape/reporter/edges.csv)

| Agent | First-pass accuracy | Tokens | Estimated spend | Cost per success |
|---|---:|---:|---:|---:|
| Codex | 4/24 → 8/24 | 533,932 → 546,090 | $0.12761 → $0.12912 | $0.03190 → $0.01614 |
| Claude Code | 4/24 → 9/24 | 204,626 → 205,974 | $0.11531 → $0.11664 | $0.02883 → $0.01296 |

Both clients ran the same local Qwen3 4B model with and without experimental repair suggestions and automatic test results. All nine extra passes needed test evidence the agent omitted. Working repairs fell from 6 to 5 of 12 in Codex and stayed at 5 in Claude Code. Both used more tokens and spent more at the example prices. [See both rounds, failures and scoring](../eval/agent/edges/README.md). These features stay off in normal setup.

[Explore the 30% and 50% goals](https://dattadhebe.github.io/ape/fields/?study=integrated#budget). On the original task mix below, even a hypothetical 25% cut in repair spending would still require four more first-try repairs per client to reach 30% overall. That assumes no lost passes.

**What happened with all three features together?** In [160 attempts](../eval/agent/integrated/README.md), the project rule, local JSON lookup and automatic repair checks reduced Codex tokens by 6.9% and estimated cost per success by 11.8%. First passes stayed at 11/40, but writing fell from 6/8 to 3/8. Claude Code rose from 9/40 to 11/40 with one missing charge. [Compare both rounds](https://dattadhebe.github.io/ape/fields/?study=integrated#study). The extra features stay opt-in.

**Does it cost less?** We haven’t established the [30% cost target](../GOAL.md). In our [216-session comparison](https://dattadhebe.github.io/ape/grounded/), the current rule raised estimated cost per success on the local task mix for both clients. [Try the same small task with and without APE](https://github.com/DattaDhebe/ape#try-it-on-a-tiny-project) or [compare your own runs](https://dattadhebe.github.io/ape/compare/).

[Compare the measured results by agent](../eval/agent/README.md). Test with the same projects, model and cache conditions. Count failed attempts and retries. A shorter prompt can cost more when an agent has to repeat the work.

### Repair checks, retries and document selection

**Can an agent verify a fix in fewer turns?** In [144 local sessions](../eval/agent/two-checks/README.md), shorter instructions and up to two automatic checks took Codex from 0 to 3 verified repairs out of 12. One charge was missing. Claude Code fell from 2 to 1 verified repairs. Across all tasks it used 26.3% fewer tokens and cost an estimated 4.7% more per success. [Compare both repeats](https://dattadhebe.github.io/ape/reporter/two-checks.html) or [try the checks in memory](../examples/repair-host.md#check-the-first-read-and-the-first-save). Normal setup leaves both changes off.

**What if you shorten the first call?** [Try your own token prices](https://dattadhebe.github.io/ape/concise/) on [128 local sessions](../eval/agent/concise/README.md). A shorter role cut total tokens by 69.6% in Codex and 58.5% in Claude Code. Neither setup passed a code repair or extraction. Claude Code lost a classification pass. This experiment stays off.

**Can one retry fix a missed word count?** [Check a draft offline](https://dattadhebe.github.io/ape/length/) and copy a revision request for any text-only agent. In [144 local sessions](../eval/agent/length/README.md), Claude Code’s writing passes rose from 4 to 8 of 24. Its estimated cost per successful writing task fell 43.1% with discounted cache reads. Across all tasks, savings were 14.8% for Claude Code and 0.7% for Codex. Neither improved first attempts. The check misread a request that needed prior context, so automatic retries stay off.

**Could a retry warning help?** [Explore 504 baseline sessions](https://dattadhebe.github.io/ape/reporter/stalls.html). Four of 497 complete records showed a possible loop with a model call left. In a [separate test](../eval/agent/stalls/README.md), a warning came just before a fourth attempt succeeded. Normal setup leaves retries alone.

**Does one early test help?** In [144 local sessions](../eval/agent/initial/README.md), Claude Code verified the same repair twice with an automatic check on the first read, up from 0 of 12 attempts. Codex saved three working fixes with it but missed the final check on all three. Neither client established savings. [Compare individual attempts and test fees](https://dattadhebe.github.io/ape/reporter/initial.html). Automatic checks stay off in normal setup.

**Can the agent find the right document?** [Try the local selector](https://dattadhebe.github.io/ape/contextual/) with two fictional files. On [18 requests per client](../eval/agent/contextual/README.md) that required project information, supplying a reference automatically raised Codex passes from 0 to 4 and Claude Code from 0 to 1. In a separate check, the selector added a file intended for a future task. It stays off.

[Explore 108 new requests](https://dattadhebe.github.io/ape/contextual/handbook.html) with a stricter selector. It avoided unwanted files in all 72 controls but missed 33 of 36 needed documents. It [failed the selection check](../eval/agent/handbook/README.md) before any model ran.

In a [fresh comparison of two selectors](../eval/agent/mentions/README.md), a more flexible rule found 8 of 36 needed documents. It also treated a sentence in a dictation as an instruction to open a file. [See what reached both clients](https://dattadhebe.github.io/ape/contextual/mentions.html#83). Automatic attachments stay off.

**Does a shorter rule help?** With local Qwen3 4B, an [experimental rule](https://dattadhebe.github.io/ape/grounded/) raised verified Codex repairs from 3 to 5 of 12 against the original project. Claude Code stayed at 3. Estimated cost per correct repair fell 21.8% and 11.1% respectively with discounted cache reads. Each client lost one previously passing repair. Across all three setups, the agents passed all 36 self-contained requests and none of the 108 requests requiring a project document. [See the failures and both repeats](../eval/agent/grounded/README.md). The experimental rule stays off.

### Earlier trials with test feedback and reminders

**Fewer calls can still cost more.** In [216 sessions on new projects](../eval/agent/example/README.md), Claude Code passed the same six repairs with a generic reminder and a failing example. The example cut calls from 68 to 60. Estimated cost per pass rose 2.8% with discounted cache reads and fell 7.1% at full input prices. Both setups passed fewer tasks than the original project. Two incomplete Codex calls leave its overall savings unknown. [Change the prices and check the results](https://dattadhebe.github.io/ape/reporter/recovery.html?study=example).

**More verified repairs, more tokens.** In [216 local sessions](https://dattadhebe.github.io/ape/reporter/recovery.html), the APE guide with automatic checks and a recovery reminder raised Codex repair passes from 4 to 8 of 12. Estimated cost per correct repair fell 48.0% even as total repair spending rose 4.0%. Claude Code stayed at 4 of 12 and cost 21.0% more per pass. Codex lost two classification passes. [See the repeat results and failures](../eval/agent/recovery/README.md). Ordinary setup leaves this experiment off.

**Shorter prompts can still cost more.** In a [192-attempt experiment](https://dattadhebe.github.io/ape/reporter/?study=contract#tasks), Codex used 21.6% fewer opening input tokens on extraction. It reused fewer cached tokens and cost 2.5% more per correct answer at discounted rates. Neither client completed a repair that passed all checks. The [task selector](../eval/agent/contract/README.md) stays off. Claude Code’s pooled results are inconclusive after an interruption.

**Before paying for a trial**, [check how much of the work a rule could affect](https://dattadhebe.github.io/ape/compare/#coverage). For example, if every task already passes and the rule covers 20% of spending, even making those tasks free saves at most 20% with other costs unchanged. Use past totals from a single agent and workload. The calculator stays in your browser.

In [144 local sessions](https://dattadhebe.github.io/ape/reporter/?study=status#tasks), a shorter role, save reminders and compact test reports cut estimated cost per correct Codex extraction by 76.0% and writing by 62.3% at discounted cache rates. Codex lost a previously passing repair. Claude Code lost extraction and classification passes, and one call lacked a price. [This experiment](../eval/agent/status/README.md) stays off. A separate [approved file experiment](https://dattadhebe.github.io/ape/agents/#sources) also lost correct repairs.

## Automatic checks and first attempts

**Do automatic checks save money?** In [144 local sessions](../eval/agent/paired/README.md), Claude Code completed 8 → 10 of 12 repairs when the project ran tests with saves and shortened reports. Estimated cost per correct repair fell 39.4% with discounted cache reads and free test runs. A $0.001 fee per test request reduced the saving to 29.1%. Codex writing fell from 2 to 0 passes out of 8. Automatic checks stay experimental.

**Can you save a model call by giving the agent test totals up front?** In [144 fresh sessions](../eval/agent/early/README.md), only Codex classification met the target. Passes rose from 3 to 4 of 8 and estimated cost per correct label fell 62.6% with discounted cache reads. Both clients lost two correct extractions. Early checks stay off.

**Do shorter instructions always cost less?** In [160 sessions with a task-specific role](https://dattadhebe.github.io/ape/agents/#compact), Codex received 36.2% fewer tokens on the opening calls. Lower cache reuse made those inputs 14.3% more expensive at the study rates. Correct repairs fell from 5 to 4 of 16 in Codex and from 10 to 8 in Claude Code. [See which tasks improved and why the role stays off](../eval/agent/compact/README.md).

**Should the agent run tests after every save?** In [160 local sessions](https://dattadhebe.github.io/ape/agents/#onsave), automatic checks raised estimated cost per correct repair by 23.8% for Codex and 119.5% for Claude Code. Codex completed 6 → 7 of 16 repairs and Claude Code completed 5 → 4. [No session recovered after two consecutive failing saves](../eval/agent/onsave/README.md#what-happened-after-consecutive-failures). Checks stay on demand.

**Does a reminder prevent full-file rewrites?** In [160 local project sessions](https://dattadhebe.github.io/ape/agents/#snippet), both clients could replace a unique snippet. All 65 write attempts still used full-file replacement. Codex completed 2 of 16 repairs with standard tools and 1 of 16 with a tip. Claude Code completed none under the full criteria. [Nine standard fixes passed the grader but skipped a requested check](../eval/agent/snippet/README.md). The reminder stays disabled.

**Did task-specific instructions meet the 30% goal?** Only for Claude Code repairs in the [384-session local comparison](https://dattadhebe.github.io/ape/agents/#steady). First passes rose from 7 to 12 of 24 and estimated cost per correct repair fell 47.9%. Writing fell from 8 to 4 passes. Codex saved an estimated 31.8% per correct task across the mix, but lost a repair in one round. [See all four repeats, including the wrong guide selection](../eval/agent/steady/README.md). Setup keeps the default role.

**Does showing a failing test help?** In [144 local sessions](https://dattadhebe.github.io/ape/agents/#precheck), Claude Code went from 2 to 4 correct repairs out of 12. The estimated cost per correct repair fell 66.3% with discounted cache reads. [Excluding one project erased that saving](../eval/agent/precheck/README.md#how-much-did-one-repair-matter). Codex went from 7 to 5 correct repairs and cost 75.9% more per pass. The hook stays off.

**Does a file list save work?** In [384 local sessions](https://dattadhebe.github.io/ape/agents/#map), both clients listed files more often after receiving a path list. Adding a shorter role cut the estimated cost per correct Codex task by 62.8% at discounted rates, but successful repairs fell from 5/16 to 1/16. Claude Code also lost repairs. [Two interruptions limit the comparison](../eval/agent/map/README.md#interruptions). Both experiments stay off.

**Do automatic reminders save money?** In [256 local sessions](https://dattadhebe.github.io/ape/agents/#native), estimated cost per correct task rose 24.5% in Codex and fell 13.1% in Claude Code with discounted cache reads. On the 40 requests per setup where the hook selected a reminder, each client lost one correct result. [Review the failures and costs](../eval/agent/native/README.md). The hook stays disabled.

**Can an agent recognize when to read a file?** A separate [native hook check](../eval/agent/cue/README.md) confirmed that both clients received the same reminder on 19 of 32 intended requests and one of 40 controls. The selector missed too many writing tasks and triggered on a two-format request. It stays disabled. These checks measured activation only.

**Does providing the file help?** In [288 local attempts across three setups](https://dattadhebe.github.io/ape/agents/#linked), the selector attached a document for just one task. Both clients failed it in all three setups. The shorter role alone improved Codex from 12 to 25 correct tasks out of 48, while Claude Code dropped from 20 to 18. [Two missing charges and workload regressions](../eval/agent/linked/README.md) rule out a general savings claim. Both experiments stay off.

**When does a shorter role help?** In [288 project sessions with automatic guide selection](https://dattadhebe.github.io/ape/agents/#guided), estimated cost per correct task fell 29.1% in Codex and 26.8% in Claude Code with discounted cache reads. Both clients lost a correct repair in one round. Two unrelated requests triggered a guide in a separate audit. [See the failures and matched results](../eval/agent/guided/README.md). Setup keeps the default role.

In [288 new project sessions](https://dattadhebe.github.io/ape/agents/#checked), a shorter role with automatic checks raised correct repairs from 6 to 9 out of 12 in both clients. One repeat cost more per correct repair in each client. Every classification attempt failed. Neither client met the 30% target across workloads. The [experimental callback](../eval/agent/checked/README.md#try-the-callback-in-a-trusted-host) stays out of setup.

A [test of shorter native instructions](https://dattadhebe.github.io/ape/agents/#desk) reduced the average first input in Codex and Claude Code. The clients made more calls, accuracy varied and several charges were unknown. Setup leaves the native role alone.

## Reduce token costs

**Does project setup save money?** With local Qwen3 4B, Codex passed 4 of 12 repairs with APE, up from 3. Estimated cost per correct repair fell 4.3% with discounted cache reads and rose 7.0% with full input prices. Claude Code stayed at 5 of 12 and cost 15.5% more per correct repair with discounted reads. Both setups skipped project data on every non-code request, leaving no correct answers in those workloads. [Inspect the calls, edits and checks](https://dattadhebe.github.io/ape/agents/#workspace).

### Memory, caching and model choice

**What happens inside a real agent?** [Compare local Codex and Claude Code results](https://dattadhebe.github.io/ape/agents/). The experiments track first-pass accuracy and estimated cost per correct answer, including failures. The [30% goal](../GOAL.md) remains open across workloads. [See the method and failures](../eval/agent/README.md).

**Does one code repair reminder help?** [Compare the three roles](https://dattadhebe.github.io/ape/agents/#lean) across [576 local attempts](../eval/agent/lean/README.md). With discounted cache reads, estimated cost per correct extraction fell 81.6% in Codex and 48.3% in Claude Code. Both held at 18/24 extractions. Writing accuracy fell in both, so this role stays off.

**Can the agent learn from past mistakes?** [Try the feedback rule with your own scores](https://dattadhebe.github.io/ape/agents/#revision). In [576 local attempts](../eval/agent/revision/README.md), the revised setup improved extraction and classification over the standard role in both clients. Most of the gain came from shortening the instructions. Adding reminders cost Claude Code five passes compared with the short role alone. Both clients keep their standard role.

**Can the agent choose when to shorten its instructions?** [Try the café ticket or paste your own request](https://dattadhebe.github.io/ape/agents/#dispatch). The experimental rule picked four of 32 tasks. Claude Code passed 41/96 attempts with each setup. One ticket accounted for all three extra extraction passes. Writing and code scores fell. [Two Codex calls ended without usage data](../eval/agent/dispatch/README.md), so its total cost is unknown.

**Would a smaller model cost less per correct answer?** [Compare model prices and shorter instructions](https://dattadhebe.github.io/ape/agents/#route) using [432 local attempts](../eval/agent/route/README.md). In a [192-attempt Claude Code follow-up](https://dattadhebe.github.io/ape/agents/#confirm), a shorter role helped code repair but reduced writing accuracy. The launcher keeps the standard instructions.

**Would your agent remember the right command?** [Try the project memory and retry preview](https://dattadhebe.github.io/ape/agents/#work). Change a simulated lockfile or repeat a failed command. The [study](../eval/agent/work/README.md) found missed questions and missed stalls, so both experiments stay off.

**How do other tools compare?** [Check the cost and accuracy evidence](../eval/agent/comparisons.md) for TokenEconomizer, Parsec, RTK and other approaches. Compare the cost of a correct result and check how often each tool solved the task.

**Which checks would your request trigger?** [Try the local selector](https://dattadhebe.github.io/ape/agents/#checks) and enter your token prices. The [new experiment](../eval/agent/checks/README.md) cut estimated Codex spending by 65.7% on 72 attempts per setup. Extraction and classification improved, but repairs and writing lost accuracy. Claude Code had one unmetered failure. The experiment stays off in both clients.

**How much does a shorter role save at your prices?** [Enter your token rates](https://dattadhebe.github.io/ape/agents/#common) to reprice 288 attempts. With discounted cache reads, Codex used 64.6% fewer trial tokens and spent an estimated 18.7% less. Claude Code spent an estimated 47.8% less but passed fewer tasks overall. Both clients lost correct classifications in round two. [The shared role stays off](../eval/agent/common/README.md).

**Can shorter instructions help fix code?** In [384 local attempts](../eval/agent/brief/README.md), Codex passed **5 → 12 of 24** JavaScript repairs. Estimated cost per correct repair fell 62.5% with discounted cache reads. Half the repairs still failed. Claude Code lost a correct repair in one repeat. A [Codex follow-up](../eval/agent/solo/README.md) stopped during warmup and found two mistakes in the rule for choosing shorter instructions. [Try both experimental rules](https://dattadhebe.github.io/ape/agents/#brief). Both stay off in the regular launcher.

**Can a pasted table skip a model call?** [Try a single-value lookup](https://dattadhebe.github.io/ape/agents/#records) in your browser. The rule answered four of 18 tasks locally without a model. In Claude Code, estimated cost per success fell 25.6%, but accuracy dropped in one repeat. Codex had an unmetered failure. [Automatic lookup stays off](../eval/agent/records/README.md).

**Can one call handle several requests?** In [288 task evaluations](../eval/agent/batch/README.md), grouping short requests cut total trial tokens by **36.8% for Codex** and **32.1% for Claude Code**. Both clients got fewer code repairs right on the first try. A separate language test found seven requests the detector incorrectly marked as safe to group. Grouping stays disabled. [Compare calls, retries and accuracy](https://dattadhebe.github.io/ape/agents/#batch).

**Does your task need raw JSON?** On 16 new requests repeated three times, [automatic delivery](../eval/agent/automatic/README.md) increased first-pass results from **20 to 37 of 48** for Codex and **4 to 34 of 48** for Claude Code. Estimated cost per correct delivery fell 45.9% and 88.2% respectively. The same model replies went to both consumers. The improvement came entirely from formatting, with identical total spend and token use.

**Can a better prompt save enough?** [Try the accuracy calculator](https://dattadhebe.github.io/ape/agents/#decision) or run `node eval/agent/preflight.mjs` offline. In our classification test the new rule added an example only to requests that already passed. It missed all 25 errors across the two baselines. The rule stays disabled. [Check your own baseline before paying for another run](../eval/agent/README.md#screen-a-candidate-offline).

**How much is a cache hit worth?** [Try different cache prices](https://dattadhebe.github.io/ape/agents/#recheck) on 192 new extraction attempts. Codex improved from 31/48 to 34/48. Estimated cost per correct answer fell 68.4% with a 90% read discount and just 9.1% at full price. Claude Code fell from 27/48 to 25/48. The [follow-up](../eval/agent/recheck/README.md) missed the target set for the [first study](../eval/agent/prefix/README.md). Both clients keep their original cache settings.

**Does your program always expect one JSON object?** In an earlier study, an [opt-in local pipeline](../eval/agent/delivery/README.md#try-a-project-with-a-fixed-output-contract) removed a single Markdown fence around a valid object. Codex delivered **29/30 correct answers, up from 12/30**. Estimated cost per correct delivery fell **58.6%** at identical total token use and spend. Claude Code improved from 1/30 to 30/30, but two repeats had zero baseline passes, so its cost comparison is inconclusive. The earlier detector missed all ten tasks and stays off. [Try the fixed filter](https://dattadhebe.github.io/ape/agents/#try-json).

**Already have a long project guide?** The [local client](../eval/agent/context/README.md) tests whether it can skip unrelated reference sections for ordinary requests. In our [project guide test](https://dattadhebe.github.io/ape/agents/#context), input tokens fell 21.9% with Codex and 14.1% with Claude Code. Too few answers were correct to establish cost savings per success. The earlier Codex runs also used a local model template that [omitted developer instructions](../eval/agent/delivery/README.md#how-we-checked-the-instructions). The client now preserves those instructions on the tested setup and keeps the full guide unless your own project passes its checks.
