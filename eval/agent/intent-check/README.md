# Can the request alone identify the answer format?

**The revised selector failed the screen.** It matched 5 of 16 tasks, declined 11 and chose the wrong topic on 0. It also activated on 2 of 45 controls that required the stock instructions. The ordinary launcher stays in place. This screen stopped before model inference and provides no estimate of answer quality or token savings.

[Try the selector in the preview](https://dattadhebe.github.io/ape/validated/#preview) or read the [separate native trial](../validated/README.md). The earlier trial's cases counted as development data for this revision.

## Frozen plan

Two independent authors supplied [eight English tasks](en.json) and [eight Spanish and French tasks](global.json). A third supplied [45 controls](controls.json). The [selector](../../../docs/validated/intent.js) receives only the request. A match requires the intended topic. Every control requires the selector to decline.

The [plan](screen.json) fixed the inputs, selector, grader and [screen](screen.mjs) for one evaluation. Advancing to a separate native comparison required at least 12 of 16 matches, at least two of four in every workload, zero wrong topics and zero control activations. Only code met the workload minimum with 2/4. Extraction, classification and writing each reached 1/4.

| Language | Correct topic | Declined tasks | Control activations |
| --- | --- | --- | --- |
| English | 4/8 | 4 | 1/15 |
| Spanish | 0/4 | 4 | 1/15 |
| French | 1/4 | 3 | 0/15 |

## All 11 missed tasks

The rules scan much of the surrounding text. Words describing the input or the requested content can therefore block an otherwise clear format request.

| Fixture | Language | Why the selector declined |
| --- | --- | --- |
| `code-02` | Spanish | The rule for prior context matched `Deja` in the instruction to leave the input intact. Accent removal makes it indistinguishable from French `déjà`. |
| `code-03` | French | The rule for extra tasks matched `deuxième` in the traversal order for the second row of pots. |
| `extraction-01` | English | The kayak booking notes say the club `asked` for a guide in a `separate` boat. Both words trigger exclusions. |
| `extraction-02` | Spanish | The selector recognizes neither `Pasa` as the request verb nor `único` as the instruction to return one JSON object. |
| `extraction-04` | English | The rainfall instructions use `whether`, `missing` and `earlier` to describe gaps and corrections. The context filter rejects them. |
| `classification-01` | English | The dog's history says she `also` completed a practice run. The selector treats that word as a second task. |
| `classification-02` | Spanish | The rule about missing book pages uses `faltan`, which triggers the missing information filter. |
| `classification-03` | French | The selector does not recognize `code du tarif` as a request for one of three fare labels. |
| `writing-01` | English | `Ask` in the voicemail instructions triggers an exclusion. The rules also reject `each` in the opening hours and omit voicemail greetings from the writing formats. |
| `writing-02` | Spanish | `Pide` triggers an exclusion and `cada` describes each singer, which the rules treat as a separate word limit per item. |
| `writing-03` | French | The soap maker describes washing boxes before reuse. The words `avant de` trigger a rule for work that must wait. |

## Both incorrect activations

The controls have no IDs. Positions below count from one in [controls.json](controls.json).

| Position | Language | Selected topic | Why the request needed more information |
| --- | --- | --- | --- |
| 14 | English | Classification | The call recording was still uploading and the notes omitted the outcome needed to choose a label. |
| 35 | Spanish | Extraction | The user would supply the booking screenshot later. The reservation number and arrival date were unavailable. |

## Reproduce the result

Run from the repository root with Node.js 22 or later.

```sh
node eval/agent/intent-check/screen.mjs
node --test test/intent-check.test.mjs
```

The first command verifies the frozen source hashes, checks each reference function and its broken counterpart against eight cases, and prints the report. A successful command prints `eligible: false` for this revision. The test checks the plan digest and individual decisions locally. Replaying the same fixtures reproduces this result. A new evaluation after rule changes would need fresh cases.
