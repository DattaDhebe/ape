# Can APE choose between two labels from a project file?

**Both readers failed the preflight.** Each recognized 0 of 12 independently written requests. We kept local classification disabled and stopped before the planned agent comparison. The screens made zero model calls, so they give no estimate of agent accuracy or cost savings.

Each request named a JSON file, a field, a condition and both possible labels. The [original plan](DESIGN.md) required at least **4 correct answers out of 12**, zero wrong answers and zero local replies to tasks meant for the agent. Every missed request counted toward the 12.

| Frozen reader | Recognized | Correct local answers | Wrong answers | Unwanted local replies | Result |
|---|---|---|---|---|---|
| [Original](https://github.com/DattaDhebe/ape/commit/49c58d0be2a4be5275dc1318883a87ad7d76db39) | 0/12 | 0/12 | 0 | 0/80 controls | Stop |
| [Revised](https://github.com/DattaDhebe/ape/commit/84f50d681d81475e8b6b987757dd6243213d7f95) | 0/12 | 0/12 | 0 | 0/144 controls and 0/16 other tasks | Stop |

The [revision](REVISION.md) used separate practice examples and 12 new requests. It repeated the 80 controls, added 64 more and checked four tasks each for code repair, extraction, other classifications and writing. Keep both samples separate and exclude them from future tuning.

## Why did both readers stop?

Neither parser recognized a complete request in its sample. A separate check confirmed that the file reader could open the designated source in all 24 projects. Both readers also chose the right file and label on a separate example. That example counts toward neither score. With no answers on either sample, accuracy among answered requests is undefined.

## Reproduce both checks

Run these commands from the repository root with Node.js 22 or later and Git. The [tests](../../../test/verdict-screen.test.mjs) check the counts and source reads in temporary projects.

```sh
node eval/agent/verdict/screen.mjs
node eval/agent/verdict/fresh.mjs
node --test test/verdict-screen.test.mjs
```

The [budget planner](https://dattadhebe.github.io/ape/fields/?study=integrated#budget) uses results from a [separate study](../integrated/README.md).
