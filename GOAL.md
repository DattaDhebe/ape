# Reduce the cost of correctly completed agent tasks

Make prompt engineering automatic for anyone using a coding agent. Set up a project once, then describe the change in ordinary language. The agent should find the relevant code, preserve constraints, implement the change and check the result without asking the user to write a prompt template or invoke a skill.

Support every coding agent through its native project rules or the same short, portable instruction. Where a client cannot persist instructions, offer a one-session copy. Keep setup local, reviewable and reversible. No extra model call should be needed to interpret the request.

Make this work across human languages, writing systems and programming languages. Preserve the requested language, locale, names, identifiers, units and exceptions. In [multilingual comparisons](eval/global/README.md), report each language, model, agent and workload separately so an overall gain cannot hide local regressions.

**Target a 30% reduction in cost per successful task, with 50% as the stretch goal.** Match or improve first-attempt accuracy for each supported agent and workload. These are targets. The [existing measurements](eval/README.md) cover narrower tasks and do not establish an end-to-end saving.

## Current status

**The overall goal remains open as of 29 December 2026.** [Project setup](README.md#get-started-with-any-coding-agent) installs a short rule that the agent loads in a fresh session. Users can ask for the change in ordinary language. Setup needs no model call. The rule uses input tokens whenever the client includes it.

Applications can opt into the [local label and ID checker](docs/tools.md#check-a-label-or-id-before-retrying) when they know the required format. In a [six-language replay](eval/agent/labels/README.md), stripping Markdown recovered no correct answers and 31 wrong values passed the format check. Keep factual verification separate. Neither the checker nor the following experiments runs automatically after ordinary setup.

### Latest matched comparisons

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

1. Measure whether stable project context reduces fresh input charges without removing rules, tool results or evidence the agent needs.
2. Test how to catch wrong but well-formed answers using independent source evidence. Count the extra checks and any fallback work. Use new multilingual cases.
3. Retest promising changes on held-out repairs with executable tests and open-ended work with blinded review before making broader claims.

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
