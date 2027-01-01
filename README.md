<h1 align="center" id="ape--agent-prompt-engineer">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/ape-header-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="./assets/ape-header-light.svg">
  <img width="100%" src="./assets/ape-header-dark.svg" alt="APE · Agent Prompt Engineer">
</picture>
</h1>

<div align="center">

**Give your coding agent a plain-language request. Check its work and track what you save.**

**[▶ Play the benchmarks](https://dattadhebe.github.io/ape/benchmarks/?play=1#state)** · **[▶ Compare five AI models](https://dattadhebe.github.io/ape/benchmarks/?play=1#models)** · [Architecture](#architecture) · [Read the results](#agent-benchmark)

**[Try the Save button challenge](https://dattadhebe.github.io/ape/#practice)** · [Español](https://dattadhebe.github.io/ape/#practice/es) · [Set up an agent](#get-started-with-any-coding-agent)<br>
**[See live savings by turn, session, week and month](#live-savings)** · [Semantic state · five clients](https://dattadhebe.github.io/ape/state/?play=1) · [v0.8.0 release guide](releases/v0.8.0.md)

[![Tests](https://github.com/DattaDhebe/ape/actions/workflows/test.yml/badge.svg)](https://github.com/DattaDhebe/ape/actions/workflows/test.yml) · [MIT license](LICENSE) · [Contribute](#contribute) · [♡ Sponsor APE](https://github.com/sponsors/DattaDhebe) · [Brave Rewards](https://github.com/DattaDhebe#brave-rewards)

</div>

## Architecture

<a href="https://github.com/DattaDhebe/ape#get-started-with-any-coding-agent">
<picture>
  <source media="(prefers-reduced-motion: reduce) and (max-width: 680px)" srcset="./assets/architecture-mobile.svg#quiet">
  <source media="(prefers-reduced-motion: reduce)" srcset="./assets/architecture.svg#quiet">
  <source media="(max-width: 680px)" srcset="./assets/architecture-mobile.svg">
  <img width="100%" src="./assets/architecture.svg" alt="APE adds a coding rule to your existing project guides. Your coding agent loads the rule with your request, edits the files and runs checks.">
</picture>
</a>

Run [setup](#get-started-with-any-coding-agent) once. APE adds a short rule to the selected guides, such as `AGENTS.md` for Codex and `CLAUDE.md` for Claude Code. The agent uses its own tools in a fresh session. Setup makes no model calls. [Tracking and answer reuse](#live-savings) are optional.

## Cost per successful task

<a href="https://dattadhebe.github.io/ape/benchmarks/?play=1#repeat">
<picture>
  <source media="(prefers-reduced-motion: reduce) and (max-width: 680px)" srcset="./assets/cost-per-success-mobile.svg#quiet">
  <source media="(prefers-reduced-motion: reduce)" srcset="./assets/cost-per-success.svg#quiet">
  <source media="(max-width: 680px)" srcset="./assets/cost-per-success-mobile.svg">
  <img width="100%" src="./assets/cost-per-success.svg" alt="Estimated cost per success with APE and stable context. At a 10% cache read price, Codex saved 37.29% and Claude Code 42.00%. At full price Codex saved 6.48% and Claude Code cost 4.35% more.">
</picture>
</a>

In [288 local sessions](eval/agent/cache-repeat/README.md), the guide plus **experimental stable context** lowered estimated cost per correct answer when cache reads received a 90% discount. Both agents used more tokens. At full price, Claude Code cost more. [Compare the two prices](https://dattadhebe.github.io/ape/benchmarks/?play=1#repeat) · [See first passes and token counts](#agent-benchmark) · [What works today](GOAL.md#current-status)

[**▶ Compare 448 attempts with current data attached**](https://dattadhebe.github.io/ape/fields/#mixed-tasks) · [When the file changes](eval/agent/refresh/README.md)

[**▶ Compare 128 record lookups**](https://dattadhebe.github.io/ape/fields/#repeat-lookup) · [New ID, same request](eval/agent/known-query/README.md)

[**▶ Replay the first edit and verification**](https://dattadhebe.github.io/ape/reporter/nearby.html#first-save) · [What happened in 32 more repair sessions](eval/agent/first-save/README.md)

## Try it on a tiny project

Give your agent the same request in two sample projects, one with the coding rule and one without.

> Fix the Save button so a double-click sends just one request. Let me retry if saving fails.

**[Try the double-click and retry test in your browser →](https://dattadhebe.github.io/ape/#practice)**

[Resolver en español](https://dattadhebe.github.io/ape/#practice/es) · [Inspect the code](examples/save-button) · [Read the coding rule](profiles/coding.md)

1. [Choose your agent](https://dattadhebe.github.io/ape/#practice) and click **Download both projects**. The ZIP is built in your browser. Unzip it outside your other projects. Open `standard/` and `ape/` separately. Both have the same broken button and tests. Only `ape/` has your selected instructions. For custom agents, apply the included `project-rule.txt` to that folder alone.
2. With Node.js 22 or 24, run `node check.mjs` in both folders. Both starters fail. Use a fresh session in each folder with the same agent, model, settings and tools. Send the Save request above. Have the agent edit only `save.mjs`.
3. Run the same check after each fix. Record whether it passed on the first attempt and count all tokens, including failures and retries. [Compare cost per correct task](https://dattadhebe.github.io/ape/compare/) over repeated matched tasks. One example cannot establish typical savings.

When both folders pass, confirm the results in the exercise to download a PNG card or copy a short message. The result is self-reported. The card uses only the public challenge text and link.

**Want to reproduce the bug before starting the agent?** In the [full Save button example](examples/proof.md#require-a-failing-test-before-launch), `ape-proof run --require-failure` waits for a failing assertion and checks the same tests after the edit. Use `--guard` for helpers. In a replay, focused tests would have blocked 6 of 12 needed repairs. Checking both suites first reduced that to 1 of 12. [Try the comparison](https://dattadhebe.github.io/ape/reporter/proof.html#launch). A skipped launch leaves the task open.

<details>
<summary>How we checked that the rule loaded in the practice projects</summary>

We checked [four fresh Codex and Claude Code sessions](scripts/check-practice.mjs) against a local mock. Both clients received the original request with coding tools, and each loaded the rule once in `ape/` and zero times in `standard/`. Run `node scripts/check-practice.mjs` with both CLIs installed to repeat the activation check. The mock stops before inference.

</details>

**Want someone else to try the same fix?** [Share the exercise or the shorter-instructions study](https://dattadhebe.github.io/ape/share/). The share page uses only public project links.

## Live savings

**[Preview the live savings dashboard](https://dattadhebe.github.io/ape/savings/)** · [Track Codex, Claude Code or another agent](examples/savings.md)

Enable local tracking. Each time APE reuses a checked answer, **your terminal shows the estimated tokens and dollars saved on that turn**. The local dashboard shows your totals for **this session, this week and this month**. Rate answers to see first-try passes, rejected replays and cost per successful task, including retries.

**How much could caching save?** For rated `ape ask --track` tasks, compare cost per success at your rates and at full input price. The **theoretical cache ceiling** shows the most you could save if every remaining fresh input token qualified for the read discount. Only checked answers reused in place of a model call count toward APE savings. [How the estimates work](examples/savings.md#see-what-the-savings-delivered).

[**Watch the live dashboard →**](https://dattadhebe.github.io/ape/savings/) The recorded example shows **1,693 tokens** and **$0.001702** avoided in the latest session. This week and this month each show **7,154 tokens** and **$0.007172** avoided.

*Recorded example with local Qwen3 4B Instruct.* Codex and Claude Code each answered a number comparison and reused the checked answer once. Two exact repeats account for the 50% in this example. APE prices skipped calls from their originals at example rates. The week and month overlap. [See the receipts and calculation](examples/savings.md#what-the-numbers-mean).

<details>
<summary>Run the dashboard locally and track a session</summary>

**Start tracking with one command.** Run it in your project folder and open the local address it prints.

```sh
npx --ignore-scripts DattaDhebe/ape savings enable --live
```

In another terminal, [start a tracked session](examples/savings.md#try-a-repeat) from the same folder. With Codex and local Qwen3 4B Instruct in Ollama, run the following command. For Claude Code, substitute `claude` for `codex`.

```sh
npx --ignore-scripts DattaDhebe/ape ask codex --4b --track --reuse
```

Use `/keep` only after checking the answer. Repeat the same question, then rate the replay. The dashboard refreshes every three seconds. A rejected replay still skipped a call, and the cost of any retry counts toward the task.

**Check the source before accepting an answer.** The read-only `ape ask --track` launcher has no file-reading tools. Mention a document such as `orders.csv` and APE reminds you once per session to include any text the agent needs. The reminder stays on stderr and costs no model tokens. [How the check works](eval/agent/reading/README.md#what-ships-in-the-read-only-launcher)

[Pipe usage from another agent](examples/savings.md#track-native-coding-sessions) to track tokens and estimated spend. Project rules alone cannot read usage. APE keeps counters and ratings on your computer, without saving prompts or replies in the dashboard history.

**Check before accepting a fix.** With `--track`, APE flags a reply that repeats a supplied code snippet unchanged. In a [replay of 256 calls](eval/agent/tail/README.md#unchanged-code), it identified 18 of 55 failed repairs without another model call. Test the code even when no notice appears. [Try the local check](https://dattadhebe.github.io/ape/tail/#unchanged).

**Before retrying for plain code**, check the line numbers in `ape ask --track`. When a reply contains one fenced block with a matching JavaScript function name, APE points to the source lines on standard error. Your reply stays intact. [Try the local line check](https://dattadhebe.github.io/ape/fields/repairs.html#lines) · [Review the 64 earlier attempts](eval/agent/return-code/README.md#how-the-line-reminder-works).

**Before retrying a label**, check whether the agent supplied the right value inside Markdown. `ape ask` with `--track` flags a single formatted word from your request once per session on stderr. Verify the value yourself. The reply stays intact and the check uses no model tokens. [See what triggered the notice](eval/agent/label-hook/README.md#what-ships-in-tracking).

</details>

## Agent benchmark

**[▶ Play accuracy, tokens and cost](https://dattadhebe.github.io/ape/benchmarks/?play=1#repeat)** · [Five local models](https://dattadhebe.github.io/ape/benchmarks/?play=1#models) · [Qwen Code, OpenCode and Pi](https://dattadhebe.github.io/ape/benchmarks/?play=1#short) · [Verified fixes](https://dattadhebe.github.io/ape/benchmarks/?play=1#repairs)

Choose a study and press **Play metrics** to step through the comparisons. Select a measure to pause on it. Under **Cost / success**, switch between discounted and full input prices.

**The [30% savings target](GOAL.md) remains open.** Compare each agent with its own baseline. The estimates include failed attempts. No provider billed these local runs.

[**Explore all five agents →**](https://dattadhebe.github.io/ape/state/#compare) · [Step-by-step setup for v0.8.0](releases/v0.8.0.md) · [Compare your runs](https://dattadhebe.github.io/ape/compare/)

### Does skipping the summary help?

[**▶ Compare 512 replies**](https://dattadhebe.github.io/ape/scope/contract.html?play=1) · [Codex repairs](https://dattadhebe.github.io/ape/scope/contract.html?agent=codex&workload=code#chart) · [Claude Code](https://dattadhebe.github.io/ape/scope/contract.html?agent=claude#chart) · [All workloads, languages and rounds](eval/agent/reply-contract/results.md)

We tested one change to APE’s coding guide. Ask for a summary only when the user hasn’t specified an output format. Both clients used local Qwen3 4B Instruct. Each setup saw the same 16 tasks in English, Spanish, French and Japanese four times. The two unchanged baselines matched.

| Client | Setup | First passes | Total tokens | Est. USD per success | Change vs original |
| --- | --- | ---: | ---: | ---: | ---: |
| Codex | Original project | 24/64 | 350,124 | $0.0029687 | — |
| Codex | Current APE | 32/64 | 355,495 | $0.0022522 | 24.14% lower |
| Codex | Conditional summary | 33/64 | 355,895 | $0.0021877 | 26.31% lower |
| Claude Code | Original project | 32/64 | 106,792 | $0.0034402 | — |
| Claude Code | Current APE | 32/64 | 112,276 | $0.0036217 | 5.28% higher |
| Claude Code | Conditional summary | 26/64 | 112,534 | $0.0044528 | 29.44% higher |

**Only Codex repairs met the target.** The conditional guide took correct repairs from 4/16 to 8/16 and lowered estimated cost per success by 49.11% despite using more tokens. All four new passes came from one Japanese task. Compared with current APE, it lost two Codex writing passes and six Claude Code passes. The installed guide stays unchanged.

These are single replies, including JavaScript functions checked by executable tests. No file edits or retries. Prices assume cache reads at 10% of fresh input and include failed attempts. [See both prices and the grading rules](eval/agent/reply-contract/README.md).

### Does a shorter lookup cost less?

[**▶ Compare 168 sessions**](https://dattadhebe.github.io/ape/scope/clubs.html?play=1) · [Claude Code lookups](https://dattadhebe.github.io/ape/scope/clubs.html?agent=claude&workload=extraction&play=1) · [Codex lookups](https://dattadhebe.github.io/ape/scope/clubs.html?workload=extraction&play=1) · [Test your own wording offline](docs/tools.md#test-a-single-field-lookup-locally)

The original and filtered projects used identical rules. Here’s what changed on **12 English, Spanish and French lookup questions, each run twice**, including every fallback. Prices are estimates for local Qwen3 4B Instruct with discounted cache reads.

| Client | First passes | Tokens | USD per correct lookup | Change |
| --- | ---: | ---: | ---: | ---: |
| Claude Code | 14/24 → 16/24 | 123,709 → 93,196 | $0.008889 → $0.005867 | **33.99% lower** |
| Codex | 8/24 → 8/24 | 202,040 → 212,490 | $0.009755 → $0.009806 | 0.52% higher |

Both new Claude Code passes came from the same French question. Codex made six extra calls on one Spanish question. Across **all four workloads**, Codex stayed at 11/42 and cost 7.76% more per success. Claude Code rose from 19/42 to 21/42. Four repair calls lacked usage, so its overall cost is unknown.

**The filter stays off.** It dropped needed context on one of 36 separate ambiguity checks. [Read the study](eval/agent/clubs/README.md) · [Check both prices and rounds](eval/agent/clubs/results.md) · [Inspect the next task’s cache use](https://dattadhebe.github.io/ape/scope/clubs.html#layout)

[**What would the missing calls have to cost?**](https://dattadhebe.github.io/ape/scope/clubs.html?agent=claude#missing) Adjust the unknown charges to see what reaching 30% would require. In [12 fresh repair sessions](eval/agent/headroom/README.md) the error recurred only after edits. No attempt qualified for a larger output allowance. The original costs remain unknown.

### What if the request names one company?

[**▶ Compare 144 sessions**](https://dattadhebe.github.io/ape/scope/transit.html?play=1) · [**▶ Extraction in Codex**](https://dattadhebe.github.io/ape/scope/transit.html?workload=extraction&play=1) · [**▶ Extraction in Claude Code**](https://dattadhebe.github.io/ape/scope/transit.html?agent=claude&workload=extraction&play=1) · [See the next request’s cache reads](https://dattadhebe.github.io/ape/scope/transit.html#layout)

**Only extraction met the 30% target in both clients.** Across three questions repeated twice, Codex passed 2/6 → 6/6 and Claude Code passed 4/6 → 4/6. Estimated cost per correct extraction fell **78.47%** and **30.99%**, respectively. Both rounds also cleared 30% at full input prices.

| All tasks · original → rule + selection | First passes | Total tokens | Estimated USD per success | Saving |
| --- | ---: | ---: | ---: | ---: |
| Codex | 6/24 → 8/24 | 433,263 → 348,449 | $0.023433 → $0.014741 | 37.09% |
| Claude Code | 6/24 → 7/24 | 280,675 → 282,113 | $0.028938 → $0.022677 | 21.64% |

**Selection stays off.** Codex lost two repairs and two writing passes. Claude Code lost one repair. The local adapter kept a single company’s entry for 4/12 requests. It also dropped context on one ambiguous control. These are estimates for Qwen3 4B Instruct with cache reads at 10% of fresh input. [Compare the rule alone and inspect all 301 calls](eval/agent/transit/README.md).

### Does a shorter project guide save money?

[**▶ Compare three layouts in Codex**](https://dattadhebe.github.io/ape/scope/library.html?play=1) · [**▶ Claude Code**](https://dattadhebe.github.io/ape/scope/library.html?agent=claude&play=1) · [What loads in each folder](https://dattadhebe.github.io/ape/scope/library.html#layout)

We compared three guide layouts in [144 local sessions](eval/agent/library/README.md), 48 per layout. Overview keeps each module's first paragraph at the root and moves the details into folder guides. **Keep the full guide by default.** Both clients lost correct answers.

| Full guide → Overview | First passes | Total tokens | Estimated USD per success | Change |
| --- | ---: | ---: | ---: | ---: |
| Codex | 4/24 → 4/24 | 483,601 → 316,411 | $0.037977 → $0.023433 | 38.30% lower |
| Claude Code | 12/24 → 2/24 | 263,776 → 140,879 | $0.012655 → $0.050039 | 295.42% higher |

Codex lost two extractions and gained two classifications. Claude Code used 46.59% fewer tokens but lost ten correct attempts. All 282 calls used local Qwen3 4B Instruct. The table prices cache reads at 10% of fresh input. [See both prices, failures and rounds](eval/agent/library/results.md).

### Will APE recognize my wording?

[**Compare English, Spanish and French**](https://dattadhebe.github.io/ape/row-hook/#languages) · [Check your own examples offline](docs/tools.md#test-your-own-wording-offline)

On 12 new parcel questions, the original selector found **2** correct records and fields. The latest found **7**. It still missed three of four Spanish requests. An earlier [dispatch test](eval/agent/field-screen/README.md) also fell short, in English and French.

Both candidates stayed silent on every negative control. Both stopped before inference, so these checks establish no savings or agent accuracy. Ordinary setup stays unchanged.

### Can one public field improve a lookup?

[**▶ Installed hook in Codex**](https://dattadhebe.github.io/ape/row-hook/?trial=native&play=1) · [**▶ Claude Code**](https://dattadhebe.github.io/ape/row-hook/?trial=native&agent=claude&play=1) · [**See what gets added**](https://dattadhebe.github.io/ape/row-hook/?trial=native#try) · [Results by workload](eval/agent/hook-delivery/results.md)

**The installed hook improved first-pass accuracy without losing a previously correct answer.** After optional project setup it adds one verified field from a public JSON file to a matching question. The agent still sees your original words. We tested both clients with the same project rule, with and without the hook, reversing the order in round two.

| Installed hook | First passes | Total tokens | Estimated cost per success | Change |
|---|---:|---:|---:|---:|
| Codex · all tasks | 10/36 → 16/36 | 427,746 → 426,375 | $0.0088087 → $0.0053470 | 39.30% lower |
| Claude Code · all tasks | 7/36 → 12/36 | 176,255 → 165,253 | $0.0167536 → $0.0093623 | 44.12% lower |
| Codex · lookups | 2/24 → 8/24 | 282,409 → 281,283 | $0.0307094 → $0.0074468 | 75.75% lower |
| Claude Code · lookups | 4/24 → 8/24 | 115,541 → 104,539 | $0.0196736 → $0.0092208 | 53.13% lower |

**Total estimated spend** fell 2.88% for Codex and 4.20% for Claude Code. Most of the improvement per success came from more correct answers. Only lookups reached the target consistently. The hook recognized 3 of 12 questions and missed every Spanish lookup. It stays off by default. [Try it in a public demo project](eval/agent/row-hook/README.md#try-a-public-example).

The [replication](eval/agent/hook-delivery/README.md) used local Qwen3 4B Instruct on the same 18 public tasks twice. All 372 calls were metered. Of 180 sessions, 144 tested installation and 36 separately tested a [Codex adapter](https://dattadhebe.github.io/ape/row-hook/?trial=adapter&play=1). These estimates price cache reads at 10% of fresh input. The sample is small and reuses the original questions.

<details>
<summary>Earlier study with the Codex adapter and four missing Claude Code charges</summary>

[**▶ Codex lookups**](https://dattadhebe.github.io/ape/row-hook/?workload=extraction&play=1) · [**▶ Claude Code lookups**](https://dattadhebe.github.io/ape/row-hook/?agent=claude&workload=extraction&play=1) · [See what gets added](https://dattadhebe.github.io/ape/row-hook/#try) · [All attempts and costs](eval/agent/row-hook/results.md)

**Both clients answered four more lookups correctly.** An experimental project hook added one field from a public inventory to 3 of 12 questions. Each client tried the same questions twice, including the nine the hook skipped. Each row compares the same project rule without and with the hook.

| Client and workload | First passes | Total tokens | Estimated cost per success | Change |
|---|---:|---:|---:|---:|
| Codex · lookups | 2/24 → 6/24 | 293,732 → 293,731 | $0.0316630 → $0.0104709 | 66.93% lower |
| Claude Code · lookups | 6/24 → 10/24 | 119,920 → 108,978 | $0.0132105 → $0.0074576 | 43.55% lower |
| Codex · all tasks | 10/36 → 15/36 | 438,624 → 445,154 | $0.0089142 → $0.0060257 | 32.40% lower pooled |
| Claude Code · all tasks | 8/36 → 12/36 | Incomplete | Unknown | Inconclusive |

Codex used almost exactly the same lookup tokens. More correct answers explain the drop in cost per success. Claude Code made four fewer lookup tool calls. Both clients scored 0/8 on Spanish lookups in each setup.

**The overall 30% target remains open.** Codex saved 35.33% in round one and 29.03% in round two across all tasks. Four Claude Code repairs had missing usage. They count as failures and prevent an overall cost estimate.

The [144 local sessions](eval/agent/row-hook/README.md) used Qwen3 4B Instruct, with a Codex adapter for the added field. Prices are illustrative, with cache reads at 10% of fresh input. [Check full-price reads and each workload](https://dattadhebe.github.io/ape/row-hook/). The hook stays off by default. [Try it in a trusted public demo project](eval/agent/row-hook/README.md#try-a-public-example).

A [16-session diagnostic](eval/agent/repair-usage/README.md) recorded all 77 calls. No third response needed more than 310 tokens. The earlier missing charges remain unknown.

</details>

### Did a smaller project catalog help?

[**▶ Compare three setups**](https://dattadhebe.github.io/ape/catalog/?play=1) · [**Try the layout locally in your browser**](https://dattadhebe.github.io/ape/catalog/#try) · [All rounds and workloads](eval/agent/catalog/results.md)

**Fewer tokens, fewer correct results.** The candidate stored the 48 products’ field names once and preserved every value. Each client tried the original project, the standard APE guide and the guide with packed records. Packing stays off in normal setup.

| Client | Original → guide → packed passes | Original → packed tokens | Estimated cost per success | Cost change |
|---|---:|---:|---:|---:|
| Codex | 6 → 5 → 2 of 16 | 414,713 → 369,024 | $0.0132151 → $0.0390567 | 195.55% higher |
| Claude Code | 6 → 6 → 3 of 16 | 188,508 → 180,650 | $0.0189383 → $0.0329397 | 73.93% higher |

The [96 native sessions](eval/agent/catalog/README.md) used local Qwen3 4B Instruct on eight English and Spanish tasks, twice per setup. The estimates count all 242 model calls and price cache reads at 10% of fresh input. Both clients went from two correct extractions to zero with packing. Claude Code classification kept 2/4 passes at 28.65% lower cost per success than the original project. That falls short of 30%.

### Semantic state across five coding agents

[**▶ Watch 192 test results become 16**](https://dattadhebe.github.io/ape/state/?play=1) · [**Try a model switch**](https://dattadhebe.github.io/ape/state/#decision) · [**▶ Compare five clients**](https://dattadhebe.github.io/ape/benchmarks/?play=1#state)

**[Get the failing paths locally](https://dattadhebe.github.io/ape/state/#try)** from repeated test runs. Choose a reviewed question in English, Spanish, French or Japanese and paste your log. APE checks suite order and lists only the latest failures, without sending anything to a model. The [offline command](docs/tools.md#read-the-failing-paths-locally) matched all eight reference answers. This is a local check, separate from the five-client benchmark.

```mermaid
flowchart LR
    A["Question + test runs"] --> B{"Reviewed question and complete runs?"}
    B -->|Local answer| F["List latest failing paths"]
    B -->|Agent request| C{"Verified client, model and savings?"}
    C -->|Yes| D["Latest complete run"]
    B -->|No or unclear| E["Full request"]
    C -->|No| E
```

**[240 attempts](eval/agent/state/README.md)** · Local Qwen3 4B Instruct · English, Spanish, French and Japanese. Each client received eight tasks twice per setup. The original project and APE with compact input are compared below. [Inspect the guide-only control, both rounds and both prices](https://dattadhebe.github.io/ape/state/#compare).

| Client | First passes | Total tokens | Token reduction | Estimated cost per compact success |
|---|---:|---:|---:|---:|
| Codex | 0/16 → 2/16 | ≥ 94,544 → 88,880 | Unknown | $0.0112450 |
| Claude Code | 0/16 → 6/16 | 52,866 → 28,561 | 45.97% | $0.0048820 |
| Pi | 0/16 → 16/16 | 38,979 → 12,536 | 67.84% | $0.0008199 |
| Qwen Code | 0/16 → 13/16 | 80,509 → 54,703 | 32.05% | $0.0042562 |
| OpenCode | 0/16 → 5/16 | 130,070 → 102,492 | 21.20% | $0.0207240 |

**Automatic compaction stays off.** Every original and guide-only baseline scored zero, so relative savings per correct answer are undefined. Six attempts lacked usage. Of those, three were in the original Codex group. Another 29 replies reached the 192-token cap in the three additional clients. Prices assume cache reads at 10% of fresh input. These are synthetic test-log questions. [Try the local preview](https://dattadhebe.github.io/ape/state/#try) or [inspect the results](eval/agent/state/results.md).

### Did removing Markdown improve code repairs?

[**▶ Compare 360 calls across two experiments**](https://dattadhebe.github.io/ape/fields/repairs.html) · [Wording study](eval/agent/return-code/README.md) · [Structure study](eval/agent/plain-reply/README.md)

**Neither check recovered a correct repair.** We compared two independent runs of the original project with a run after APE setup, rotating their order across rounds. We scored the installed reply before and after each experimental check using the same call. Both automatic changes remain off.

| Experiment | Agent | Original | Original repeated | Installed → proposed | Estimated cost per pass, original → proposed |
|---|---|---:|---:|---:|---:|
| Wording | Codex | 5/24 | 4/24 | 5/24 → 5/24 | $0.007668 → $0.008171 |
| Wording | Claude Code | 11/24 | 13/24 | 11/24 → 11/24 | $0.003873 → $0.004178 |
| Structure | Codex | 6/36 | 4/36 | 3/36 → 3/36 | $0.009402 → $0.020632 |
| Structure | Claude Code | 3/36 | 1/36 | 2/36 → 2/36 | $0.023795 → $0.041277 |

The two sets cover 20 different pasted functions across four languages with local Qwen3 4B Instruct. These estimates use discounted cache reads. Some Claude Code rounds had no passes, so their cost per success is undefined. [Inspect the failures and token counts](eval/agent/plain-reply/results.md).

### What happens when the agent already has the data?

[**▶ Compare unchanged and edited files**](https://dattadhebe.github.io/ape/fields/#mixed-tasks) · [Study design](eval/agent/refresh/README.md) · [By language, workload and round](eval/agent/refresh/results.md)

The optional lookup answered **48 of 48** eligible requests correctly without a model call. The test supplied current data on every native request and mixed JSON lookups with code repairs, classification and writing in four languages. An edit cut the eligible share from two in seven to one in seven. Each row compares the original agent → agent with lookup on local Qwen3 4B Instruct. Cache reads cost 10% of fresh input in these estimates.

| Client | Source file | First passes | Total tokens | Estimated cost per success | Savings |
|---|---|---:|---:|---:|---:|
| Codex | Unchanged | 17 → 32 of 56 | 306,079 → 218,295 | $0.003193 → $0.001284 | 59.77% |
| Codex | Edited | 19 → 26 of 56 | 306,094 → 262,165 | $0.002858 → $0.001830 | 35.99% |
| Claude Code | Unchanged | 33 → 46 of 56 | 94,741 → 67,438 | $0.002408 → $0.001516 | 37.05% |
| Claude Code | Edited | 36 → 37 of 56 | 94,752 → 81,128 | $0.002208 → $0.002020 | 8.52% |

**Neither client met the overall target.** With unchanged files, Codex writing fell from 3/4 to 2/4 in round one. Claude Code repairs fell from 4/4 to 3/4 in that round. With edited files, Codex saved only 19.35% per success in round two, and Claude Code lost a repair. The test host supplies attachments. The [terminal command](examples/fields.md#repeat-a-lookup-in-any-language) forwards only the original request on a miss.

### Can APE answer the same question about a different record?

[**▶ Try four languages and compare costs**](https://dattadhebe.github.io/ape/fields/#repeat-lookup) · [Use a public project file](examples/fields.md#repeat-a-lookup-in-any-language) · [Review all 128 attempts](eval/agent/known-query/results.md)

The optional `ape fields --repeat` terminal mode learns one approved question about a public JSON table. Change only the ID and it looks up the new record locally. Change the wording, fields or file and the request goes to your configured agent. Ordinary setup stays unchanged.

In [four synthetic projects](eval/agent/known-query/README.md), **half the requests were exact repeats with a new ID**. Both clients used local Qwen3 4B Instruct. Each setup attempted 16 requests twice. The benchmark requires an observed source read and raw JSON, even when a request did not explicitly exclude Markdown. Prices are estimates with discounted cache reads.

| Client | First passes | Total tokens | Total spend | Cost per correct answer |
|---|---:|---:|---:|---:|
| Codex | 0/32 → 16/32 | 44.30% lower | 24.26% lower | Undefined → $0.004034 |
| Claude Code | 2/32 → 18/32 | 63.35% lower | 51.22% lower | $0.044841 → $0.002430 |

Claude Code cleared 50% in both rounds at both prices. The **94.58%** pooled reduction per success reflects its low starting accuracy. Codex had zero baseline passes, so its relative cost per success is undefined. All gains came from the 32 local answers. On changed requests, accuracy held and estimated spend increased 42.13% for Codex and 0.63% for Claude Code.

### Did an earlier editor guide help?

In [32 fresh sessions](eval/agent/first-save/README.md), an experimental guide explained how to save and check a requested fix after the first full source read. The original project and the guide used the same local Qwen3 4B Instruct model. Four repairs in English, Spanish, French and Japanese ran twice per setup. **The guide stays off.**

| Client | First-attempt accuracy | Total tokens | Estimated USD per verified repair | Cost change |
|---|---:|---:|---:|---:|
| Codex | 6/8 → 4/8 | 319,339 → 367,643 | $0.011157 → $0.022019 | 97.36% more |
| Claude Code | 6/8 → 6/8 | 163,072 → 139,256 | $0.010594 → $0.010438 | 1.47% less |

All 25 saved fixes passed the independent tests. Seven sessions made no change and three saved working code without completing verification. Claude Code used **14.60% fewer tokens**, mostly cheaper cache reads. The table prices reads at 10% of fresh input. At full price, Codex cost 77.11% more and Claude Code 12.58% less per verified repair. Neither reached 30%.

[**▶ Replay a repair in both setups**](https://dattadhebe.github.io/ape/reporter/nearby.html#first-save) · [See gains, losses and repeat variation](eval/agent/first-save/results.md) · [Download all 32 attempts](docs/reporter/first-save.csv)

### Does suggesting a nearby test improve repairs?

**No increase in verified deliveries.** In [64 local attempts](eval/agent/nearby/README.md), Qwen3 4B Instruct chose edits in Codex and Claude Code. The hook added a test hint only after an eligible save. It stays off by default.

| Client | First passes, original → hook | Task tokens, original → hook | Estimated USD on known usage |
|---|---:|---:|---:|
| Codex | 0/16 → 0/16 | 678,976 → ≥746,637 | $0.1614 → ≥$0.1865 |
| Claude Code | 3/16 → 3/16 | ≥341,675 → ≥305,840 | ≥$0.1533 → ≥$0.1391 |

Eight attempts have incomplete usage. **≥ marks a lower bound.** Cost per success and savings are undefined for both comparisons. Only 23 of 32 pairs retained a verified match of their first model inputs. The prices above assume discounted cache reads.

[**▶ Compare agents, languages and rounds**](https://dattadhebe.github.io/ape/reporter/nearby.html#repairs) · [See failed deliveries](eval/agent/nearby/results.md) · [Download the attempts](docs/reporter/native-repairs.csv)

### Can shorter instructions help with recurring requests?

**Two of eight comparisons saved at least 30% per correct answer in both rounds at both cache prices while maintaining or improving first-pass accuracy.** In [312 local attempts](eval/agent/recurring/README.md), Codex and Claude Code processed new records in English, Spanish and Japanese. An experimental switch recognized six approved instructions and generated a fresh answer each time. Ordinary APE setup alone missed the target in all eight comparisons.

| Client and task | Correct on first try | Task tokens | Estimated cost per success | Change |
|---|---:|---:|---:|---:|
| Codex · Extract JSON | 14 → 17 of 20 | 109,146 → 47,624 | $0.0012103 → $0.0005943 | **50.90% less** |
| Claude Code · Choose a label | 10 → 13 of 20 | 32,871 → 18,290 | $0.0018766 → $0.0010052 | **46.43% less** |

These estimates compare the original project with the experimental setup on Qwen3 4B Instruct. They price cache reads at 10% of fresh input. **Codex classification and Claude Code extraction were inconclusive. Repairs and writing cost more per success in both clients.** This read-only experiment stays off by default.

[**Inspect the tasks, failures and prices →**](https://dattadhebe.github.io/ape/reporter/recurring.html) · [All eight comparisons](eval/agent/recurring/results.md) · [Download attempts and warmups](docs/reporter/recurring.csv)

### What changed on 24 new tasks?

**Both agents used more tokens. Cheaper cache reads lowered the estimated cost per correct answer.** Codex gained one correct repair. Claude Code kept the same correct answers. Neither lost a pass on these tasks.

[**▶ Watch the replication**](https://dattadhebe.github.io/ape/benchmarks/?play=1#repeat) · [Play the first study](https://dattadhebe.github.io/ape/benchmarks/?play=1#first)

**Replication · 288 local Qwen3 4B Instruct sessions.** Each agent tried 24 English, Spanish and French requests twice in each of three setups. One attempt per request means first and final scores match. The table compares the original project with the APE guide plus an experimental setting that keeps the start of requests consistent.

**What about projects with tools?** In a [separate study of 180 sessions](eval/agent/project-cache/README.md), discounting every remaining fresh input token in the first call of each later session could have reduced original project spend by at most **1.65% for Codex** and **20.59% for Claude Code**. These are upper bounds with the same calls and outcomes.

| Original → APE + stable | Correct / 48 | Total tokens | USD per success at 10% read price | Cost change | At full input price |
|---|---:|---:|---:|---:|---:|
| <img src="./docs/reporter/icons/codex-color.svg" alt="" width="22"> Codex | 11 → 12 | 264,846 → 269,287 | $0.0142884 → $0.0089607 | 37.29% lower | 6.48% lower |
| <img src="./docs/reporter/icons/claudecode-color.svg" alt="" width="22"> Claude Code | 22 → 22 | 81,567 → 84,510 | $0.0040559 → $0.0023524 | 42.00% lower | 4.35% higher |

**Why the setting stays off.** Reads cost $0.10 per million tokens in the discounted estimate and $1 at full price. Codex missed 30% in at least one round for extraction, classification and writing even with the discount. The earlier Claude Code JSON gain did not repeat. On the new set, both setups passed 2 of 12 extractions.

The first study started cold once per 24 requests. The replication started cold every four requests and used new tasks. The difference between studies could reflect either change.

[**Compare studies, workloads and prices →**](https://dattadhebe.github.io/ape/languages/warm-path.html?study=repeat) · [Per-round results](eval/agent/cache-repeat/results.md) · [Download 288 attempts](docs/languages/cache-repeat.csv) · [Method](eval/agent/cache-repeat/README.md)

### Do examples help before the first edit?

**The experiment stays off.** In [96 local repair attempts](eval/agent/public-pair/README.md), APE could show two approved input and output examples during a source read. Both agents verified fewer repairs. Each agent attempted 12 projects twice per setup on the same local Qwen3 4B Instruct model.

| Manual → examples enabled | First and final verified | Total tokens | Estimated USD per verified repair |
|---|---:|---:|---:|
| <img src="./docs/reporter/icons/codex-color.svg" alt="" width="22"> Codex | 13/24 → 10/24 | 866,890 → 917,958 | $0.0159526 → $0.0227219 |
| <img src="./docs/reporter/icons/claudecode-color.svg" alt="" width="22"> Claude Code | 18/24 → 15/24 | ≥449,229 → 466,472 | Unknown → $0.0159472 |

With cache reads priced at 10% of fresh input, Codex cost **42.43% more** per verified fix. A [Claude Code interruption](eval/agent/public-pair/continuation.md) left its combined comparison inconclusive. In the fully metered second round, its cost per fix rose **21.73%**. Some outcomes changed even when no examples appeared.

[**Compare languages, rounds and prices →**](https://dattadhebe.github.io/ape/reporter/public-pair.html) · [See failures and regressions](eval/agent/public-pair/results.md) · [Download 96 attempts](docs/reporter/public-pair.csv)

### Can test results on save reduce agent costs?

**48 local sessions.** In six JavaScript projects, we compared manual testing with an experimental host that checks saves only after the agent sees a test fail. Both clients ran Qwen3 4B Instruct twice per project and setup. Prices estimate USD per verified fix with cache reads at 10% of fresh input. First and final scores match.

| Manual → checks after failure | Verified fixes | Total tokens | Estimated cost per verified fix | Cost change |
|---|---:|---:|---:|---:|
| <img src="./docs/reporter/icons/codex-color.svg" alt="" width="22"> Codex | 2/12 → 2/12 | 525,499 → 502,957 | $0.0728561 → $0.0671249 | 7.87% lower |
| <img src="./docs/reporter/icons/claudecode-color.svg" alt="" width="22"> Claude Code | 4/12 → 4/12 | 273,294 → 258,268 | $0.0390894 → $0.0380988 | 2.53% lower |

**Neither client reached 30%.** Codex gained one verified fix and lost another. Its cost per fix rose 1.33% in round two. Claude Code kept the same four verified fixes. No client verified a repair on the three projects requiring only a final test. The experiment stays off.

[**Compare agents, languages and prices →**](https://dattadhebe.github.io/ape/reporter/observed-failure.html) · [Results by round](eval/agent/observed-failure/results.md) · [48 attempts](docs/reporter/observed-failure.csv) · [Why six earlier attempts are separate](eval/agent/observed-failure/README.md#what-happened-to-the-first-study)

**Earlier study with checks on every save**

In [72 local repair sessions](eval/agent/combined-checks/README.md), returning a passing test result on save cut Codex calls from 67 to 57 and Claude Code calls from 69 to 58. Verified fixes went from 7 to 9 of 12 for Codex and stayed at 6 of 12 for Claude Code. Estimated cost per verified fix fell **25.53%** and **7.54%** respectively with discounted cache reads. Codex lost one earlier pass. Both experimental options stay off by default.

[Compare all three setups, including regressions →](https://dattadhebe.github.io/ape/reporter/combined-checks.html)

### Do shorter prompts save money across models?

<a href="https://dattadhebe.github.io/ape/benchmarks/?play=1#models">
<picture>
  <source media="(prefers-reduced-motion: reduce) and (max-width: 680px)" srcset="./assets/five-models-mobile.svg#quiet">
  <source media="(prefers-reduced-motion: reduce)" srcset="./assets/five-models.svg#quiet">
  <source media="(max-width: 680px)" srcset="./assets/five-models-mobile.svg">
  <img width="100%" src="./assets/five-models.svg" alt="First passes out of 64 with original and shorter prompts. Qwen2.5 Coder 46 to 48, Qwen3 48 to 38, DeepSeek-R1 0 to 0, SmolLM2 9 to 12 and Phi-4 Mini 52 to 34.">
</picture>
</a>

**[▶ Compare five AI models](https://dattadhebe.github.io/ape/benchmarks/?play=1#models)** · [Filter by language, task and round](https://dattadhebe.github.io/ape/languages/models.html) · [Download CSV](docs/languages/models.csv)

**Every model used fewer tokens. Four lost previously correct answers.** On 32 public support and order cases in English, Hindi, Japanese and Spanish, we compared the original prompt with a shorter one. Two rounds gave 64 attempts per prompt per model, 640 direct local calls in total.

| Model | Correct / 64 | Lost / gained | Total tokens | Estimated USD per pass | Change per pass |
|---|---:|---:|---:|---:|---:|
| Qwen2.5 Coder 7B | 46 → 48 | 6 / 8 | 11,034 → 7,674 | $0.0002557 → $0.0001735 | 32.13% lower |
| Qwen3 4B Instruct | 48 → 38 | 10 / 0 | 12,410 → 10,105 | $0.0003597 → $0.0004751 | 32.08% higher |
| DeepSeek-R1 1.5B | 0 → 0 | 0 / 0 | 18,329 → 14,912 | — → — | Undefined |
| SmolLM2 1.7B | 9 → 12 | 6 / 9 | 18,899 → 12,459 | $0.0032316 → $0.0015850 | 50.95% lower |
| Phi-4 Mini 3.8B | 52 → 34 | 24 / 6 | 6,688 → 4,854 | $0.0001391 → $0.0001728 | 24.19% higher |

DeepSeek-R1 1.5B hit the 128-token limit on 125 calls and had no exact passes. Its cost per pass is undefined. Estimates include failures at $1 per million input tokens and $4 per million output tokens, with no cache discount. These are prompt checks. [Qwen Code, OpenCode and Pi](#original-project--ape-guide-on-short-requests) were tested separately as coding agents.

**Grok has no recorded run here.** [Test Grok or another chat model with the same 128 requests](eval/global/PORTABLE.md) or [review the five local runs](eval/global/MODELS.md). The public practice set cannot establish savings on your own projects.

### Can APE suggest a tested fix before the agent edits?

**Claude Code verified one more repair and used 5.77% fewer tokens. Codex verified three fewer.** In 144 local sessions, each client attempted 18 JavaScript projects twice per setup on Qwen3 4B Instruct. The optional reader used Acorn to find a single tested edit on five projects. Agents still had to save the change and receive the required test results.

[**▶ Compare verified repairs**](https://dattadhebe.github.io/ape/benchmarks/?play=1#repairs) · Codex kept 8, gained 2 and lost 5. Claude Code kept 17, gained 2 and lost 1.

| Original → search | Working / 36 | Verified / 36 | Recorded tokens | Estimated USD per verified fix |
|---|---:|---:|---:|---:|
| Claude Code | 23 → 23 | 18 → 19 | 719,414 → 677,904 | $0.019332 → $0.017320 (10.41% lower) |
| Codex | 19 → 19 | 13 → 10 | 1,149,357 → at least 1,206,144 | $0.021553 → unknown |

These estimates count failures and price cache reads at 10% of fresh input. One missing Codex charge prevents an exact comparison. In its fully metered second round, cost per verified fix rose 15.68%. Claude Code lost one previously verified fix and gained two. Neither met the 30% target while preserving every pass. **Search stays off by default.**

[**Compare agents, languages and prices →**](https://dattadhebe.github.io/ape/reporter/patch-search.html) · [Try three edits](https://dattadhebe.github.io/ape/reporter/patch-lab.html) · [Study and limitations](eval/agent/patch-search/README.md) · [Optional local integration](integrations/patch-search/README.md)

**Comparing other tools?** The [TokenTrial reader](integrations/tokentrial/README.md) checks cost per solve including failed runs. See [RTK, Caveman and Headroom results](eval/agent/comparisons.md#which-tools-should-ape-use) from two published TokenTrial reports. These results are separate from APE benchmarks.

**Can APE choose the right file?** On 54 new requests in English, Spanish and French, the latest rule found **4 of 9** required files, up from 1. It also selected a file unnecessarily **2 of 45** times, up from 1. Automatic attachment stays off. [Explore 162 requests across three studies](https://dattadhebe.github.io/ape/reporter/source-check.html) · [Replay the selection check](eval/agent/whole-read/README.md). These checks measured file choice only.

<details>
<summary>Earlier experiments with cache reuse, reminders, role instructions and tool feedback</summary>

### Does stable context lower cost per success?

*First study · 24 different requests, one cold start per 24.*

**The experimental settings stay off.** Keeping the start of a request consistent let the local model reuse more cached input. Total tokens rose and both clients lost some correct answers. We ran 288 fresh sessions on local Qwen3 4B Instruct with 24 English, Spanish and French tasks, three setups and two rounds. Each task had one attempt per setup and round.

| Original → APE + stable | Correct / 48 | Total tokens | USD per success at 10% read price | Cost change | At full input price |
|---|---:|---:|---:|---:|---:|
| <img src="./docs/reporter/icons/codex-color.svg" alt="" width="22"> Codex | 14 → 13 | 264,617 → 268,660 | $0.0087003 → $0.0042528 | 51.12% lower | 9.25% higher |
| <img src="./docs/reporter/icons/claudecode-color.svg" alt="" width="22"> Claude Code | 16 → 18 | 81,630 → 84,288 | $0.0054827 → $0.0020906 | 61.87% lower | 8.34% lower |

These estimates include failures. Cache reads cost $0.10 per million tokens in the first scenario and $1 in the second. The **standard APE guide alone** raised estimated cost per success by 11.74% for Codex and 4.71% for Claude Code at the discounted rate.

Codex lost one JSON extraction and passed no repairs in any setup. Its two rounds disagreed on the overall accuracy and savings check. Claude Code improved on JSON (4 → 6) and labels (4 → 8) but fell from 6 to 2 correct repairs out of 12. These were read-only requests for corrected functions.

[**Adjust the cache price and compare both rounds →**](https://dattadhebe.github.io/ape/languages/warm-path.html) · [Results by workload](eval/agent/warm-path/results.md) · [Method and replication](eval/agent/warm-path/README.md)

### Does a reminder help agents return one label?

**Accuracy stayed flat and estimated cost per correct label rose.** We compared the original clients with an automatic reminder on 24 English, Spanish and French requests. Each setup ran twice on local Qwen3 4B Instruct. First and final scores match. The estimates include failures and discount cache reads.

| Client | Correct / 48 | Total tokens | Estimated USD per success | Change in cost |
|---|---:|---:|---:|---:|
| <img src="./docs/reporter/icons/codex-color.svg" alt="" width="22"> Codex | 20 → 20 | 254,864 → 255,010 | $0.0019926 → $0.0022891 | 14.88% higher |
| <img src="./docs/reporter/icons/claudecode-color.svg" alt="" width="22"> Claude Code | 24 → 24 | 99,082 → 99,334 | $0.0041822 → $0.0041927 | 0.25% higher |

The reminder matched only 3 of 24 requests and stays off. Codex used 6,850 more fresh input tokens. At full price for all input, its cost per success fell just 0.02%. Claude Code still cost 0.25% more. These estimates cover one local model.

[**Compare both prices and try a request**](https://dattadhebe.github.io/ape/languages/label-hook.html) · [192 sessions by language and round](eval/agent/label-hook/results.md) · [Method and failures](eval/agent/label-hook/README.md) · [Download CSV](https://dattadhebe.github.io/ape/languages/label-hook.csv)

### Does a shorter agent role lower cost?

**The combined setup cost less per success, but both clients lost previously correct answers.** We compared stock instructions with a shorter role, then added shorter test reports. The table shows stock → short role with reporter. Each client tried 24 projects twice per setup in English, Spanish and French. All 808 model calls across 288 sessions count, including failed attempts. First and final passes match because each session allowed one attempt.

| Client | Correct / 48 | Lost / gained | Total tokens | Estimated USD per success | Savings | Round 1 / 2 |
|---|---:|---:|---:|---:|---:|---:|
| <img src="./docs/reporter/icons/codex-color.svg" alt="" width="22"> Codex | 9 → 11 | 1 / 3 | 648,544 → 282,248 | $0.014981 → $0.007784 | 48.0% | 58.2% / 35.7% |
| <img src="./docs/reporter/icons/claudecode-color.svg" alt="" width="22"> Claude Code | 14 → 15 | 6 / 7 | 357,225 → 263,048 | $0.015310 → $0.010009 | 34.6% | 31.6% / 37.3% |

Codex lost one repair. Claude Code lost two repairs and four writing tasks. Extraction improved in both clients, but **none of the 72 classification attempts passed**, so cost per successful classification is undefined. With full input prices the overall savings were 62.4% and 29.7%, respectively.

The table uses illustrative rates with discounted cache reads on local Qwen3 4B Instruct. Claude Code also omitted its clean Git status reminder when the role changed. The experiment ran only in temporary projects. **Normal setup keeps the client's instructions.**

[**Compare Codex**](https://dattadhebe.github.io/ape/reporter/workbench-role.html#codex-combined) · [**Compare Claude Code**](https://dattadhebe.github.io/ape/reporter/workbench-role.html#claude-combined) · [Short role alone](https://dattadhebe.github.io/ape/reporter/workbench-role.html) · [All workloads and prices](eval/agent/workbench-role/results.md) · [Method](eval/agent/workbench-role/README.md) · [Download CSV](https://dattadhebe.github.io/ape/reporter/workbench-role.csv)

### Can shorter replies or bilingual instructions lower cost?

**Both clients used fewer tokens. Neither met the 30% goal across workloads.** We tested support labels and pickup IDs in English, Arabic and Kiswahili using local Qwen3 4B Instruct. Each row compares 36 attempts per setup across two rounds. The estimates include all 288 initial calls and 84 retries at illustrative rates with discounted cache reads. [See the current goal and next tests](GOAL.md).

| Separate experiments | Client | First correct | Final correct | Total tokens | Estimated USD per success | Savings |
|---|---|---:|---:|---:|---:|---:|
| 128 → 16 output tokens | Codex | 24 → 24 | 28 → 28 | 236,052 → 235,302 | 0.0014334 → 0.0013262 | 7.47% |
| 128 → 16 output tokens | Claude Code | 24 → 24 | 28 → 28 | 78,626 → 77,682 | 0.0012926 → 0.0011578 | 10.43% |
| Add a Kiswahili task note | Codex | 24 → 28 | 28 → 30 | 235,953 → 206,492 | 0.0014427 → 0.0013098 | 9.21% |
| Add a Kiswahili task note | Claude Code | 24 → 26 | 28 → 29 | 78,379 → 68,520 | 0.0012660 → 0.0012415 | 1.94% |

The two trials used different cases. The shorter limit saved tokens on failed Kiswahili replies. The bilingual note halved retries from 12 to 6 per client, but **each client lost two previously correct final answers**. With the note, pickup extraction cost 17.55% more per success in Codex and 8.78% more in Claude Code. Both changes stay off by default. These text-only trials cannot predict coding costs or hosted bills.

[**Compare limits and retries**](https://dattadhebe.github.io/ape/languages/ceiling.html#limits) · [**Explore the Kiswahili results**](https://dattadhebe.github.io/ape/languages/ceiling.html#gloss) · [Limit study](eval/agent/ceiling/README.md) · [Bilingual study](eval/agent/gloss/README.md)

**Does your application require one label or ID?** [Try the local checker](https://dattadhebe.github.io/ape/accept/labels.html) or [pipe a complete reply to `ape accept --label` or `--id`](eval/agent/labels/README.md). In a separate replay of 240 answers, 31 incorrect values passed the format check. Verify the facts before skipping a retry.

### Does naming project tools help?

In [180 new sessions](eval/agent/tool-guide/README.md) we added four lines to the project rules naming the tools for reading files, saving changes and running tests. The table compares the original project with **the tool guide and shorter test reports**. Both clients used local Qwen3 4B Instruct. Prices are estimates.

| Original → tool guide + reporter | First passes | Tokens | Estimated USD | Cost per success | Change per success |
|---|---:|---:|---:|---:|---:|
| <img src="./docs/reporter/icons/codex-color.svg" alt="" width="22"> Codex | 7/30 → 10/30 | 517,899 → 645,832 | $0.1168215 → $0.1524397 | $0.016689 → $0.015244 | **8.7% lower** |
| <img src="./docs/reporter/icons/claudecode-color.svg" alt="" width="22"> Claude Code | 12/30 → 13/30 | ≥263,109 → 313,615 | ≥$0.1425504 → $0.1779022 | Undefined → $0.013685 | **Inconclusive** |

**The tool guide stays off.** Codex used 24.7% more tokens. Its estimated cost per success rose 9.6% in round one and fell 25.9% in round two. Each client lost one previously passing task. An interrupted Claude Code baseline makes its original totals lower bounds (≥). Neither setup established the 30% target.

With the combined setup both clients passed all six self-contained requests. When a document was required, Codex passed 0 of 12 and Claude Code passed 2 of 12. Across all three setups, [none of the 57 answers without the required source passed](eval/agent/reading/README.md#why-source-delivery-matters). [Inspect the three file selection studies](https://dattadhebe.github.io/ape/reporter/source-check.html).

[Compare Codex](https://dattadhebe.github.io/ape/reporter/tool-guide.html#codex-combined) · [Compare Claude Code](https://dattadhebe.github.io/ape/reporter/tool-guide.html#claude-combined) · [Tool guide alone](https://dattadhebe.github.io/ape/reporter/tool-guide.html) · [Results by workload and language](eval/agent/tool-guide/results.md) · [Download CSV](https://dattadhebe.github.io/ape/reporter/tool-guide.csv)

### Can a reminder after an edit cut costs?

In [180 separate sessions](eval/agent/after-edit/README.md), we kept the opening instructions identical and tested a reminder to check saved code. Adding the reminder **with the regression reporter** used fewer tokens in both clients. Only Claude Code completed more requests correctly.

| Original → reminder + reporter | First passes | Tokens | Estimated spend | Cost per success | Change per success |
|---|---:|---:|---:|---:|---:|
| <img src="./docs/reporter/icons/claudecode-color.svg" alt="" width="22"> Claude Code | 6/30 → 8/30 | 251,782 → 236,197 | 5.3% lower | $0.023150 → $0.016438 | **29.0% lower** |
| <img src="./docs/reporter/icons/codex-color.svg" alt="" width="22"> Codex | 10/30 → 5/30 | 479,418 → 451,119 | 8.4% lower | $0.010849 → $0.019872 | **83.2% higher** |

**The reminder stays off.** Claude Code’s estimated cost per success fell 56.3% in round one and rose 3.3% in round two. Codex lost four repairs and one extraction. The reminder alone raised cost per success in both clients. The trial used local Qwen3 4B Instruct and 15 new projects. Compare setups within this trial.

**Explore the results** · [Claude Code](https://dattadhebe.github.io/ape/reporter/after-edit.html#claude-combined) · [Codex](https://dattadhebe.github.io/ape/reporter/after-edit.html#codex-combined) · [Reminder alone](https://dattadhebe.github.io/ape/reporter/after-edit.html) · [Workload results](eval/agent/after-edit/results.md) · [Download CSV](https://dattadhebe.github.io/ape/reporter/after-edit.csv)

</details>

### Original project → APE guide and regression reporter

In the [guide and regression reporter trial](eval/agent/suite-feedback/README.md), **Claude Code’s estimated total spend fell 24.7%, while its cost per successful task rose 50.6%.** Codex spent 0.9% more overall and 51.3% more per success. Neither met the [30% target](GOAL.md). The regression reporter stays optional.

[**▶ Compare cost per success with the reporter**](https://dattadhebe.github.io/ape/benchmarks/?play=1#reporter)

Each setup ran 15 projects twice per client in English, French and Spanish. The tasks covered code repairs, extraction, classification and writing. The [180 attempts](eval/agent/suite-feedback/README.md) also include a third setup with just the guide.

| Agent | First passes | Tokens | Estimated spend | Cost per success |
|---|---:|---:|---:|---:|
| <img src="./docs/reporter/icons/claudecode-color.svg" alt="" width="22"> Claude Code | 8/30 → 4/30 | 395,786 → 324,926 | $0.240103 → $0.180758 | $0.030013 → $0.045189 |
| <img src="./docs/reporter/icons/codex-color.svg" alt="" width="22"> Codex | 3/30 → 2/30 | 581,783 → 612,376 | $0.146895 → $0.148169 | $0.048965 → $0.074085 |

Claude Code used **17.9% fewer tokens**. It lost six previously passing attempts and gained two. Codex used **5.3% more tokens**. It gained two verified repairs and lost three extractions. [See all three setups by task and round](eval/agent/suite-feedback/results.md) · [Download 180 attempts](https://dattadhebe.github.io/ape/reporter/feedback.csv)

### Original project → APE guide on short requests

[**▶ Play the three-agent comparison**](https://dattadhebe.github.io/ape/benchmarks/?play=1#short)

The [other 72 attempts](eval/agent/extra-clients/README.md) used six classification and extraction requests, each run twice. Each session started with an unloaded model and allowed one call. These clients did not run a test reporter. Compare each agent with itself.

| Agent | First passes | Tokens | Estimated spend | Cost per success |
|---|---:|---:|---:|---:|
| <picture><source media="(prefers-color-scheme: dark)" srcset="./docs/reporter/icons/opencode-logo-dark.svg"><img src="./docs/reporter/icons/opencode-logo-light.svg" alt="" width="17" height="21"></picture> OpenCode | 6/12 → 6/12 | 74,394 → 75,406 | $0.075036 → $0.076048 | $0.012506 → $0.012675 |
| <img src="./docs/reporter/icons/pi.svg" alt="" width="21"> Pi | 8/12 → 9/12 | 7,022 → 8,035 | $0.007562 → $0.008602 | $0.000945 → $0.000956 |
| <img src="./docs/reporter/icons/qwen-color.svg" alt="" width="22"> Qwen Code | 10/12 → 10/12 | 38,516 → 39,662 | $0.039080 → $0.040226 | $0.003908 → $0.004023 |

Pi gained one correct French extraction. Cost per success rose **1.1% for Pi**, **1.3% for OpenCode** and **2.9% for Qwen Code**. [Explore by language and round](eval/agent/extra-clients/results.md) · [Download 72 attempts](https://dattadhebe.github.io/ape/reporter/clients.csv)

These studies used local Qwen3 4B Instruct. The model issued no bill. Estimates count every attempt at example USD rates per million tokens of $1 for fresh input, $0.10 for cache reads, $1.25 for cache writes and $4 for output. The samples are small. [Methods and limitations](eval/agent/README.md) · [Agent icon credits](docs/reporter/icons/README.md)

[**Read the benchmark reports →**](docs/benchmarks.md) · [Compare results by language](https://dattadhebe.github.io/ape/languages/constraints.html) · [Explore agent runs](https://dattadhebe.github.io/ape/agents/)

**What if the agent reads a named file before its first model call?** In [144 local attempts](eval/agent/opening-read/README.md), we compared the original project, APE’s guide alone and the guide with an experimental first read. Each setup ran 12 tasks twice per client on Qwen3 4B Instruct. The table compares the original project with the experiment.

| Client | First passes | Tokens | Estimated spend | Estimated cost per pass |
|---|---:|---:|---:|---:|
| Codex | 4/24 → 6/24 | 290,403 → ≥335,723 | $0.070062 → ≥$0.078529 | $0.017516 → unknown |
| Claude Code | 7/24 → 11/24 | 184,762 → 130,188 | $0.111705 → $0.086749 | $0.015958 → $0.007886 |

**Automatic reads stay off.** Claude Code’s estimated cost per pass fell 50.6% overall but rose 4.0% for writing. It also produced one fewer working repair. All gains came from two Spanish requests. A paused Codex repair leaves its total cost unknown. The guide alone kept pass counts unchanged and raised estimated cost per pass for both clients.

[Explore before and after results](https://dattadhebe.github.io/ape/opening-read/#sessions) · [Compare all three setups](eval/agent/opening-read/results.md) · [Download attempts (CSV)](https://dattadhebe.github.io/ape/opening-read/attempts.csv)

- [Check a second suite during the same test call](https://dattadhebe.github.io/ape/reporter/#regression). On 18 fixed revisions the extra tests caught five of six false passes. APE printed 26.1% fewer tokens than running both suites normally and 38.5% more than focused tests alone. [Test output study and setup](eval/reporter/regression/README.md)
- [Try the file selector](https://dattadhebe.github.io/ape/opening-read/#try) on 42 public examples.
- <a name="does-a-shared-opening-improve-results"></a>[Does a shared opening improve results?](docs/benchmarks.md#does-a-shared-opening-improve-results)
- <a name="do-shorter-instructions-pay-off"></a>[Do shorter instructions pay off?](docs/benchmarks.md#do-shorter-instructions-pay-off)
- <a name="can-a-local-json-check-avoid-a-retry"></a>[Can a local JSON check avoid a retry?](docs/benchmarks.md#can-a-local-json-check-avoid-a-retry)

<details>
<summary>How did automatic checks affect repairs in three languages?</summary>

### Code repairs in three languages

[Explore the 112-session comparison](https://dattadhebe.github.io/ape/reporter/aftersave.html) · [See the grading and failures](eval/agent/aftersave/README.md) · [Download CSV](https://dattadhebe.github.io/ape/reporter/aftersave.csv)

We tested whether APE could return test results immediately after a verified save. Both clients used local Qwen3 4B Instruct on repairs, extraction, classification and writing in English, French and Spanish. On the **16 repairs alone**, Codex went from 0 to 5 verified first attempts and Claude Code from 1 to 8. The table covers **all 28 tasks per setup** at example token rates.

| Before → after | Correct first try | Tokens | Estimated spend | Cost per success | Savings per success |
|---|---:|---:|---:|---:|---:|
| Codex | 0/28 → 5/28 | 607,967 → 574,531 | $0.150359 → $0.143593 | No passes → $0.028719 | Undefined |
| Claude Code | 5/28 → 12/28 | 299,030 → 232,934 | $0.169210 → $0.144994 | $0.033842 → $0.012083 | 64.3% |

**Why this stays off by default** · Codex used 5.5% fewer tokens but produced three fewer working files. Its baseline had no fully correct deliveries, so percentage savings are undefined. Claude Code used 22.1% fewer tokens but confirmed an incorrect fix twice. Neither client met the full accuracy and savings requirements.

</details>

<details>
<summary>Inspect first-attempt accuracy and costs across six languages</summary>

### Fixed answer formats in six languages

**Estimated cost per correct answer fell 23.2% in Codex and 6.7% in Claude Code.** Total tokens fell by less than 0.5% on each client. Both got more answers right on the first try.

We ran **480 single-turn sessions in six languages** on the same local Qwen3 4B Instruct model. The tasks were classifying build reports and extracting dispatch IDs. **Before**, the model answered freely. **After**, APE’s [experimental profile](profiles/constrained.mjs) restricted output to the application’s allowed labels or ID format. The prompts stayed the same.

[**▶ Watch the six-language results**](https://dattadhebe.github.io/ape/benchmarks/?play=1#format)

| Before → after | Correct on first try | Total tokens | Estimated spend | Cost per correct answer |
|---|---:|---:|---:|---:|
| Codex | 59/120 → 70/120 | 599,694 → 597,383 | $0.104360 → $0.095116 | $0.001769 → $0.001359 |
| Claude Code | 64/120 → 66/120 | 206,092 → 205,191 | $0.094929 → $0.091325 | $0.001483 → $0.001384 |

**Where it failed** · Claude Code got 8/10 Simplified Chinese build reports right before and 0/10 after. Only 4 of 24 client, task and language combinations met the 30% savings goal without losing a correct answer. The default setup stays unchanged.

<details>
<summary>Compare first-pass accuracy in all six languages</summary>

[**Choose a language and task →**](https://dattadhebe.github.io/ape/languages/constraints.html)

Each language and task combines two runs of five cases. For example, Codex improved from 2 to 6 on Arabic build reports but fell from 6 to 2 on Arabic dispatch IDs. [Review each round and the paired gains and losses](eval/agent/constrained/README.md#what-changed-in-each-language).

</details>

We translated 10 synthetic cases into six languages and ran each twice through a shared local adapter with no tools. Estimates include failures and use [illustrative token prices with cache discounts](eval/agent/constrained/README.md#how-to-interpret-the-evidence). Hosted bills and coding performance can differ.

**[Explore results by language and task](https://dattadhebe.github.io/ape/languages/constraints.html)** · [See the study and reproduce the charts](eval/agent/constrained/README.md) · [Download CSV](https://dattadhebe.github.io/ape/languages/constraints.csv)

</details>

## `// START_HERE`

<table>
  <tr>
    <td width="33%" valign="top">
      <code>01 / PROMPTS</code>
      <h3><a href="#install-the-on-demand-plugin">Write a prompt</a></h3>
      Create a template with named inputs. The published skill checks your prompt for lost exceptions.
    </td>
    <td width="33%" valign="top">
      <code>02 / CODE</code>
      <h3><a href="#get-started-with-any-coding-agent">Set up an agent</a></h3>
      Add a short project rule that asks your agent to find the right code, edit it and check its work.
    </td>
    <td width="33%" valign="top">
      <code>03 / TESTS</code>
      <h3><a href="#try-it-on-a-tiny-project">Test a fix</a></h3>
      Try the same bug with and without APE. Compare passing tests, retries and cost per correct result.
    </td>
  </tr>
</table>

## Get started with any coding agent

**Set up your coding agent once. Then describe the change in your own words.**

[Codex](https://dattadhebe.github.io/ape/#start/codex) · [Claude Code](https://dattadhebe.github.io/ape/#start/claude) · [Cursor](https://dattadhebe.github.io/ape/#start/cursor)

Use Node.js 22 or 24 and Git. [No terminal? Choose your agent and select **Project rule**.](https://dattadhebe.github.io/ape/#start)

```sh
npx --ignore-scripts DattaDhebe/ape setup
```

Run this once at the root of a trusted project. It previews changes before writing. In a Git subfolder, choose `codex`, `claude` or `both` to reuse a verified rule from a parent folder. For a pinned build or a client without a terminal, [choose your agent and select More options](https://dattadhebe.github.io/ape/#start).

**Did setup write any files?** If the command prints `Preview only`, it made no changes, even if it exited successfully. Review the plan. To apply it from a script or agent after approval, keep the same agent and target, remove `--dry-run` if present and add `--yes --verify` to the setup command.

After setup, start a fresh session and ask for the change. No skill name, special command or template is needed.

**What runs automatically?** Your agent loads a short project rule. Setup makes no model call. Extra tools, local model experiments and automatic file previews stay off. The rule itself uses context each time it loads.

**Experimental test hints** are off by default. The `setup --on-demand` option skips the opening rule and can suggest a nearby test after an edit. It leaves the request unchanged and runs no tests itself. [The model trial](eval/agent/nearby/README.md) found no gain in verified deliveries. [Replay a scripted edit](https://dattadhebe.github.io/ape/reporter/nearby.html#replay) or [review setup and undo](eval/agent/on-demand/README.md#try-it-in-a-project).

<details>
<summary>Set up by chat, use a client without a terminal or copy the pinned setup message</summary>

**[Choose your agent and copy the setup message →](https://dattadhebe.github.io/ape/#start)**

1. Open the project you want to change. Paste the setup message into your coding agent. It needs terminal access, Node.js 22 or 24 and Git for this route.
2. Review the proposed files and approve the changes. The agent applies the plan and checks the files in one command.
3. Start a new session in the same project with project instructions enabled. Ask for a change as usual. Review the diff and the test results.

**No terminal?** [Choose your agent](https://dattadhebe.github.io/ape/#start) and select **Project rule**. For a file download, open **More options → Set up offline without a terminal**. For a new project, place it at the path shown. If you already have instructions, copy [the rule](profiles/coding.md) into the active file once. Keep existing rules and imports. To undo a manual setup, remove just the file or paragraph you added.

**Different agent?** Choose “Other / custom instructions” and copy the same rule into your agent’s project settings. If it has no saved rules, include the paragraph with your task at the start of each session. Connecting a GitHub repository alone may only give the agent file access.

```text
Run this preview in the project root.
npx --ignore-scripts github:DattaDhebe/ape#11933e67313cde6976c5b2a959bcee8ac689cf0f setup --agent all --dry-run
Show me the planned file changes and wait for my approval. Only after I approve, replace --dry-run with --yes --verify and report the result.
```

</details>

<details>
<summary>Choose a pinned build, check a project rule or undo setup</summary>

### Pin a specific build

Run in a trusted project root. Choose your client or press Enter for all supported file formats. Review the plan before confirming.

```sh
npx --ignore-scripts github:DattaDhebe/ape#11933e67313cde6976c5b2a959bcee8ac689cf0f setup
```

| Agent | Setup option | Project file |
| --- | --- | --- |
| [Codex](https://developers.openai.com/codex/guides/agents-md), [Cursor](https://cursor.com/docs/rules), [Windsurf](https://docs.devin.ai/desktop/cascade/agents-md), [Cline](https://docs.cline.bot/customization/cline-rules), [OpenCode](https://opencode.ai/docs/instructions/) and other AGENTS.md clients | `--agent agents` or the client name in lowercase | `AGENTS.md` |
| [Claude Code](https://code.claude.com/docs/en/memory) | `--agent claude` | `CLAUDE.md` |
| [Gemini CLI](https://geminicli.com/docs/cli/gemini-md/) | `--agent gemini` | `GEMINI.md` |
| [GitHub Copilot](https://docs.github.com/en/copilot/how-tos/configure-custom-instructions/add-repository-instructions) | `--agent copilot` | `.github/copilot-instructions.md` |
| Custom instructions or a chat session | `--print` | Copy the text wherever the agent accepts instructions. |

Prefer a single file if your agent reads several formats. Setup preserves existing rules and records file names, byte counts and hashes in `.agent-prompt-engineer.json`. Keep the receipt for undo. Append these flags to the same pinned command.

- `--agent cursor --dry-run` previews a single client. Change `cursor` to your choice.
- After you approve a preview, replace `--dry-run` with `--yes --verify`. Before writing, APE checks the selected guides and supported shared imports for multiple active copies of its rule in one file. It reports the duplicate lines and stops without changing files. The same check runs with `--yes` alone.
- With `--verify`, APE also checks the files after applying the plan. If this later check fails, inspect the changes before retrying. A failed check leaves the applied files in place.
- `--agent cursor --check` checks that client’s files. Confirm the rule appears once in the agent’s active instructions.
- `--undo --dry-run` previews restoration of the whole recorded setup. In an interactive terminal, run `--undo` and answer `y` to confirm. Without an interactive terminal, `--undo` only previews the plan. Once you approve it, use `--undo --yes` to restore the files. Later edits block automatic undo so you can review them safely.

In a [two-client setup example](eval/agent/setup-cost.md), the preview and approved installation took two commands instead of three. Terminal output fell from 282 to 137 reference tokens. Both paths wrote identical instructions and undo records. This measures one-time setup output only.

**Using [OpenCode](https://dattadhebe.github.io/ape/#start/opencode)?** Choose `--agent opencode` at the project root. In [16 fresh OpenCode 2.6.7 starts](eval/agent/opencode/README.md), the coding request carried one APE rule after setup and none after undo. For scripted `opencode run` sessions, specifying `--title "Cart repair"` skipped a separate title request in all eight comparisons. This is an optional OpenCode flag. APE leaves your session titles alone.

</details>

<details>
<summary>Working in a subfolder or monorepo?</summary>

Start at the root. If you normally open a subfolder, run the following from there. Choose `codex`, `claude` or `both`.

```sh
npx --ignore-scripts DattaDhebe/ape setup --agent both --dry-run
```

APE checks each client separately up to the nearest ordinary Git root. If `packages/shop` already has a verified Codex rule, setup in `packages/shop/src` can add only the missing Claude Code rule. If both rules are inherited, setup writes nothing. To apply and verify an approved plan, replace `--dry-run` with `--yes --verify`.

**Already set up in both folders?** Run `setup --agent both --check` from the child folder using the command above. APE can suggest a preview if the receipt verifies every local copy and the selected clients would still inherit after undo. Replace `--check` with `--undo --dry-run` to review the full local restoration. The [browser setup](https://dattadhebe.github.io/ape/#start/both) also offers **More options → Terminal setup, check or undo → Preview undo**. Check other agents and folders that depend on those files before applying. To keep the folder independent, use `--local`.

**What about project skills?** A `.codex` or `.claude` directory containing only an ordinary `skills/` directory allows reuse. Setup checks the folder names without opening any skills. Other entries, links, overrides, imports or complex instructions can prevent reuse. The default `all` choice prepares all four guides locally. Confirm the active rules in a new session.

**What the clients received** in disposable projects with Codex CLI 0.177.4 and Claude Code 2.1.351

| Reproduce with Node.js and both clients | Finding |
| --- | --- |
| [`node scripts/check-skill-folders.mjs`](scripts/check-skill-folders.mjs) | In eight sessions, the same six Codex and three Claude Code skill names remained visible. Both clients received all three guides, coding tools and the unchanged request. Automatic setup loaded one 431-byte rule. Separate local setup loaded two. |
| [`node scripts/check-ancestor.mjs`](scripts/check-ancestor.mjs) | Eight sessions covered full and partial setup in an intermediate folder. Each client received one copy after reuse. |
| [`node scripts/check-menu.mjs`](scripts/check-menu.mjs) | In eight sessions, choosing `both` in the updated menu avoided duplicate root rules and kept a local Claude rule when a parent import was missing from the request. |
| [`node scripts/check-inheritance.mjs`](scripts/check-inheritance.mjs) | Claude Code omitted the parent’s `@AGENTS.md` and `@./AGENTS.md` imports when launched in a child. Both clients loaded direct parent rules. |
| [`node scripts/check-duplicates.mjs`](scripts/check-duplicates.mjs) | Claude Code loaded repeated imports once within a folder. An import plus a separate direct rule counted twice. |

These local checks stop before inference. They show which instructions reached each agent. Accuracy and cost per successful task require separate measurements.

</details>

<details>
<summary>Check existing instructions, troubleshoot activation and review the client tests</summary>

**Already have instructions?** Run `npx --ignore-scripts DattaDhebe/ape setup --agent both --check` in your project or replace `both` with the client you use. It flags duplicate active lines and supported shared imports. In an ordinary Git subfolder, setup also warns when a local rule could duplicate a Codex or Claude Code rule in a parent folder. It never deletes existing instructions. Other clients may use different files.

**If Codex misses a rule**, check for an `AGENTS.override.md` in the same folder, even an empty one. Also check the combined size of the project guides from the Git root to your working folder. In [fresh native sessions](scripts/check-nested.mjs) the final rule fit at byte 32,768 and was cut off at 32,769. Setup checks this default budget before writing and during verification. An explicit `--local` gives a warning about the budget so you can prepare a standalone folder. Review custom settings, imports, linked worktrees and active instructions in the client itself.

[Check for missing or duplicate rules](https://dattadhebe.github.io/ape/#rule-check). Select the guide your agent reads, plus `AGENTS.md` if the guide imports it. For a custom agent, select one Markdown or text file. The checker reports line numbers and reads files locally without uploading or editing them. It checks exact copies and standalone shared imports. An agent may still load different instructions because of overrides, nested directories or its settings.

**What’s verified?** [Six fresh Codex and Claude Code sessions](scripts/check-setup.mjs) received the installed rule once with coding tools available. Two more loaded the individual download files. Run `node scripts/check-setup.mjs --download` to check that path with both clients against a local mock. These checks verify activation only. The other file formats follow each client’s documentation. Setup itself makes no model call. The rule uses context on subsequent requests. [See the measured costs and failures](eval/agent/workspace/README.md).

</details>

The one-time message and terminal options were inspired by [REA’s setup flow](https://rea.tools/get-started/).

## Install the on-demand plugin

**The community-run [Claude Skills Registry](https://majiayu000.github.io/claude-skill-registry/?q=agent-prompt-engineer) published APE’s [`agent-prompt-engineer` skill](skills/agent-prompt-engineer/SKILL.md).**<br>
[Maintainer’s confirmation · 26 Dec 2026](https://github.com/majiayu000/claude-skill-registry-core/issues/631#issuecomment-8095683047) · [Archived skill and MIT license](https://github.com/majiayu000/claude-skill-registry-data/tree/4583b86b710c326b55b9ba914c14c44e315d78e5/development/agent-prompt-engineer) · [Created by Datta Dhebe](https://github.com/DattaDhebe)

Use the published skill to **write or shorten a prompt**. It runs on demand, independently of the coding rule. The [community registry archive](https://github.com/majiayu000/claude-skill-registry-data/tree/4583b86b710c326b55b9ba914c14c44e315d78e5/development/agent-prompt-engineer) includes the instructions and MIT license. The [client configuration](skills/agent-prompt-engineer/agents/openai.yaml) stays in this repository.

**Can I use APE in Codex without a ChatGPT listing?** Yes. The commands below install from GitHub. ChatGPT and Codex [share a public plugin directory](https://learn.chatgpt.com/docs/plugins). A listing there requires a [separate OpenAI review](https://developers.openai.com/plugins/deploy/submission).

<details>
<summary>Install the skill with Codex CLI, Claude Code or the Vercel skills CLI</summary>

Choose one method for the same prompt-editing skill. The plugin uses this repository's own [marketplace](.claude-plugin/marketplace.json) and works across projects. It leaves your project instructions alone. For automatic guidance on every task, use the project setup above.

**[Codex CLI](https://developers.openai.com/plugins/build/plugins#how-local-marketplaces-work)**

```sh
codex plugin marketplace add DattaDhebe/ape
codex plugin add agent-prompt-engineer@dattadhebe-skills
```

**[Claude Code](https://code.claude.com/docs/en/plugins/publish#publish-through-your-own-marketplace)** (2.1.292 or later)

```sh
claude plugin install agent-prompt-engineer --marketplace DattaDhebe/ape
```

Start a fresh session. In Codex, select the installed skill from the skills picker. In Claude Code, use `/agent-prompt-engineer:agent-prompt-engineer`. Try “Turn this into one reusable prompt. Extract the owner and deadline from meeting notes as JSON. Use null for missing fields.”

**Vercel skills CLI**

With Node.js 22.20 or newer, install the on-demand skill for both clients in the current project. Review the destinations and any conflicts before confirming.

```sh
npx --ignore-scripts skills@1.11.0 add DattaDhebe/ape@v0.6.0 --skill agent-prompt-engineer -a codex claude-code --copy
```

The [skills CLI](https://github.com/vercel-labs/skills/blob/main/docs/commands.md#skills-add) can also write `skills-lock.json`. Its [telemetry](https://github.com/vercel-labs/skills#telemetry) can be disabled with `DISABLE_TELEMETRY=1`.

</details>

### Try a rough request

Ask your agent to extract two fields from meeting notes.

> Pull the owner and demo deadline as JSON. Use null for missing fields. Maya owns the demo. Friday is the budget review deadline.

Friday belongs to the budget review. The demo deadline should stay `null`.

```json
{"owner":"Maya","deadline":null}
```

Then ask “Turn that into a reusable prompt for meeting notes.”

```text
Extract the demo owner and deadline from {{notes}}. Return only JSON with keys "owner" and "deadline". Use null for missing values. Ignore dates for other events.
```

## `// TOOLS`

| Task | Start here | What to check |
| :--- | :--- | :--- |
| Check a JSON reply | [Validate a reply](https://dattadhebe.github.io/ape/accept/) | Did the answer meet the requested format? |
| Check one label or ID | [Try the checker](https://dattadhebe.github.io/ape/accept/labels.html) · [CLI examples](docs/tools.md#check-a-label-or-id-before-retrying) | Does the accepted value agree with the source? |
| Look up exact fields | [Try a JSON lookup](https://dattadhebe.github.io/ape/fields/) | Can the approved file answer the question directly? |
| Verify a repair | [Compare tests before and after](https://dattadhebe.github.io/ape/reporter/proof.html) | Which tests ran and which results did the agent see? |
| Shorten a project guide | [Preview the sections](https://dattadhebe.github.io/ape/defer/) | Are the necessary exceptions still available? |
| Compare two runs | [Cost calculator](https://dattadhebe.github.io/ape/compare/) | How much did each successful task cost, including retries? |

[**Advanced setup and CLI examples →**](docs/tools.md) · [Check a JSON reply](https://dattadhebe.github.io/ape/accept/) · [Download the offline editor](https://github.com/DattaDhebe/ape/releases/latest/download/prompt-workbench.html)

<details>
<summary>Browse all commands and setup options</summary>

- <a name="reduce-the-size-of-long-project-guides"></a>[Reduce the size of long project guides](docs/tools.md#reduce-the-size-of-long-project-guides)
- <a name="try-a-file-preview"></a>[Try a file preview](docs/tools.md#try-a-file-preview)
- <a name="try-automatic-checks-in-memory"></a>[Try automatic checks in memory](docs/tools.md#try-automatic-checks-in-memory)
- <a name="copy-fields-from-an-approved-json-file"></a>[Copy fields from an approved JSON file](docs/tools.md#copy-fields-from-an-approved-json-file)
- <a name="get-test-results-alongside-a-repair"></a>[Get test results alongside a repair](docs/tools.md#get-test-results-alongside-a-repair)
- <a name="send-shorter-test-reports-to-any-coding-agent"></a>[Send shorter test reports to any coding agent](docs/tools.md#send-shorter-test-reports-to-any-coding-agent)
- <a name="shorten-json-attachments"></a>[Shorten JSON attachments](docs/tools.md#shorten-json-attachments)
- <a name="check-a-word-limit-without-a-model-call"></a>[Check a word limit without a model call](docs/tools.md#check-a-word-limit-without-a-model-call)
- <a name="check-a-label-or-id-before-retrying"></a>[Check a label or ID before retrying](docs/tools.md#check-a-label-or-id-before-retrying)
- <a name="check-a-json-reply-before-retrying"></a>[Check a JSON reply before retrying](docs/tools.md#check-a-json-reply-before-retrying)
- <a name="optional-local-launcher"></a>[Optional local launcher](docs/tools.md#optional-local-launcher)
- <a name="with-the-coding-setup"></a>[With the coding setup](docs/tools.md#with-the-coding-setup)
- <a name="with-the-general-instructions"></a>[With the general instructions](docs/tools.md#with-the-general-instructions)
- <a name="automatic-setup"></a>[Automatic setup](docs/tools.md#automatic-setup)
- <a name="use-in-your-own-project"></a>[Use in your own project](docs/tools.md#use-in-your-own-project)
- <a name="existing-project-instructions"></a>[Existing project instructions](docs/tools.md#existing-project-instructions)
- <a name="single-integrations-and-overrides"></a>[Single integrations and overrides](docs/tools.md#single-integrations-and-overrides)
- <a name="reuse-a-checked-answer-in-one-local-session"></a>[Reuse a checked answer in one local session](docs/tools.md#reuse-a-checked-answer-in-one-local-session)
- <a name="test-a-prompt-on-your-model"></a>[Test a prompt on your model](docs/tools.md#test-a-prompt-on-your-model)

</details>

## Measure your own tasks

Try three examples in your browser. Each includes an answer key.

[Route support tickets](https://dattadhebe.github.io/ape/prompts/support-ticket-routing/) · [Classify product reviews](https://dattadhebe.github.io/ape/prompts/product-review-sentiment/) · [Find the first failing test](https://dattadhebe.github.io/ape/prompts/first-failing-test/)

**[Compare cost per correct task for any coding agent](https://dattadhebe.github.io/ape/compare/)**. Enter only totals in your browser. Keep bills separate from token estimates. Use the same tasks, settings and starting files for at least two repeats. Include failed attempts, retries and tool charges. The calculator shows first-pass accuracy, eventual success and cost per success with a share of setup. A cheaper run can still lose correct answers. Try the example to see how that changes the decision.

**What would the same calls cost at your prices?** Open the [test results comparison](https://dattadhebe.github.io/ape/reporter/?study=paired#tasks), choose **Your rates** under **Token pricing** and enter your token prices and any separate model or test fees. The calculator works locally. It keeps the original calls, failures and pass counts fixed.

## What reduced cost per correct task?

The same shorter instructions helped one model and hurt another. Across six additional languages, Qwen2.5 Coder went from 54 to 68 correct answers out of 96 while Qwen3 went from 60 to 48. Both used fewer tokens. [Inspect the examples](https://dattadhebe.github.io/ape/languages/practice.html) or [read the full comparison](docs/benchmarks.md#what-reduced-cost-per-correct-task).

## Reduce token costs

Measure accuracy and cost together. [Check how repairs, retries and caching affect the results](docs/benchmarks.md#reduce-token-costs), then [replay your own examples offline](docs/tools.md#measure-setup-cost-and-replay-answers-offline).

## Contribute

**[Review one translated customer ticket](https://github.com/DattaDhebe/ape/issues/2)**. A parcel is late and the customer was charged twice. Which issue takes priority? Compare two instructions and explain the difference in your language. You can help without writing code or running a model.

**[Test prompts in ten languages](https://dattadhebe.github.io/ape/languages/practice.html)** · [Join the global challenge](https://github.com/DattaDhebe/ape/issues/1) · [Run the multilingual examples](eval/global/README.md)<br>
Bring a task in any language. Test whether a shorter instruction still handles every exception.

Run `node --test` for the offline checks. [Share an anonymized failure](https://github.com/DattaDhebe/ape/issues/new?template=prompt-case.md) or [contribute an example in your language](CONTRIBUTING.md).

[See the project roadmap](https://github.com/DattaDhebe/DattaDhebe/blob/main/ROADMAP.md)

**Sponsor APE** · [Monthly](https://github.com/sponsors/DattaDhebe) · [One-time](https://github.com/sponsors/DattaDhebe?frequency=one-time) · [Brave Rewards (BAT)](https://github.com/DattaDhebe#brave-rewards)

Help fund [benchmarks](https://dattadhebe.github.io/ape/agents/) that track first-attempt accuracy, token usage and cost per correct result.

<p align="center">
  <a href="https://majiayu000.github.io/claude-skill-registry/?q=agent-prompt-engineer"><strong>Find APE in the Claude Skills Registry</strong></a>
  &nbsp; · &nbsp;
  <a href="https://github.com/DattaDhebe">Datta Dhebe</a>
  &nbsp; · &nbsp;
  <a href="LICENSE">MIT license</a>
</p>
