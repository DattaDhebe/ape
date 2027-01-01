# Reduce the cost of correctly completed agent tasks

Make prompt engineering automatic for anyone using a coding agent. Set up a project once, then describe the change in ordinary language. The agent should find the relevant code, preserve constraints, implement the change and check the result without asking the user to write a prompt template or invoke a skill.

Support every coding agent through its native project rules or the same short, portable instruction. Where a client cannot persist instructions, offer a one-session copy. Keep setup local, reviewable and reversible. No extra model call should be needed to interpret the request.

Make this work across human languages, writing systems and programming languages. Preserve the requested language, locale, names, identifiers, units and exceptions. In [multilingual comparisons](eval/global/README.md), report each language, model, agent and workload separately so an overall gain cannot hide local regressions.

**Target a 30% reduction in cost per successful task, with 50% as the stretch goal.** Match or improve first-attempt accuracy for each supported agent and workload. These are targets. The [existing measurements](eval/README.md) cover narrower tasks and do not establish an end-to-end saving.

## Current status

**The overall goal remains open as of 1 January 2027.** [Project setup](README.md#get-started-with-any-coding-agent) installs a short rule that the agent loads in a fresh session. Users can ask for the change in ordinary language. Setup needs no model call. The rule uses input tokens whenever the client includes it.

Applications can opt into the [local label and ID checker](docs/tools.md#check-a-label-or-id-before-retrying) when they know the required format. In a [six-language replay](eval/agent/labels/README.md), stripping Markdown recovered no correct answers and 31 wrong values passed the format check. Keep factual verification separate. Neither the checker nor the following experiments runs automatically after ordinary setup.

### Does a conditional summary protect exact answers?

In [512 matched replies](eval/agent/reply-contract/README.md), only Codex repairs met the 30% target. With discounted cache reads, estimated cost per correct repair fell 49.11% versus the original project. The four additional passes came from one Japanese task repeated four times. The candidate preserved all eight working functions from current APE and delivered three more in the required plain format.

Across workloads the candidate reduced estimated cost per success by 26.31% in Codex and increased it by 29.44% in Claude Code. It used more tokens in both. Against current APE, Codex lost two writing passes and Claude Code lost six passes. Keep the current guide. [Compare all four setups](https://dattadhebe.github.io/ape/scope/contract.html?play=1).

### Does filtering exact lookups work without adding a coding rule?

In [168 matched sessions](eval/agent/clubs/README.md), **only Claude Code extraction** met the target. First passes rose from 14/24 to 16/24. Estimated cost per correct lookup fell 33.99% with discounted cache reads and 33.92% with full-price reads. One French answer changed twice. Codex held at 8/24 and cost 0.52% more with discounted reads.

All workloads together cost Codex 7.76% more per success with 11/42 passes either way. Claude Code improved from 19/42 to 21/42. Four failed repair calls lacked usage, so the total cost comparison is inconclusive. A separate French control lost necessary context. Keep the filter off in both clients. [Inspect the attempts and cache effects](https://dattadhebe.github.io/ape/scope/clubs.html).

### What happens when APE can identify a named reference?

In [144 transport sessions](eval/agent/transit/README.md), only extraction passed the threshold for both clients. Three questions each ran twice. Estimated cost per correct extraction fell 78.47% for Codex and 30.99% for Claude Code at discounted prices. Across all workloads Codex went from 6/24 to 8/24 and lost four previously correct attempts. Claude Code went from 6/24 to 7/24 and lost one. The [museum screen](eval/agent/museum/README.md) stopped before inference and the transport selector removed needed information in one ambiguous request. Both stay off. [Inspect the paired results and cache reuse](https://dattadhebe.github.io/ape/scope/transit.html).

### Does keeping a module overview preserve answers?

In [144 new client sessions](eval/agent/library/README.md) the overview layout reduced tokens by 34.57% for Codex and 46.59% for Claude Code. Codex held at 4/24 by exchanging two lost extractions for two new classifications. Claude Code fell from 12/24 to 2/24. At discounted cache prices, cost per success fell 38.30% for Codex and rose 295.42% for Claude Code. All 282 calls were metered. Keep both folder layouts optional. [Inspect the comparison](https://dattadhebe.github.io/ape/scope/library.html).

### Does field selection work on fresh multilingual requests?

[Two independent panels](eval/agent/field-screen/README.md) failed the requirement of at least two matches per language. Dispatch matched 1/4 English, 2/4 Spanish and 1/4 French questions. Parcel matched 3/4, 1/4 and 3/4 on different questions. Neither ran inference. Both remain outside normal setup. [Compare selectors](https://dattadhebe.github.io/ape/row-hook/#languages) or [test private examples locally](docs/tools.md#test-your-own-wording-offline).

### Can an agent use one verified public field?

In a [180-session replication](eval/agent/hook-delivery/README.md) the installed hook preserved native context in both clients. All 372 calls were metered. Codex first passes rose from 10/36 to 16/36 and Claude Code from 7/36 to 12/36. On this mix, cost per success fell 39.30% and 44.12%, respectively, at discounted cache prices. Total spend fell 2.88% and 4.20%. [Compare the installed hook](https://dattadhebe.github.io/ape/row-hook/?trial=native).

Only lookups met the 30% requirement in each round at both prices. Both clients missed every Spanish lookup and passed 8/24 lookups overall with the hook. Keep general setup unchanged. The two new panels above could not replicate these cost results because both stopped before model calls.

#### Original comparison

On [12 new inventory lookups repeated twice](eval/agent/row-hook/README.md), cost per success fell **66.93% for Codex** and **43.55% for Claude Code** at discounted cache prices. First passes rose from 2 to 6 and 6 to 10 out of 24 respectively. The lookup workload met the numerical target at both prices in both rounds. Only three questions triggered the hook and neither client answered a Spanish lookup correctly. Keep the hook experimental.

Across [all four workloads](eval/agent/row-hook/results.md), Codex passed 10/36 → 15/36. Its 32.40% pooled reduction fell to 29.03% in round two. Claude Code passed 8/36 → 12/36 but four unmetered calls prevent a total cost comparison. [Inspect each attempt](https://dattadhebe.github.io/ape/row-hook/).

### Does preserving every value preserve accuracy?

In [96 matched native sessions](eval/agent/catalog/README.md), storing field names once reduced tokens 11.02% for Codex and 4.17% for Claude Code. Estimated cost per success rose 195.55% and 73.93% at discounted cache prices. Each client lost both correct extractions. Codex verified two of four original repairs and none with packing. Claude Code went from two to one. **Keep packing off.** [Inspect the calls behind each outcome](https://dattadhebe.github.io/ape/catalog/).

### Can one test run replace the entire history?

Across [240 attempts in five clients](eval/agent/state/README.md), no full-history reply passed the exact path check. With the newest complete run, Pi passed 16/16, Qwen Code 13/16, Claude Code 6/16, OpenCode 5/16 and Codex 2/16. Zero baseline passes prevent a savings estimate. Six attempts lacked usage and another 29 reached the output cap. The automatic policy stays off. [Explore the model and workload checks](https://dattadhebe.github.io/ape/state/#decision) · [See all three setups](https://dattadhebe.github.io/ape/state/#compare).

### Did a plain-code check help users get working functions?

In [144 calls](eval/agent/return-code/README.md) a wording check left every installed reply unchanged. In [216 more calls](eval/agent/plain-reply/README.md) a structural check removed three Markdown wrappers. All three functions still failed their tests. Repeating the original setup also changed which tasks passed. Neither check earned automatic activation. [Compare both original runs, failures and costs](https://dattadhebe.github.io/ape/fields/repairs.html).

For users of `ape ask --track`, APE can point out the source lines in a reply without changing it or making another call. In a separate replay of 64 earlier repairs, the reminder identified all 26 working wrapped functions. It does not check correctness. The replay cannot establish how many paid retries users would avoid.

### Does the lookup still help when the agent has the data?

A [448-attempt follow-up](eval/agent/refresh/README.md) supplied the current data to the original agent and every fallback. APE answered 48/48 eligible requests correctly. With unchanged files, Codex rose from 17/56 to 32/56 and Claude Code from 33/56 to 46/56. Estimated savings per correct task were 59.77% and 37.05% at discounted prices. Editing the file cut eligibility from two in seven to one in seven and lowered savings to 35.99% and 8.52%. Fallbacks received fewer cache credits. **Neither mix passed the overall goal for either client.** Writing or code accuracy fell in at least one round. Codex delivered no passing code in this single-turn format. [Explore the two file conditions and both prices](https://dattadhebe.github.io/ape/fields/#mixed-tasks).

### Which record lookups can skip the model?

A [multilingual grammar](eval/agent/local-files/README.md) missed all eight applicable lookups. A [separate trial](eval/agent/known-query/README.md) used one approved example per synthetic project. Half the requests repeated that wording with a new ID. All 32 local answers passed. With local Qwen3 4B Instruct, Claude Code rose from 2 to 18 passes in 32 attempts and saved 94.58% per correct answer at discounted read prices, clearing 50% in both rounds under both prices. Codex rose from zero to 16 passes with 44.30% fewer tokens. Its relative cost per success is undefined. Changed requests cost more and gained no passes. [Explore the four languages](https://dattadhebe.github.io/ape/fields/#repeat-lookup). This is an opt-in terminal mode with an explicit file and projection approval.

### Did earlier guidance improve verified repairs?

[All 32 new attempts](eval/agent/first-save/README.md) had complete usage, and all 16 pairs matched at opening. On four new repairs repeated twice, all 25 first saves passed independent grading. Seven sessions made no change and three failed to verify a working fix. No session saved a second revision. Codex fell from 6/8 deliveries to 4/8 with an editor guide. Claude Code held at 6/8, gaining both French attempts and losing both Spanish attempts. Its 14.60% token reduction yielded only 1.47% estimated savings with discounted cache reads. The experimental guide stays off. [Replay each pair](https://dattadhebe.github.io/ape/reporter/nearby.html#first-save).

### Can APE wait for evidence that a hint applies?

[Three ways of detecting repairs from wording](eval/agent/on-demand/README.md#why-wait-for-an-edit) all missed the minimum coverage and added unwanted hints. They stay out of setup. A separate opt-in hook waits for an actual edit with one matching test. [In 22 scripted sessions](https://dattadhebe.github.io/ape/reporter/nearby.html), both clients received the hint after every eligible edit and stayed silent on the controls. A [separate 64-attempt model trial](eval/agent/nearby/README.md) found no additional verified deliveries. Codex delivered 0/16 and Claude Code 3/16 under each setup. Incomplete usage and zero-success runs prevent a savings estimate. Keep the hook off by default.

### Can the agent reuse a request with fresh data?

In [312 attempts](eval/agent/recurring/README.md), an experimental read-only role for six preapproved instructions met the 30% target for Codex extraction and Claude Code classification. First passes increased from 14 to 17 and from 10 to 13 of 20 respectively. Estimated cost per success fell 50.90% and 46.43% with discounted reads. Neither comparison reached the 50% stretch goal in every round.

[Ordinary installation](eval/agent/recurring/results.md#separate-the-two-changes) alone missed the target in every workload. The other two record comparisons were inconclusive. Repairs and writing cost more in both clients. The experimental switch stays off. [Inspect individual decisions and outcomes](https://dattadhebe.github.io/ape/reporter/recurring.html).

### Did examples improve the first edit?

In [96 attempts](eval/agent/public-pair/README.md), an experimental provider adapter added two approved examples on an early source read. Verification fell from 13 to 10 of 24 for Codex and from 18 to 15 for Claude Code. Codex lost three earlier passes in sessions with examples and three in sessions without them. Claude Code lost two with examples and one without. No setup qualified. The trial measures completed repairs, so it cannot establish the quality of an intermediate edit.

At discounted cache rates, Codex cost 42.43% more per verified repair. [Claude Code round one was interrupted](eval/agent/public-pair/continuation.md). Its fully metered second round cost 21.73% more per verified repair. [Compare what the model received](https://dattadhebe.github.io/ape/reporter/public-pair.html).

### Do automatic tests reduce repeated calls?

In a [48-session comparison](eval/agent/observed-failure/README.md), testing saves after the agent saw a failure reduced estimated cost per verified repair by 7.87% for Codex and 2.53% for Claude Code at discounted read prices. Neither reached 30%. Codex lost one verified fix and gained one, with fewer working repairs overall. Claude Code kept its four verified fixes. The [six interrupted-study attempts](eval/agent/observed-failure/stopped.json) are separate.

Even if all calls after the first eligible save became free, [those calls](eval/agent/observed-failure/results.md#how-much-spending-came-after-the-first-eligible-save) accounted for only 22.39% of Codex and 5.76% of Claude Code manual spend at discounted rates. This calculation holds earlier calls, cache reuse and outcomes fixed. The next comparison should target correct repairs earlier in the session. Both clients failed all three projects that only needed a final test in both rounds and setups.

Across [72 repair sessions](eval/agent/combined-checks/README.md), both agents used fewer tokens with reports on save. Codex verified 7 → 9 of 12 repairs and Claude Code stayed at 6 of 12. Estimated cost per verified repair fell 25.53% and 7.54% respectively with discounted cache reads. Codex lost a previously verified fix. Its gains on requests requiring an initial failure came from one project repeated twice.

Adding a starting failure report on read took Claude Code to 9 of 12 and reduced pooled cost per success by 33.21%. It also lost a working repair in round two, when cost per success rose 21.29%. Codex fell from ten working repairs to seven. Both options remain experimental. [Compare all setups and rounds](https://dattadhebe.github.io/ape/reporter/combined-checks.html).

### Which models benefited from shorter prompts?

On [640 direct practice calls](eval/global/MODELS.md), all five local models used fewer tokens. Qwen2.5 Coder and SmolLM2 reduced estimated cost per correct answer but each lost six earlier passes. Qwen3 and Phi-4 Mini increased cost per pass. DeepSeek-R1 1.5B produced zero exact passes under the 128-token cap. These checks used fixed prompt pairs. They cannot establish automatic project savings. [Play the comparisons](https://dattadhebe.github.io/ape/benchmarks/?play=1#models) or [check a new model](eval/global/PORTABLE.md).

### Stable context on new tasks

In [288 new sessions](eval/agent/cache-repeat/README.md), Codex passed 11 → 12 of 48 and Claude Code 22 → 22 with the guide and stable context. Both used more tokens. Estimated cost per success fell 37.29% and 42.00% with discounted cache reads. At full input price, Codex saved 6.48% and Claude Code cost 4.35% more. [Compare both studies without pooling them](https://dattadhebe.github.io/ape/languages/warm-path.html?study=repeat).

| Original → APE + stable | Correct / 48 | Total tokens | USD per success at 10% read price | Cost change | At full input price |
|---|---:|---:|---:|---:|---:|
| Codex | 11 → 12 | 264,846 → 269,287 | $0.0142884 → $0.0089607 | 37.29% lower | 6.48% lower |
| Claude Code | 22 → 22 | 81,567 → 84,510 | $0.0040559 → $0.0023524 | 42.00% lower | 4.35% higher |

The new study used 24 different requests and a cold start every four requests. Neither agent lost a matched pass. Codex gained one French repair. Claude Code's earlier JSON improvement did not repeat. On the new tasks it stayed at 2 of 12 and cost 5.75% more per correct extraction at full input price. [Neither client qualified across both prices and all workloads](eval/agent/cache-repeat/results.md). Regular project setup remains unchanged.

### Cache limits on projects with tools

The [180-session project study](eval/agent/project-cache/README.md) recorded 638 calls. Even if all fresh input on the opening calls of later sessions qualified for the cache discount, original project spend could fall by at most 1.65% for Codex and 20.59% for Claude Code at unchanged outcomes. The project harness already gives Codex a stable path. The read-only trial cannot predict how much an agent saves when editing and testing code.

### Selecting a requested document

The [third file selection test](eval/agent/whole-read/README.md) compared two rules on 54 new requests. The whole-file rule found 4 of 9 required files versus 1 of 9 for the previous rule. It selected a file unnecessarily twice and missed every English and extraction case. Automatic attachment stays off. There were no model calls or cost measurements. [Review the three sets separately](https://dattadhebe.github.io/ape/reporter/source-check.html).

### Test a proposed edit before showing it

**The [optional Acorn reader](integrations/patch-search/README.md) stays off.** It identified five correct suggestions on [18 new projects](eval/agent/patch-search/README.md). In [144 local sessions](eval/agent/patch-search/results.md), both clients received ten suggestions each. Neither increased the number of saved repairs passing all 13 cases. First and eventual verification scores coincide.

| Original → search | Verified / 36 | Working / 36 | Known tokens | Estimated cost per verified repair at 10% read price | At full price |
|---|---:|---:|---:|---:|---:|
| Claude Code | 18 → 19 | 23 → 23 | 719,414 → 677,904 | 10.41% lower | 10.92% lower |
| Codex | 13 → 10 | 19 → 19 | 1,149,357 → ≥1,206,144 | Unknown | Unknown |

Claude Code saved an estimated 31.44% per verified repair on the five eligible projects alone. The rounds differed (21.51% and 41.33%) and one earlier pass was lost. Codex lost five verified repairs and gained two. A missing charge prevents pooled pricing, but known search spend of $0.298293 already exceeds its $0.150871 budget for 30% savings at the discounted price. [Check individual attempts, rounds and prices](https://dattadhebe.github.io/ape/reporter/patch-search.html).

[Compare external tools](eval/agent/comparisons.md#which-tools-should-ape-use) using their own matched controls. The [TokenTrial reader](integrations/tokentrial/README.md) checked 1,188 reported runs. No comparison supported enabling an external compressor by default.

### Stable context across independent requests

**Both clients lost previously correct answers.** The [288-session comparison](eval/agent/warm-path/README.md) tested 24 read-only requests twice per setup on local Qwen3 4B Instruct. First and eventual scores match. Ordinary setup alone increased estimated cost per success by 11.74% in Codex and 4.71% in Claude Code with discounted reads. The table compares the original project with the guide and experimental settings together.

| Original → APE + stable | Correct / 48 | Total tokens | USD per success at 10% read price | Cost change | At full input price |
|---|---:|---:|---:|---:|---:|
| Codex | 14 → 13 | 264,617 → 268,660 | $0.0087003 → $0.0042528 | 51.12% lower | 9.25% higher |
| Claude Code | 16 → 18 | 81,630 → 84,288 | $0.0054827 → $0.0020906 | 61.87% lower | 8.34% lower |

The two Codex rounds disagreed on the combined savings and accuracy check with discounted reads. Codex lost a correct Spanish extraction and never passed a repair, so repair cost per success is undefined. Claude Code gained two extractions and four labels but lost four repairs. Only Claude Code extraction cleared 30% against both alternatives in both rounds at both prices without losing a pass. This covers six distinct requests. The experimental settings remain confined to the trial.

[Inspect prices, outcomes and token counts](https://dattadhebe.github.io/ape/languages/warm-path.html) or [replay the comparison](eval/agent/warm-path/README.md#reproduce-the-comparison). The [live savings tracker](examples/savings.md) can also price rated tasks with and without the cache discount.

### Automatic reminders for single labels

**The reminder stays off.** In [192 fresh classification sessions](eval/agent/label-hook/README.md) on local Qwen3 4B Instruct, both clients kept exactly the same first and final passes in both rounds. The selector matched 3 of 24 requests and none of 36 controls.

| Original → hook | Correct / 48 | Total tokens | Estimated USD per success | Change with discounted cache reads | Change at full input price |
|---|---:|---:|---:|---:|---:|
| Codex | 20 → 20 | 254,864 → 255,010 | $0.0019926 → $0.0022891 | 14.88% higher | 0.02% lower |
| Claude Code | 24 → 24 | 99,082 → 99,334 | $0.0041822 → $0.0041927 | 0.25% higher | 0.25% higher |

Even fixing both selected misses per client at the original spend would save only 9.09% for Codex and 7.69% for Claude Code. A [second selector](eval/agent/choice-screen/README.md) also missed the minimum coverage in English, Spanish and French. [Compare the results and test both rules locally](https://dattadhebe.github.io/ape/languages/label-hook.html).

The optional [tracking notice](eval/agent/label-hook/README.md#what-ships-in-tracking) flags a single word in Markdown for review. It leaves the delivered text, accuracy and usage unchanged. We have no measured reduction in retries.

### Latest matched project comparison

**The experimental role stays off.** In [288 local sessions](eval/agent/workbench-role/README.md), Codex and Claude Code tried a shorter system role with and without the regression reporter. The original requests and project rules stayed in place. Claude Code also omitted its clean Git status reminder with the shorter role.

| Stock → short role with reporter | First and final correct / 48 | Lost / gained | Token reduction | Estimated savings per success | Full input price |
|---|---:|---:|---:|---:|---:|
| Codex | 9 → 11 | 1 / 3 | 56.5% | 48.0% | 62.4% |
| Claude Code | 14 → 15 | 6 / 7 | 26.4% | 34.6% | 29.7% |

All 808 calls had usage records. These estimates include failures and internal corrections. The primary price discounts cache reads. The combined setup improved extraction, but Codex lost one previously passing repair. Claude Code lost two repairs and four writing tasks. All 72 classification attempts failed across the three setups. Savings on classification are undefined.

With the short role alone, Codex saved an estimated 52.3% overall, but working fixes fell from four to three in round one. Claude Code's cost per success rose 0.1%. [Compare each setup, language and round](https://dattadhebe.github.io/ape/reporter/workbench-role.html) or [inspect all workloads and the cost of failures](eval/agent/workbench-role/results.md).

### First replies and retries without coding tools

Each experiment tested two workloads, support classification and pickup ID extraction, in English, Arabic and Kiswahili. Each client attempted 18 requests twice per setup. We measured 288 first calls and 84 retries across both experiments. The experiments used different cases. Compare each change with its own original setup.

| Change | Client | First correct / 36 | Final correct / 36 | Retries | Savings per success |
|---|---|---:|---:|---:|---:|
| [128 → 16 output tokens](eval/agent/ceiling/results.md) | Codex | 24 → 24 | 28 → 28 | 12 → 12 | 7.47% |
| 128 → 16 output tokens | Claude Code | 24 → 24 | 28 → 28 | 12 → 12 | 10.43% |
| [Kiswahili task note](eval/agent/gloss/results.md) | Codex | 24 → 28 | 28 → 30 | 12 → 6 | 9.21% |
| Kiswahili task note | Claude Code | 24 → 26 | 28 → 29 | 12 → 6 | 1.94% |

These are estimates for local Qwen3 4B Instruct with discounted cache reads and one setup over 200 uses. [Explore both prices and rounds](https://dattadhebe.github.io/ape/languages/ceiling.html). The clients used no coding tools in these trials. The [repair and writing study](eval/agent/tool-guide/README.md) uses a different protocol.

- **Shorter replies.** First and final passes held. Even free output would save only 11.24% for Codex and 14.68% for Claude Code if inputs, calls and correct results stayed fixed. [See the calculation](eval/agent/ceiling/README.md#why-output-alone-cannot-reach-30-on-these-calls).
- **Bilingual instructions.** The application knew the locale and task in advance. Each client lost two final passes when wrong labels passed the format check and prevented a retry. Codex classification saved 31.42% when pooled, but only 28.01% in the first round. [The note stays off](eval/agent/gloss/README.md#where-the-note-failed).

### Next measurement priorities

The [repeated tool error diagnostic](eval/agent/headroom/README.md) found no eligible match in 12 attempts. Claude Code’s Spanish repair failed on call six after two saves, compared with call three before any saves in the original study. Keep the larger allowance disabled. [Check what reaching 30% would require](https://dattadhebe.github.io/ape/scope/clubs.html?agent=claude#missing) without filling in missing charges.

The [lookup study](eval/agent/clubs/README.md) isolated filtering from the coding rule. Before trying a new selector, check ambiguous alternatives on unseen controls. Include requests that name only one of two possible subjects. Test any qualifying client and model separately on new questions. Measure all follow-up tool calls and cache reuse. Six extra calls on a single Codex lookup erased the initial token reduction, and nine later full openings shifted 19,240 tokens from cache to fresh input. Resolve missing usage on malformed tool replies before relying on overall repair costs.

1. Extend [first-save grading](eval/agent/first-save/README.md) to repairs that need revision. Separate repeated checks of unchanged code from verification after an actual edit. Count every call and test, then compare against repeated unchanged setups.
2. Treat the [conditional summary result](eval/agent/reply-contract/results.md) as evidence about output format. Check whether the Codex repair gain repeats on new projects and languages with file edits enabled. Keep exact delivery and executable correctness separate.
3. Repeat promising changes with the native client instructions intact. Compare both cache prices and publish failed cases alongside gains.

## Work in order

1. **Measure a baseline.** Freeze representative held-out tasks, pass criteria, run counts and expected reuse volume. Include code fixes with executable tests, extraction and classification with exact answers, and open-ended requests with a review rubric. Keep these cases separate from prompt tuning.
2. **Automate routine requests.** Identify the task, load only the relevant instructions and keep reusable context stable for caching. Preserve project rules and user constraints. If the task is ambiguous or a rewrite fails a check, keep the original request. Verify activation once per fresh session for each client. Start with Codex and Claude Code. Label support based on documented file conventions separately from verified activation.
3. **Reduce repeated work.** Test local repository learning and detection of repeated failures separately. Evaluate optional model routing and feedback-driven prompt revisions only after the same-model comparison. Keep private examples local and make each optimization reversible.
4. **Publish the evidence.** Run the offline suite, document reproducible comparisons and publish verified changes to the open-source repository and demo. Show failures and regressions alongside improvements. Never publish private prompts or logs.

## Decide whether the goal is met

For coding tasks, include the project rule itself, file reads, searches, test output and every repair in the comparison. Check the requested behavior and regressions with executable tests. A smaller prompt alone does not establish savings.

Compare each agent with and without the optimizer on the same held-out tasks. Match the model, version, reasoning settings, tools, starting project state and cache conditions. Repeat trials and report the number of attempts, variation and results per workload.

- **Cost per success** = total spend across all attempts divided by correctly completed tasks. Count setup once at the declared volume. Include the optimizer's calls, input, output, cache reads and writes, tool charges, failures, retries and fallback work without double counting.
- **Savings** = 1 − optimized cost per success ÷ baseline cost per success. Report zero-success runs as failures and their cost per success as undefined. Separate measured bills from estimates based on token rates.
- **Accuracy** = tasks passing on the first attempt divided by tasks attempted. Report eventual success separately so retries cannot hide regressions.

Claim the target only where savings reach at least 30% and first-attempt accuracy holds or improves. Report results separately for every tested client and workload, flag inconclusive comparisons and retain the original behavior wherever the checks fail.
