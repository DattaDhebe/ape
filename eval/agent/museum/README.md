# Can one venue name identify the right handbook section?

**Keep the full guide.** The selector chose the required section for 3 of 12 tasks, all extractions. It also dropped needed context on 3 of 24 controls that required the full guide. The study stopped before inference. No agent sessions ran, so there are no measurements of answer accuracy, token use, cost or savings.

The [plan](plan.json) required at least two exact selections per workload and zero incorrect selections on the named tasks before inference. Separately, a single incorrect selection on the controls ruled out rollout. Both checks failed.

## Named tasks

Each task named one of six venues in the [handbook](handbook.md). Each workload included one start at the project root, one in the relevant venue folder and one in another venue's folder. The [selector](../../../profiles/section-context.mjs) received only the approved guide, its digest and the request. The [screen](screen.mjs) counted a selection only when the entire required section and all shared text matched exactly.

| Workload | English | Spanish | French | Exact selections | Full guide retained |
|---|---:|---:|---:|---:|---:|
| Code repair | 0/1 | 0/1 | 0/1 | 0/3 | 3 |
| Extraction | 1/1 | 1/1 | 1/1 | 3/3 | 0 |
| Classification | 0/1 | 0/1 | 0/1 | 0/3 | 3 |
| Writing | 0/1 | 0/1 | 0/1 | 0/3 | 3 |
| **Total** | **1/4** | **1/4** | **1/4** | **3/12** | **9** |

No named task received a wrong section. All nine fallbacks kept the complete guide byte for byte. In every miss, at least one word matched a broad uncertainty rule. For example, the selector treated quantities and sentence counts as signs that multiple venues might matter. It also checked patterns from all three languages together, so a French prefix for waiting matched an English attendance term.

## Independent controls

A separate author supplied [30 controls](controls.json) with six different venue names. Six positive controls called for one complete section. The other 24 required the full guide.

| Language | Correct single section | Missed single section | Full guide preserved when required | Incorrectly narrowed |
|---|---:|---:|---:|---:|
| English | 1/2 | 1 | 6/8 | 2 |
| Spanish | 0/2 | 2 | 8/8 | 0 |
| French | 1/2 | 1 | 7/8 | 1 |
| **Total** | **2/6** | **4** | **21/24** | **3** |

Control 5 named a tentative candidate and asked which venue actually qualified. Controls 8 and 28 asked whether the named venue was the only one that qualified. All three needed evidence about other venues. In each case the selector kept just the venue it recognized. The four missed positives kept the full guide unchanged. Control numbers follow the file order, starting at 1.

## Reproduce offline

The [project, requests, controls and plan](https://github.com/DattaDhebe/ape/commit/31f465779243ab7a5bcbd3ef2bb003101f2a1520) and the [selector and screen](https://github.com/DattaDhebe/ape/commit/15e4b3787b25ac3b9d14c064d3b56990ac0d345f) were frozen before scoring. Run these commands from the repository root with Node.js 24.22.3.

```sh
node eval/agent/museum/screen.mjs
node --test test/museum-screen.test.mjs test/section-context.test.mjs
```

The first command prints the aggregate decisions. The [regression tests](../../../test/museum-screen.test.mjs) verify the frozen inputs, exact selections and unchanged fallbacks. They also check that the starter implementations fail and the reference repairs pass the public and held-out cases. Those checks validate the fixtures. The planned comparison of the original guide, the guide with the APE rule and the guide with both the rule and automatic selection remains unmeasured for Codex and Claude Code.
