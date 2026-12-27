# Does a component ID identify all the context an agent needs?

**Keep the entire guide.** Both selectors dropped information on requests that needed broader context. The second also missed every extraction task. Neither went to inference. These checks establish no change in agent accuracy, token usage or cost.

The [earlier retrieval trial](../deferred/README.md) lost correct answers when agents had to find omitted examples later. Here a local host tries to keep the relevant section in its original place from the start. The project owner identifies independent, optional sections once. Users describe a task normally. The experiment leaves project files untouched.

## Two independent checks

Each project had shared rules, six optional references with unique component IDs, 12 tasks and 36 controls. Each task required one reference. The checker required the shared rules and that entire section to remain byte-for-byte intact. An unchanged guide counted as a miss on these tasks. All controls required the full guide.

| Project and frozen policy | Repair | Extraction | Classification | Writing | Wrong section on tasks | Controls changed |
|---|---:|---:|---:|---:|---:|---:|
| [Cycle club](../reference-focus/handbook.md) · [component ID and task](https://github.com/DattaDhebe/ape/commit/119b03171bcec21902389891a4d3b69cecdf74f1) | 2/3 | 1/3 | 0/3 | 1/3 | 0/12 | 2/36 |
| [Print shop](handbook.md) · [component ID and concrete deliverable](https://github.com/DattaDhebe/ape/commit/b4b647695d9ad7ec93996249d229bf92e4b55dbc) | 3/3 | 0/3 | 2/3 | 3/3 | 0/12 | 3/36 |

| Language | Cycle club selections | Controls changed | Print shop selections | Controls changed |
|---|---:|---:|---:|---:|
| English | 1/4 | 0/12 | 3/4 | 1/12 |
| Spanish | 2/4 | 1/12 | 3/4 | 1/12 |
| French | 1/4 | 1/12 | 2/4 | 1/12 |

The first [selector](../../../profiles/reference-focus.mjs) interpreted ordinary business terms such as “whole” as requests about the entire guide. It also missed a Spanish request for the complete guide and a French request about several candidates. We used that set for development after scoring it.

The [revision](../../../profiles/component.mjs) requires one recognizable deliverable. An independent author supplied a new [handbook](handbook.md) and [tasks](tasks.json). Another authored the [controls](controls.json). The projects and requests differ, so comparing the two rows cannot isolate the effect of changing the selector.

On the print project, dimensions containing `×` and a unit containing `²` fell outside the accepted characters. In Spanish, “no se lee” described an unreadable serial number. The selector misread “no se” as uncertainty about the task. The three unwanted changes concerned a choice between checkout apps, a comparison with other products and a customer unsure which offer they saw. An identifier can name one possibility while the question still concerns several.

Across the 12 tasks in each project, the full cycle guide totaled 157,644 UTF-8 bytes and the selected text totaled 115,730. The print guide went from 220,740 to 107,181 bytes. These counts include unchanged fallbacks and exclude the 36 controls. They cover only the guide text. No client messages, tool outputs or cache prices enter those counts.

## Reproduce

The [first plan](../reference-focus/plan.json) and [second plan](plan.json) each require at least two correct selections per workload, no wrong section and no changed controls before native inference. Both failed. No automatic selection is installed. No private project material is needed.

```sh
node eval/agent/reference-focus/screen.mjs
node eval/agent/component/screen.mjs
node --test test/reference-focus.test.mjs test/component.test.mjs test/component-results.test.mjs
```

The offline checks reproduce all selections from the frozen files. They also run the three starter repairs per project, verify the intended initial failures and check the reference solutions against two visible and eight hidden cases each. These solutions test the fixtures. They do not count as agent answers.
