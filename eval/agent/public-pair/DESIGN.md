# Two examples before a repair

## Question

Can two small, preapproved examples on the first complete source read help an agent save working code and reduce total cost per verified repair? A previous [matched trial](../observed-failure/results.md) found that 12 of 18 unsuccessful manual sessions ended with saved code that failed independent tests. All 12 manual attempts on the three final-test-only projects made an edit before testing. A later check cannot improve that first edit.

## Intervention

Freeze this design before inspecting any new tasks. Keep the same native roles, project rules, reasoning, tools, model, ordinary requests, cache setup and test runner. Only the provider input after a complete read can differ. Both setups require the same manual test tool for any credited verification.

- **Manual** returns the source unchanged.
- **Pair** retains the entire source. On the first full read of the authorized target, append two previously approved input and expected output examples as data in their registered order. No new tool, model call, test execution, generated patch, example ranking or test claim. Do not use the user text to infer permission. Preserve this single attachment when replaying the same history for later model calls. Include all repeated input in usage.
- Require a successful full read of the exact registered revision. Skip if there was an earlier manual check or write request, an ambiguous batch, partial read, unsupported data or absent permission. Retain unchanged requests in the comparison. Provider input is local. The original client and the files receive no extra instructions.

## Evaluation

Three authors independently create four novel synthetic JavaScript bug fixes each in English, French and Spanish. Every project includes two focused public examples, three other public regression cases and eight withheld cases. Each original must fail exactly one focused and one regression case plus at least one withheld case. All reference fixes must pass all 13, preserving inputs. No reference or withheld case is made available to the client, host decision or tool server. Do not tune prompts or selection on these tasks.

Freeze twelve projects in numeric order. Odd IDs require observing a failing project suite before the first edit and all require a passing suite after the final save. The host has independent permission to show the focused pair except in projects 01, 05 and 09, one per language. Withhold permission there regardless of the request or test results. Do not replace a project if examples cannot be shown. Check at least two eligible registrations in each language and the disabled paths before starting model calls.

Each setup runs all twelve projects in Codex and Claude Code twice (96 sessions). Each session gets one attempt of up to eight model calls, including any corrections. Reverse client, setup and task order for round two. Start each twelve-project block with an empty model cache. Require matched opening inputs, approved tools and fixed model versions. Stop and preserve all starts on an unexpected failure. Missing usage prevents affected cost comparisons. No replacement attempts.

Score changed, independently working files separately from verified task delivery. Verification also requires normal completion and receipt of all required test reports by the model. No credit for examples as test results. Report all paired losses and gains, including unchanged inputs, by agent, round, language and required test timing.

As in the [previous study](../observed-failure/plan.json), at 200 expected uses count local setup once and every actual provider input, output, cache operation, tool charge and failure. Use the same rates and full input sensitivity check. All pricing is estimated. A zero-success unit cost is undefined. Require an attachment to reach the model before a write, at least 30% lower estimated cost per verified repair at both prices overall and in each round, and no lost verified or working repairs. Flag price or direction reversals and inconsistent rounds. Keep this experiment out of ordinary setup.
