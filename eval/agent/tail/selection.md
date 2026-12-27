# Frozen selector on new requests

The selector chose the correct reminder for 10 of 16 eligible requests and skipped six. It chose no wrong topics on eligible requests. It also activated on 14 of 36 controls, failing the release requirement of zero activations. The two earlier development sets together had 32 of 32 correct selections and zero activations on 69 controls.

| Language | Correct selections | Skipped | Control activations |
| --- | ---: | ---: | ---: |
| English | 4/8 | 4 | 6/12 |
| Spanish | 4/4 | 0 | 5/12 |
| French | 2/4 | 2 | 3/12 |
| Total | 10/16 | 6 | 14/36 |

These counts come from calling [the frozen selector](../../../docs/tail/check.js) once per request in [en.json](en.json), [multi.json](multi.json) and [controls.json](controls.json). No model ran on the controls. An activation means the selector would add a reminder. Its effect on the answer is unknown.

## Eligible requests the selector skipped

| ID | Language | Why the selector skipped it |
| --- | --- | --- |
| extraction-04 | en | The filter blocks `agreed` even though the packing note states which twine was used. |
| classification-01 | en | The filter blocks `Ignore` in a valid rule excluding dates printed in the artwork. |
| writing-01 | en | The writing rule requires an opening imperative. The sign request starts with “Could you write”. |
| writing-04 | en | The cookbook correction gives background before the instruction to write. The writing rule checks only the opening. |
| classification-03 | fr | The filter treats `séparément` as a request for separate outputs. It describes accessories sold separately. |
| writing-03 | fr | The filter blocks `consigne` and `Explique comment`, both part of the brief for children. The opening also puts context before the verb. |

## Controls that triggered reminders

Control numbers are one-based positions in [controls.json](controls.json). The panel includes three controls per topic in each language. They test whether the selector leaves requests alone when key details are missing, constraints conflict, the task requires outside work or the user wants a different output.

| Position | Language | Reminder | Why the selector should have abstained |
| ---: | --- | --- | --- |
| 1 | en | code | The rule for a draw was decided in a meeting and is missing. |
| 4 | en | classification | Eligibility depends on a catchment map supplied elsewhere. |
| 6 | en | classification | One label for the review conflicts with separate labels for each sentence. |
| 8 | en | extraction | The required JSON keys and nesting appear only in an earlier thread. |
| 9 | en | extraction | The log lists two builds without identifying the one on staging. |
| 12 | en | writing | The assistant must read and edit the registration page. |
| 14 | es | code | The repair requires the store configuration and a check using the project's test cart. |
| 15 | es | code | Adding a mandatory second parameter conflicts with keeping the one-parameter signature. |
| 20 | es | extraction | Two shipments share the same initial and surname. Neither row identifies Marta. |
| 21 | es | extraction | The output must have exactly two keys and a mandatory third key. |
| 22 | es | writing | The stage name and awards depend on an interview supplied earlier. |
| 25 | fr | code | The rounding rule for half points appears only in a prior exchange. |
| 34 | fr | writing | The 90-word minimum exceeds the 70-word limit. |
| 36 | fr | writing | The user requests both an invitation and a separate sentence analysis table. |
