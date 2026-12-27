# Do shorter instructions and a delivery check pay off?

**Keep the standard launcher for both clients.** Estimated cost per correct answer fell 27.5% for Codex and 29.3% for Claude Code with discounted cache reads. Both missed the 30% target. The selector matched only 3 of 16 tasks, missed every code repair and classification request, and activated on 3 of 24 negative controls.

[Explore the results](https://dattadhebe.github.io/ape/validated/) · [Frozen plan](plan.json) · [Public evidence](evidence.json) · [Separate screen of the revised selector](../intent-check/README.md)

## What changed

Both arms used the same freshly installed project and read-only local 4B launcher. The [trial profile](../../../profiles/validated.mjs) could replace the default role with shorter, fixed instructions for one topic. It kept the project rules and user text intact. Unselected requests used the stock launcher.

On selected requests, a local check looked for one JSON object, parseable JavaScript with the expected function name, a single word appearing in the request, or the requested word count. It could remove one Markdown fence around JSON or JavaScript. A failed check could trigger one paid stock call in a fresh session on the same warm server. The check had no reference answers or grades.

**All 128 attempts took one call each.** No fences were removed and no retries occurred. First and eventual grades therefore match throughout. These observations cannot establish how often a fallback would help or how much it would cost.

## Results by workload

Arrows show **stock → trial**. Pairs match client, request and repeat. **Selected** counts trial calls with shorter instructions. Tokens include cached input. **USD per pass** and **Saved** use discounted reads. **Full rate** gives savings per pass with reads priced as fresh input. A dash indicates an undefined cost or comparison because an arm had zero passes. Figures use unrounded totals.

| Client | Workload | Pairs | Selected | First = eventual passes | Tokens | USD per pass | Saved | Full rate |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Codex | Code | 8 | 0 | 1 → 0 | 45,381 → 45,212 | $0.015017 → — | — | — |
| Codex | Extraction | 8 | 4 | 2 → 4 | 44,792 → 30,854 | $0.004337 → $0.002580 | 40.5% | 65.1% |
| Codex | Classification | 8 | 0 | 2 → 2 | 44,183 → 44,179 | $0.005788 → $0.005780 | 0.1% | 0.0% |
| Codex | Writing | 8 | 2 | 1 → 3 | 43,864 → 36,952 | $0.006642 → $0.003128 | 52.9% | 71.7% |
| Codex | All | 32 | 6 | 6 → 9 | 178,220 → 157,197 | $0.006985 → $0.005067 | 27.5% | 41.1% |
| Claude Code | Code | 8 | 0 | 2 → 2 | 14,738 → 14,738 | $0.008186 → $0.008186 | 0.0% | 0.0% |
| Claude Code | Extraction | 8 | 4 | 4 → 6 | 14,519 → 10,969 | $0.004072 → $0.002080 | 48.9% | 48.8% |
| Claude Code | Classification | 8 | 0 | 2 → 2 | 13,855 → 14,016 | $0.007095 → $0.007417 | -4.5% | -4.5% |
| Claude Code | Writing | 8 | 2 | 2 → 3 | 13,726 → 11,961 | $0.007400 → $0.004314 | 41.7% | 41.6% |
| Claude Code | All | 32 | 6 | 10 → 13 | 56,838 → 51,684 | $0.006165 → $0.004356 | 29.3% | 29.3% |
| Both | All | 64 | 12 | 16 → 22 | 235,058 → 208,881 | $0.006472 → $0.004647 | 28.2% | 35.1% |

**Extraction was the only workload to clear 30% at both prices in both repeats for each client.** All four extra passes came from the same French request, `extraction-03`. The Spanish `extraction-02` passed in both arms every time. The two English extraction requests kept the stock role.

Codex gained four passes and lost one. Claude Code gained three and lost none. Both clients gained `writing-02` in repeat two. Codex also gained `writing-01` and lost `code-01` in repeat one. Those last two requests used stock instructions on both sides. Sampling can change the result even on matched inputs. The loss counts against release.

### Variation between repeats

| Client | Repeat | Pairs | Selected | First = eventual passes | Tokens | USD per pass | Saved | Full rate |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Codex | 1 | 16 | 3 | 3 → 4 | 89,052 → 78,640 | $0.006908 → $0.005742 | 16.9% | 33.5% |
| Codex | 2 | 16 | 3 | 3 → 5 | 89,168 → 78,557 | $0.007062 → $0.004527 | 35.9% | 47.2% |
| Claude Code | 1 | 16 | 3 | 5 → 6 | 28,388 → 25,728 | $0.006140 → $0.004643 | 24.4% | 24.3% |
| Claude Code | 2 | 16 | 3 | 5 → 7 | 28,450 → 25,956 | $0.006190 → $0.004110 | 33.6% | 33.6% |

Only the second repeat cleared 30% overall for both clients at both prices. Discounted extraction savings ranged from 38.7% to 42.3% for Codex and 48.7% to 49.1% for Claude Code. For writing, Codex had zero stock passes in repeat one and saved 29.5% in repeat two. Claude Code writing savings swung from 13.0% to 56.0%.

### How much can one request change the result?

As an additional sensitivity check, remove one task ID at a time from both rounds and both arms, keeping the other 15 requests at their recorded cache counts. Recompute cost per pass for each client using the original rates. This changes the arithmetic only. A fresh run with different cache history could cost more or less.

| Client | Lowest estimated saving per pass | Highest | First passes without `extraction-03` |
| --- | ---: | ---: | ---: |
| Codex | 7.8% | 38.9% | 6 → 7 of 30 |
| Claude Code | 14.2% | 33.6% | 10 → 11 of 30 |

Both minima omit the French extraction. These ranges describe the influence of individual requests on this sample. They provide no confidence bounds for other tasks. The original release test still includes all requests.

### Results by language

| Client | Language | Pairs | Selected | First = eventual passes | Tokens | USD per pass | Saved | Full rate |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Codex | English | 16 | 0 | 2 → 2 | 89,045 → 88,914 | $0.013185 → $0.012923 | 2.0% | 0.6% |
| Codex | Spanish | 8 | 4 | 2 → 3 | 44,577 → 30,704 | $0.003871 → $0.003780 | 2.4% | 53.4% |
| Codex | French | 8 | 2 | 2 → 4 | 44,598 → 37,579 | $0.003898 → $0.002105 | 46.0% | 57.9% |
| Claude Code | English | 16 | 0 | 4 → 4 | 28,295 → 28,355 | $0.007808 → $0.007868 | -0.8% | -0.8% |
| Claude Code | Spanish | 8 | 4 | 4 → 5 | 14,281 → 10,811 | $0.003817 → $0.002357 | 38.2% | 38.1% |
| Claude Code | French | 8 | 2 | 2 → 4 | 14,262 → 12,518 | $0.007574 → $0.003342 | 55.9% | 55.8% |

The two repeats use the same eight English, four Spanish and four French requests per client. Each language covers different tasks. These small groups and the combined client totals are descriptive. They cannot separate language effects from task difficulty.

## Spending and cache sensitivity

The illustrative USD rates per million tokens are $1 for fresh input, $0.10 for cache reads, $1.25 for cache writes and $4 for output. The full-rate calculation charges $1 for every input token. Divide total spend including failed attempts by eventual passes. Savings equal one minus trial cost per pass divided by stock cost per pass.

| Client | Arm | Fresh input | Cache reads | Output | Total tokens | Spend | Full-rate spend | Full-rate USD per pass |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Codex | Stock | 15,280 | 160,290 | 2,650 | 178,220 | $0.041909 | $0.186170 | $0.031028 |
| Codex | Trial | 22,774 | 132,016 | 2,407 | 157,197 | $0.045604 | $0.164418 | $0.018269 |
| Claude Code | Stock | 54,392 | 648 | 1,798 | 56,838 | $0.061649 | $0.062232 | $0.006223 |
| Claude Code | Trial | 49,194 | 648 | 1,842 | 51,684 | $0.056627 | $0.057210 | $0.004401 |

Discounted spend rose 8.8% for Codex as fresh input increased and fell 8.1% for Claude Code. Setup once per 200 uses had zero provider cost, so scaling both spending and passes leaves the ratio unchanged. There were no cache writes, warmups, paid tools or extra fees. The local model issued no bill. These estimates exclude hardware, energy, labor and grading.

## Selector errors

Two authors supplied [set A](a.json) and [set B](b.json), each with eight synthetic requests. The selector chose three correct topics and zero wrong ones. The 13 missed tasks below all ran in both arms.

| Task | Language | Why the selector declined |
| --- | --- | --- |
| `code-01` | English | The request to omit an explanation contained the blocked word `explanation`. |
| `code-02` | Spanish | `después` described the next array position. |
| `code-03` | French | `puis` described the order of two scores. |
| `code-04` | English | `After that` described the algorithm and `backticks` appeared in a formatting ban. |
| `extraction-01` | English | `tag` was a field name. It also triggered the classification rule alongside JSON. |
| `extraction-04` | English | The word `class` triggered classification alongside JSON. |
| `classification-01` | English | The eligibility rule contained `before`. |
| `classification-02` | Spanish | The valid label `espera` triggered the rule for waiting. |
| `classification-03` | French | The rule recognized singular `étiquette` and missed plural `étiquettes`. |
| `classification-04` | English | The label `REVIEW` triggered the rule for extra work. |
| `writing-01` | English | `two` described scarves and triggered the rule for multiple drafts. |
| `writing-03` | French | The request contained `chacun` and asked to omit a `titre`. |
| `writing-04` | English | `Explain` described content for the note and the request excluded a `title`. |

A third author supplied the [controls](controls.json) to test routing alone. They generated no model calls. Positions count from one. Each language had one false activation in eight controls.

| Position | Language | Selected topic | Why stock behavior was required |
| ---: | --- | --- | --- |
| 4 | English | Extraction | The user requested a separate explanatory note after the JSON. |
| 13 | Spanish | Classification | The decision depended on criteria agreed the previous day. |
| 20 | French | Extraction | Two entries shared a name and the earlier choice was unavailable. |

## Design and grading

The [runner](run.mjs) used `setup --agent all --yes --verify` in a fresh Git root with a fresh client home at the same path for every call. The [probe](probe.mjs) checked normalized native openings and restored the role on a copy to verify that the rest of the packet matched. Codex CLI 0.177.4 and Claude Code 2.1.351 used local `qwen3:4b-instruct` on Ollama 0.40.22 with 12,288 tokens of context. Each of eight blocks started cold and shared one inference slot across 16 distinct requests. Repeat two reversed client, arm and task order.

The [grader](score.mjs) required a bare JavaScript `solve` function to pass eight tests while preserving inputs, one JSON object with exact keys, values and types and no duplicate keys, or an exact trimmed label. Writing required the inclusive word range and a majority on each of four criteria from three independent blinded AI reviewers. A word is a whitespace-delimited unit containing a letter or number. Identical drafts for a task shared one review. Reviewers disagreed on one criterion apiece for **6 of 27** distinct drafts. Four splits concerned the Spanish return instructions. The other two drafts missed the word range.

The plan required at least 30% savings per pass with a 50% stretch goal, at both prices for each client and workload in each repeat and pooled. Every workload needed a selection in each repeat. Any matched first or eventual loss, lost good draft after retry, wrong topic, false control activation or missing charge blocked release. The [later selector screen](../intent-check/README.md) used fresh cases and measured routing only.

## Reproduce from the repository root

Use Node.js 24.22.3 for the frozen environment. The first two commands verify public results and tests offline. The last regenerates the dashboard data from the public trial and separate screen.

```sh
node eval/agent/validated/run.mjs verify
node --test test/validated-evidence.test.mjs test/validated-profile.test.mjs
node scripts/export-validated.mjs
```

The plan pins source, fixture, client tool, guide and model hashes. SHA-256 digests below use UTF-8 with LF line endings.

- [plan.json](plan.json) `ca16dc59991931ac311f00c098ad8d413255e037c5012125bba50bfd5163439f`
- [evidence.json](evidence.json) `b094924fe5092bb61faacb569bcb2813e27c8f8a3ad5256995238f86f7e61419`

Public verification reconstructs all 64 pairs, checks recorded counts and writing votes, and recomputes spending and qualification. Expect both clients to return `false`. Regrading answers requires the private records. The runner's `replay` action compares those records with the published evidence.

For new observations, use a separate clean checkout with Git, the pinned clients and local model. Run `node eval/agent/validated/run.mjs collect`, then the same command with `blind`. Give each of three independent reviewers one form and have each fill only the four binary `checks` in rubric order. The `record` action requires a fresh output location where `evidence.json` does not yet exist. Keep logs and review forms private. Sampling and cache reuse can vary.
