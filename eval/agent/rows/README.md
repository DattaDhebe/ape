# Do smaller JSON attachments reduce cost per correct task?

**Neither agent met the 30% goal.** The [reversible filter](../../../docs/rows/codec.mjs) reduced the attachments by 47.8% in bytes. Total input to the opening model calls fell 6.0% in Codex and 12.8% in Claude Code. Follow-up calls, answer quality and caching determined the final cost. Keep the original data by default.

[Try a local file and inspect the results](https://dattadhebe.github.io/ape/rows/) · [Frozen plan](plan.json) · [Anonymous evidence](evidence.json) · [Optional host integration](../../../README.md#shorten-json-attachments)

## What changed

Each user asked an ordinary question. The host already supplied one separate JSON attachment. Both setups sent the same question, delimiter, project rules and tools. The candidate listed shared field names once and included the values in order. It verified an exact byte round trip before use. Four nested attachments stayed unchanged. The adapter never selected a task by its wording. This experiment covers hosts that supply data to an agent. It does not measure installing the project rule by itself.

| Input format | Attachments | Records | Original bytes | Minified bytes | APE bytes |
| --- | ---: | ---: | ---: | ---: | ---: |
| Two spaces, flat | 8 | 180 | 21,578 | 15,402 | 7,049 |
| Minified, flat | 4 | 87 | 7,412 | 7,412 | 3,996 |
| Nested control | 4 | 77 | 8,567 | 8,567 | 8,567 |
| All | 16 | 344 | 37,557 | 31,381 | 19,612 |

Minification alone would remove 16.4% of the original bytes. We calculated that size locally. We measured model calls for the original and APE attachments. For indented files we cannot separate the effects of removing whitespace and listing keys once. Restoring the text exactly does not guarantee that a model reads the correct column.

## Estimated cost per correct task

Each row compares the original attachment → APE on the same four projects, twice per setup. Each task had one session including any tool turns and internal retries. First and eventual pass counts are identical. Prices are illustrative US dollars. A negative saving means the cost increased. A zero pass count leaves cost per success undefined.

| Agent | Task | Attempts per setup | First passes | Cost per pass, discounted | Savings, discounted | Savings, full input |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Codex | repairs | 8 | 0 → 0 | undefined → undefined | undefined | undefined |
| Codex | extraction | 8 | 2 → 2 | $0.009444 → $0.008972 | 5.0% | 1.7% |
| Codex | classification | 8 | 2 → 2 | $0.008907 → $0.007266 | 18.4% | 6.4% |
| Codex | writing | 8 | 1 → 0 | $0.018249 → undefined | undefined | undefined |
| Claude Code | repairs | 8 | 1 → 1 | $0.091206 → $0.098941 | −8.5% | −20.4% |
| Claude Code | extraction | 8 | 0 → 0 | undefined → undefined | undefined | undefined |
| Claude Code | classification | 8 | 4 → 4 | $0.005978 → $0.005085 | 14.9% | 14.8% |
| Claude Code | writing | 8 | 2 → 2 | $0.013506 → $0.011565 | 14.4% | 14.3% |

- **Repairs** required a saved file that passed ten executable tests and a received passing test result after the last save. Codex saved 3 → 2 working files, but no session met all requirements. Claude Code saved 2 → 2 working files. Its model calls rose from 43 to 54 and test runs from 9 to 13. Four compact sessions reached the eight-call limit, compared with zero original sessions. All four count as failures. The only Claude Code repair pass in each setup came from an unchanged control.
- **Extraction** had four correct replies out of 32, all from the unchanged Codex control. A stricter local check confirmed all four. In a separate diagnostic, removing one Markdown fence recovered zero additional correct values. Six Claude Code replies matched the field types immediately or after removing a fence but contained incorrect values. The original grades stand.
- **Classification** had the largest pooled estimated saving, 18.4% in Codex. Two correct labels in each setup came from one project. Claude Code passed four of eight attempts in both setups. Neither agent reached the target.
- **Writing** fell from one pass to zero in Codex. Both Claude Code passes per setup came from the unchanged control. All three independent blinded AI reviewers agreed on every criterion for all 16 distinct responses. The panel saw the original question, original data, rubric and reply. It had no client or setup labels.

### Repeat variation

Each repeat contains four attempts per setup per row. Savings show discounted cache reads / full input prices. A missing cost or a different decision between repeats makes the comparison inconclusive. Claude Code repairs had no successful sessions in the second repeat.

| Agent | Task | R1 passes | R1 savings | R2 passes | R2 savings |
| --- | --- | ---: | ---: | ---: | ---: |
| Codex | repairs | 0 → 0 | undefined / undefined | 0 → 0 | undefined / undefined |
| Codex | extraction | 1 → 1 | 5.0% / 1.7% | 1 → 1 | 5.0% / 1.7% |
| Codex | classification | 1 → 1 | 25.1% / 6.4% | 1 → 1 | 14.6% / 6.4% |
| Codex | writing | 0 → 0 | undefined / undefined | 1 → 0 | undefined / undefined |
| Claude Code | repairs | 1 → 1 | −11.9% / −25.0% | 0 → 0 | undefined / undefined |
| Claude Code | extraction | 0 → 0 | undefined / undefined | 0 → 0 | undefined / undefined |
| Claude Code | classification | 2 → 2 | 14.9% / 14.8% | 2 → 2 | 14.9% / 14.8% |
| Claude Code | writing | 1 → 1 | 14.4% / 14.3% | 1 → 1 | 14.4% / 14.3% |

### Did the agent succeed on the changed attachments?

Cells show first passes and total initial input tokens in parentheses, original → APE. Token counts include the client instructions and other context in each opening call. Indented data appeared in projects 01 and 03, minified data in 02 and the unchanged nested control in 04. Each group contains different tasks, so comparing formats directly would confound task difficulty.

| Agent | Task | Indented | Minified | Nested control |
| --- | --- | --- | --- | --- |
| Codex | repairs | 0 → 0 of 4 (24,658 → 22,596) | 0 → 0 of 2 (11,294 → 11,116) | 0 → 0 of 2 (11,956 → 11,956) |
| Codex | extraction | 0 → 0 of 4 (26,110 → 22,960) | 0 → 0 of 2 (12,176 → 11,582) | 2 → 2 of 2 (11,768 → 11,768) |
| Codex | classification | 2 → 2 of 4 (25,562 → 22,674) | 0 → 0 of 2 (11,680 → 11,254) | 0 → 0 of 2 (11,676 → 11,676) |
| Codex | writing | 1 → 0 of 4 (24,618 → 22,516) | 0 → 0 of 2 (11,892 → 11,512) | 0 → 0 of 2 (12,340 → 12,340) |
| Claude Code | repairs | 0 → 0 of 4 (11,682 → 9,620) | 0 → 0 of 2 (4,806 → 4,628) | 1 → 1 of 2 (5,470 → 5,470) |
| Claude Code | extraction | 0 → 0 of 4 (13,126 → 9,976) | 0 → 0 of 2 (5,686 → 5,092) | 0 → 0 of 2 (5,282 → 5,282) |
| Claude Code | classification | 2 → 2 of 4 (12,584 → 9,696) | 2 → 2 of 2 (5,192 → 4,766) | 0 → 0 of 2 (5,190 → 5,190) |
| Claude Code | writing | 0 → 0 of 4 (11,644 → 9,542) | 0 → 0 of 2 (5,404 → 5,024) | 2 → 2 of 2 (5,848 → 5,848) |

### How much did one project matter?

We removed one project at a time from both setups and repeats within each workload, then recalculated savings at discounted / full input rates. These descriptive checks keep the charges and cache history of the retained attempts. They do not simulate a fresh run or change the planned decision.

| Agent | Task | Omit 01 | Omit 02 | Omit 03 | Omit 04 |
| --- | --- | ---: | ---: | ---: | ---: |
| Codex | repairs | undefined / undefined | undefined / undefined | undefined / undefined | undefined / undefined |
| Codex | extraction | 0.2% / 0.1% | 19.0% / 6.1% | −5.5% / −1.7% | undefined / undefined |
| Codex | classification | 17.4% / 6.6% | 16.8% / 6.2% | undefined / undefined | 30.3% / 8.4% |
| Codex | writing | undefined / undefined | undefined / undefined | undefined / undefined | undefined / undefined |
| Claude Code | repairs | −11.3% / −24.1% | −15.5% / −26.2% | 3.5% / −6.6% | undefined / undefined |
| Claude Code | extraction | undefined / undefined | undefined / undefined | undefined / undefined | undefined / undefined |
| Claude Code | classification | 11.3% / 11.2% | 16.8% / 16.7% | 11.5% / 11.5% | 19.9% / 19.7% |
| Claude Code | writing | 14.2% / 14.1% | 12.2% / 12.1% | 12.2% / 12.2% | undefined / undefined |

Omitting the nested control puts estimated Codex classification savings at 30.3% with discounts and 8.4% at full input prices. Omitting project 03 leaves no successful classifications in Codex. This is too little evidence to recommend a default.

## Method and scope

- We [froze the cases and scoring before collection](https://github.com/DattaDhebe/ape/commit/8be17e801b62683294b1bc9f45b290656251bc7b). The [repairs](repairs.json), [exact-answer tasks](exact.json) and [writing tasks](writing.json) are synthetic and held out from tuning. The four repairs each have two public and eight hidden checks including input preservation. Every original failed the first case, every reference passed all ten. Extraction requires exact parsed JSON equality. Classification requires one exact label apart from surrounding whitespace. Writing requires majority agreement on each of four criteria.
- Codex CLI 0.177.4 and Claude Code 2.1.351 used the same Qwen3 4B Instruct model on local Ollama 0.40.22 and Node 24.22.3. Temperature was zero, context 24,576 tokens and the per-call output cap 2,048. Each session had a fresh client home, disposable Git project, five restricted project tools and full on-demand reports. Both clients passed separate activation probes for eligible and unchanged data.
- Each setup went first once per client. The second repeat reversed the task order. Each block of 16 sessions began with a cold server and one model slot. We matched all 64 pairs of initial requests after restoring the attachment in a private comparison copy and ignoring session identifiers and client metadata. We priced the actual messages. Cache conditions started alike. Subsequent usage could differ.
- All 287 model calls had verified usage. Rates per million tokens were $1 for fresh input, $0.10 for cache reads, $1.25 for cache writes and $4 for output. There were no cache writes. The full-input comparison prices all input at $1 per million. Local setup across 200 expected uses and tool runs cost zero provider dollars. Hardware, energy and offline grading are excluded. Ollama issued no bill.
- Cost per success divides total spend including failures by correct tasks. Savings equal one minus the optimized to original cost ratio. We require 30% savings, with 50% as the stretch goal, pooled and in each repeat at both prices. First passes must hold overall, on flat data and on unchanged controls. Working repairs cannot decrease. The small sample and single local model limit generalization to other agents, models and billing plans.

## Reproduce

Run the public checks from a trusted checkout with Node.js 22 or 24. They require no model, credentials or private reviews.

```sh
node eval/agent/rows/run.mjs audit
node eval/agent/rows/evidence.mjs verify
node scripts/rows-audit.mjs
node scripts/rows-sensitivity.mjs
node --test test/rows-codec.test.mjs test/rows-cli.test.mjs test/rows-evidence.test.mjs test/rows-web.test.mjs test/rows-audit.test.mjs test/rows-sensitivity.test.mjs
node scripts/export-rows.mjs
```

To replicate the sessions, use the pinned versions and model digest from the plan, Git, a fresh private trial directory and the supplied synthetic projects. Set `APE_CLAUDE_BIN` if needed. The mock checks the native clients with no inference. Resume collection only after complete pairs of blocks.

```sh
node eval/agent/rows/run.mjs mock
node eval/agent/rows/run.mjs collect
node eval/agent/rows/evidence.mjs blind
```

Give each independent reviewer one `rows-review-N.local.json` inside `.agent-local/trials/`. Fill only `checks` with four binary digits in rubric order. Run `node eval/agent/rows/evidence.mjs replicate` to create a private replay and `node scripts/rows-audit.mjs --private` for the additional extraction diagnostic. Keep replies, review forms and logs private. Only anonymous outcomes, numeric usage, tool counts, status flags and review votes enter public evidence.
