# Isolating single-field lookups

[Study plan](plan.json) · [Evidence](evidence.json) · [Attempt CSV](../../../docs/scope/clubs.csv)

Both setups used the same project instructions. Only the local lookup filter could shorten an approved reference. It selected 6 of 21 unique tasks and shortened 24 measured openings. All original and fallback attempts count.

The filter shortened 1 of 36 offline controls that required the full guide. Leave automatic use off. No control required a model call.

## Original → Lookup filter

| Client | Round | First and eventual | Gained | Lost | Savings | Full savings | Decision |
|---|---|---:|---:|---:|---:|---:|---|
| Codex | Both | 11/42 → 11/42 | 0 | 0 | -7.76% | -2.35% | Inconclusive |
| Claude Code | Both | 19/42 → 21/42 | 2 | 0 | — | — | Inconclusive |

Savings measure the reduction in USD per success from the first setup to the second. Negative savings mean higher cost. The target requires 30% savings at both prices in each round and pooled, with no lost first passes. Stretch requires 50%. Each client must also clear the threshold on all four workloads.

## Calls and costs

The 168 sessions issued 258 calls. Usage was available for 254 calls and missing for 4. Each session had one attempt, so first and eventual passes coincide.

| Client · setup | First and eventual | Shortened | Calls | Tools | Tokens | Spend | Full spend | Per success | Full per success | Missing |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Codex · Original | 11/42 | 0 | 60 | 18 | 521,209 | $0.18196540 | $0.54217600 | $0.01654231 | $0.04928873 | 0 |
| Codex · Lookup filter | 11/42 | 12 | 66 | 24 | 531,511 | $0.19609240 | $0.55491700 | $0.01782658 | $0.05044700 | 0 |
| Claude Code · Original | 19/42 | 0 | 66 | 25 | Unknown | Unknown | Unknown | Unknown | Unknown | 2 |
| Claude Code · Lookup filter | 21/42 | 12 | 66 | 25 | Unknown | Unknown | Unknown | Unknown | Unknown | 2 |

Costs include failed attempts, tool results and internal corrections. Local Qwen3 4B Instruct prices are illustrative. Per million tokens, fresh input costs $1, output $4, cache writes $1.25 and cache reads $0.10. Full price uses $1 for reads. Local tools and setup over 200 uses add no provider fees. The study excludes grading, probes, hardware, electricity and human time.

A missing charge leaves the affected totals unknown. Zero successes leave unit cost undefined. A dash withholds savings for an unavailable unit cost, an unmatched opening or different restart positions.

### Missing charges

These subtotals cover measured calls only. Each unmetered call failed its attempt. A cold restart can affect later workloads in that block.

| Setup | Measured calls | Missing | Recorded tokens | Partial spend | Full partial spend |
|---|---:|---:|---:|---:|---:|
| Claude Code · Original | 64 | 2 | 352,560 | $0.26213610 | $0.37522200 |
| Claude Code · Lookup filter | 64 | 2 | 322,047 | $0.23156610 | $0.34465200 |

- Claude Code · Lookup filter · R1 code-es · tool-json on call 3. Resumed cold at extraction-fr-2.
- Claude Code · Original · R1 code-es · tool-json on call 3. Resumed cold at extraction-fr-2.
- Claude Code · Original · R2 code-es · tool-json on call 3. Resumed cold at extraction-en-2.
- Claude Code · Lookup filter · R2 code-es · tool-json on call 3. Resumed cold at extraction-en-2.

## Did the next task reuse the prefix?

This descriptive check compares first calls for the same tasks. Groups follow the order of the lookup-filter sessions. The filter shares the original input on full requests. Counts are totals over comparable pairs. A failure later in the attempt still counts. Opening charges are already in the main results.

| Client | Round | Opening | Pairs | Excluded | Fresh input, original → filter | Cache reads, original → filter |
|---|---|---|---:|---:|---:|---:|
| Codex | 1 | Shortened | 6 | 0 | 6,779 → 4,358 | 43,576 → 30,750 |
| Codex | 1 | Full after shortened | 4 | 0 | 6,819 → 13,233 | 26,885 → 20,471 |
| Codex | 1 | Full after full | 10 | 0 | 33,419 → 33,419 | 50,919 → 50,919 |
| Codex | 1 | Cold opening | 1 | 0 | 8,479 → 8,479 | 0 → 0 |
| Codex | 2 | Shortened | 6 | 0 | 18,379 → 9,546 | 31,976 → 25,562 |
| Codex | 2 | Full after shortened | 5 | 0 | 3,778 → 16,604 | 38,485 → 25,659 |
| Codex | 2 | Full after full | 10 | 0 | 33,339 → 33,339 | 50,919 → 50,919 |
| Codex | 2 | Cold opening | 0 | 0 | — | — |
| Codex | Both | Shortened | 12 | 0 | 25,158 → 13,904 | 75,552 → 56,312 |
| Codex | Both | Full after shortened | 9 | 0 | 10,597 → 29,837 | 65,370 → 46,130 |
| Codex | Both | Full after full | 20 | 0 | 66,758 → 66,758 | 101,838 → 101,838 |
| Codex | Both | Cold opening | 1 | 0 | 8,479 → 8,479 | 0 → 0 |
| Claude Code | 1 | Shortened | 0 | 6 | — | — |
| Claude Code | 1 | Full after shortened | 0 | 4 | — | — |
| Claude Code | 1 | Full after full | 0 | 10 | — | — |
| Claude Code | 1 | Cold opening | 0 | 1 | — | — |
| Claude Code | 2 | Shortened | 0 | 6 | — | — |
| Claude Code | 2 | Full after shortened | 0 | 5 | — | — |
| Claude Code | 2 | Full after full | 0 | 10 | — | — |
| Claude Code | 2 | Cold opening | 0 | 0 | — | — |
| Claude Code | Both | Shortened | 0 | 12 | — | — |
| Claude Code | Both | Full after shortened | 0 | 9 | — | — |
| Claude Code | Both | Full after full | 0 | 20 | — | — |
| Claude Code | Both | Cold opening | 0 | 1 | — | — |

These groups depend on the fixed task order and cache settings. The first full guide after a change can cost more than the same guide after a matching prefix. The chart cannot establish how other task orders or hosts would behave.

## Codex

| Workload | Round | First and eventual | Gained | Lost | Savings | Full savings | Decision |
|---|---|---:|---:|---:|---:|---:|---|
| code | 1 | 0/3 → 0/3 | 0 | 0 | — | — | Inconclusive |
| code | 2 | 0/3 → 0/3 | 0 | 0 | — | — | Inconclusive |
| code | Both | 0/6 → 0/6 | 0 | 0 | — | — | Inconclusive |
| extraction | 1 | 4/12 → 4/12 | 0 | 0 | -12.55% | -0.39% | Miss |
| extraction | 2 | 4/12 → 4/12 | 0 | 0 | 7.99% | -12.73% | Miss |
| extraction | Both | 8/24 → 8/24 | 0 | 0 | -0.52% | -6.56% | Miss |
| classification | 1 | 0/3 → 0/3 | 0 | 0 | — | — | Inconclusive |
| classification | 2 | 0/3 → 0/3 | 0 | 0 | — | — | Inconclusive |
| classification | Both | 0/6 → 0/6 | 0 | 0 | — | — | Inconclusive |
| writing | 1 | 1/3 → 1/3 | 0 | 0 | -30.52% | 0.00% | Miss |
| writing | 2 | 2/3 → 2/3 | 0 | 0 | -30.72% | 0.00% | Miss |
| writing | Both | 3/6 → 3/6 | 0 | 0 | -30.62% | 0.00% | Miss |
| all | 1 | 5/21 → 5/21 | 0 | 0 | -5.66% | 0.52% | Inconclusive |
| all | 2 | 6/21 → 6/21 | 0 | 0 | -9.87% | -5.22% | Inconclusive |
| all | Both | 11/42 → 11/42 | 0 | 0 | -7.76% | -2.35% | Inconclusive |

<details>
<summary>Calls and costs by workload and round</summary>

| Workload · round · setup | First and eventual | Shortened | Calls | Tools | Tokens | Spend | Full spend | Per success | Full per success | Missing |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| code · R1 · Original | 0/3 | 0 | 12 | 9 | 108,069 | $0.03553650 | $0.11556000 | Undefined | Undefined | 0 |
| code · R1 · Lookup filter | 0/3 | 0 | 12 | 9 | 107,578 | $0.03374950 | $0.11375500 | Undefined | Undefined | 0 |
| code · R2 · Original | 0/3 | 0 | 12 | 9 | 108,247 | $0.02785090 | $0.11540200 | Undefined | Undefined | 0 |
| code · R2 · Lookup filter | 0/3 | 0 | 12 | 9 | 108,591 | $0.03182850 | $0.11656800 | Undefined | Undefined | 0 |
| code · Both · Original | 0/6 | 0 | 24 | 18 | 216,316 | $0.06338740 | $0.23096200 | Undefined | Undefined | 0 |
| code · Both · Lookup filter | 0/6 | 0 | 24 | 18 | 216,169 | $0.06557800 | $0.23032300 | Undefined | Undefined | 0 |
| extraction · R1 · Original | 4/12 | 0 | 12 | 0 | 101,017 | $0.03232030 | $0.10197400 | $0.00808008 | $0.02549350 | 0 |
| extraction · R1 · Lookup filter | 4/12 | 6 | 14 | 2 | 100,707 | $0.03637560 | $0.10236900 | $0.00909390 | $0.02559225 | 0 |
| extraction · R2 · Original | 4/12 | 0 | 12 | 0 | 101,023 | $0.04572280 | $0.10199800 | $0.01143070 | $0.02549950 | 0 |
| extraction · R2 · Lookup filter | 4/12 | 6 | 16 | 4 | 111,783 | $0.04207170 | $0.11498700 | $0.01051792 | $0.02874675 | 0 |
| extraction · Both · Original | 8/24 | 0 | 24 | 0 | 202,040 | $0.07804310 | $0.20397200 | $0.00975539 | $0.02549650 | 0 |
| extraction · Both · Lookup filter | 8/24 | 12 | 30 | 6 | 212,490 | $0.07844730 | $0.21735600 | $0.00980591 | $0.02716950 | 0 |
| classification · R1 · Original | 0/3 | 0 | 3 | 0 | 25,912 | $0.01374160 | $0.02749000 | Undefined | Undefined | 0 |
| classification · R1 · Lookup filter | 0/3 | 0 | 3 | 0 | 25,912 | $0.01374160 | $0.02749000 | Undefined | Undefined | 0 |
| classification · R2 · Original | 0/3 | 0 | 3 | 0 | 25,934 | $0.00796880 | $0.02757800 | Undefined | Undefined | 0 |
| classification · R2 · Lookup filter | 0/3 | 0 | 3 | 0 | 25,933 | $0.01373740 | $0.02757400 | Undefined | Undefined | 0 |
| classification · Both · Original | 0/6 | 0 | 6 | 0 | 51,846 | $0.02171040 | $0.05506800 | Undefined | Undefined | 0 |
| classification · Both · Lookup filter | 0/6 | 0 | 6 | 0 | 51,845 | $0.02747900 | $0.05506400 | Undefined | Undefined | 0 |
| writing · R1 · Original | 1/3 | 0 | 3 | 0 | 25,511 | $0.00944360 | $0.02611700 | $0.00944360 | $0.02611700 | 0 |
| writing · R1 · Lookup filter | 1/3 | 0 | 3 | 0 | 25,511 | $0.01232540 | $0.02611700 | $0.01232540 | $0.02611700 | 0 |
| writing · R2 · Original | 2/3 | 0 | 3 | 0 | 25,496 | $0.00938090 | $0.02605700 | $0.00469045 | $0.01302850 | 0 |
| writing · R2 · Lookup filter | 2/3 | 0 | 3 | 0 | 25,496 | $0.01226270 | $0.02605700 | $0.00613135 | $0.01302850 | 0 |
| writing · Both · Original | 3/6 | 0 | 6 | 0 | 51,007 | $0.01882450 | $0.05217400 | $0.00627483 | $0.01739133 | 0 |
| writing · Both · Lookup filter | 3/6 | 0 | 6 | 0 | 51,007 | $0.02458810 | $0.05217400 | $0.00819603 | $0.01739133 | 0 |
| all · R1 · Original | 5/21 | 0 | 30 | 9 | 260,509 | $0.09104200 | $0.27114100 | $0.01820840 | $0.05422820 | 0 |
| all · R1 · Lookup filter | 5/21 | 6 | 32 | 11 | 259,708 | $0.09619210 | $0.26973100 | $0.01923842 | $0.05394620 | 0 |
| all · R2 · Original | 6/21 | 0 | 30 | 9 | 260,700 | $0.09092340 | $0.27103500 | $0.01515390 | $0.04517250 | 0 |
| all · R2 · Lookup filter | 6/21 | 6 | 34 | 13 | 271,803 | $0.09990030 | $0.28518600 | $0.01665005 | $0.04753100 | 0 |
| all · Both · Original | 11/42 | 0 | 60 | 18 | 521,209 | $0.18196540 | $0.54217600 | $0.01654231 | $0.04928873 | 0 |
| all · Both · Lookup filter | 11/42 | 12 | 66 | 24 | 531,511 | $0.19609240 | $0.55491700 | $0.01782658 | $0.05044700 | 0 |

</details>

<details>
<summary>Language, starting folder and lookup selection</summary>

Each breakdown pools both rounds. Local means the task folder. Other means a different module. Selected and fallback lookups group each question by the offline filter decision in both setups. These overlapping groups are descriptive only.

| Group · setup | First and eventual | Shortened | Calls | Tools | Tokens | Spend | Full spend | Per success | Full per success | Missing |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| English · Original | 2/14 | 0 | 20 | 6 | 173,916 | $0.06228390 | $0.18118200 | $0.03114195 | $0.09059100 | 0 |
| English · Lookup filter | 2/14 | 2 | 20 | 6 | 169,218 | $0.06969420 | $0.17709300 | $0.03484710 | $0.08854650 | 0 |
| Spanish · Original | 7/14 | 0 | 20 | 6 | 174,127 | $0.05639110 | $0.18221200 | $0.00805587 | $0.02603029 | 0 |
| Spanish · Lookup filter | 7/14 | 4 | 26 | 12 | 204,588 | $0.07047570 | $0.21504000 | $0.01006796 | $0.03072000 | 0 |
| French · Original | 2/14 | 0 | 20 | 6 | 173,166 | $0.06329040 | $0.17878200 | $0.03164520 | $0.08939100 | 0 |
| French · Lookup filter | 2/14 | 6 | 20 | 6 | 157,705 | $0.05592250 | $0.16278400 | $0.02796125 | $0.08139200 | 0 |
| Local folder · Original | 4/14 | 0 | 20 | 6 | 174,686 | $0.06609440 | $0.18443000 | $0.01652360 | $0.04610750 | 0 |
| Local folder · Lookup filter | 4/14 | 4 | 20 | 6 | 163,978 | $0.06570700 | $0.17247400 | $0.01642675 | $0.04311850 | 0 |
| Project root · Original | 4/14 | 0 | 20 | 6 | 173,074 | $0.05012980 | $0.17895400 | $0.01253245 | $0.04473850 | 0 |
| Project root · Lookup filter | 4/14 | 4 | 26 | 12 | 203,898 | $0.06811350 | $0.21285600 | $0.01702837 | $0.05321400 | 0 |
| Other folder · Original | 3/14 | 0 | 20 | 6 | 173,449 | $0.06574120 | $0.17879200 | $0.02191373 | $0.05959733 | 0 |
| Other folder · Lookup filter | 3/14 | 4 | 20 | 6 | 163,635 | $0.06227190 | $0.16958700 | $0.02075730 | $0.05652900 | 0 |
| Selected lookups · Original | 4/12 | 0 | 12 | 0 | 100,982 | $0.03380120 | $0.10179800 | $0.00845030 | $0.02544950 | 0 |
| Selected lookups · Lookup filter | 4/12 | 12 | 18 | 6 | 111,432 | $0.03131460 | $0.11518200 | $0.00782865 | $0.02879550 | 0 |
| Fallback lookups · Original | 4/12 | 0 | 12 | 0 | 101,058 | $0.04424190 | $0.10217400 | $0.01106048 | $0.02554350 | 0 |
| Fallback lookups · Lookup filter | 4/12 | 0 | 12 | 0 | 101,058 | $0.04713270 | $0.10217400 | $0.01178317 | $0.02554350 | 0 |

</details>

## Claude Code

| Workload | Round | First and eventual | Gained | Lost | Savings | Full savings | Decision |
|---|---|---:|---:|---:|---:|---:|---|
| code | 1 | 0/3 → 0/3 | 0 | 0 | — | — | Inconclusive |
| code | 2 | 1/3 → 1/3 | 0 | 0 | — | — | Inconclusive |
| code | Both | 1/6 → 1/6 | 0 | 0 | — | — | Inconclusive |
| extraction | 1 | 7/12 → 8/12 | 1 | 0 | 33.99% | 33.92% | Target |
| extraction | 2 | 7/12 → 8/12 | 1 | 0 | 34.00% | 33.93% | Target |
| extraction | Both | 14/24 → 16/24 | 2 | 0 | 33.99% | 33.92% | Target |
| classification | 1 | 0/3 → 0/3 | 0 | 0 | — | — | Inconclusive |
| classification | 2 | 0/3 → 0/3 | 0 | 0 | — | — | Inconclusive |
| classification | Both | 0/6 → 0/6 | 0 | 0 | — | — | Inconclusive |
| writing | 1 | 2/3 → 2/3 | 0 | 0 | 0.00% | 0.00% | Miss |
| writing | 2 | 2/3 → 2/3 | 0 | 0 | 0.00% | 0.00% | Miss |
| writing | Both | 4/6 → 4/6 | 0 | 0 | 0.00% | 0.00% | Miss |
| all | 1 | 9/21 → 10/21 | 1 | 0 | — | — | Inconclusive |
| all | 2 | 10/21 → 11/21 | 1 | 0 | — | — | Inconclusive |
| all | Both | 19/42 → 21/42 | 2 | 0 | — | — | Inconclusive |

<details>
<summary>Calls and costs by workload and round</summary>

| Workload · round · setup | First and eventual | Shortened | Calls | Tools | Tokens | Spend | Full spend | Per success | Full per success | Missing |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| code · R1 · Original | 0/3 | 0 | 15 | 13 | Unknown | Unknown | Unknown | Undefined | Undefined | 1 |
| code · R1 · Lookup filter | 0/3 | 0 | 15 | 13 | Unknown | Unknown | Unknown | Undefined | Undefined | 1 |
| code · R2 · Original | 1/3 | 0 | 15 | 12 | Unknown | Unknown | Unknown | Unknown | Unknown | 1 |
| code · R2 · Lookup filter | 1/3 | 0 | 15 | 12 | Unknown | Unknown | Unknown | Unknown | Unknown | 1 |
| code · Both · Original | 1/6 | 0 | 30 | 25 | Unknown | Unknown | Unknown | Unknown | Unknown | 2 |
| code · Both · Lookup filter | 1/6 | 0 | 30 | 25 | Unknown | Unknown | Unknown | Unknown | Unknown | 2 |
| extraction · R1 · Original | 7/12 | 0 | 12 | 0 | 61,853 | $0.06220760 | $0.06242000 | $0.00888680 | $0.00891714 | 0 |
| extraction · R1 · Lookup filter | 8/12 | 6 | 12 | 0 | 46,598 | $0.04692860 | $0.04714100 | $0.00586608 | $0.00589263 | 0 |
| extraction · R2 · Original | 7/12 | 0 | 12 | 0 | 61,856 | $0.06223850 | $0.06243200 | $0.00889121 | $0.00891886 | 0 |
| extraction · R2 · Lookup filter | 8/12 | 6 | 12 | 0 | 46,598 | $0.04694750 | $0.04714100 | $0.00586844 | $0.00589263 | 0 |
| extraction · Both · Original | 14/24 | 0 | 24 | 0 | 123,709 | $0.12444610 | $0.12485200 | $0.00888901 | $0.00891800 | 0 |
| extraction · Both · Lookup filter | 16/24 | 12 | 24 | 0 | 93,196 | $0.09387610 | $0.09428200 | $0.00586726 | $0.00589263 | 0 |
| classification · R1 · Original | 0/3 | 0 | 3 | 0 | 16,572 | $0.01935450 | $0.01941300 | Undefined | Undefined | 0 |
| classification · R1 · Lookup filter | 0/3 | 0 | 3 | 0 | 16,572 | $0.01935450 | $0.01941300 | Undefined | Undefined | 0 |
| classification · R2 · Original | 0/3 | 0 | 3 | 0 | 16,572 | $0.01935540 | $0.01941300 | Undefined | Undefined | 0 |
| classification · R2 · Lookup filter | 0/3 | 0 | 3 | 0 | 16,572 | $0.01935540 | $0.01941300 | Undefined | Undefined | 0 |
| classification · Both · Original | 0/6 | 0 | 6 | 0 | 33,144 | $0.03870990 | $0.03882600 | Undefined | Undefined | 0 |
| classification · Both · Lookup filter | 0/6 | 0 | 6 | 0 | 33,144 | $0.03870990 | $0.03882600 | Undefined | Undefined | 0 |
| writing · R1 · Original | 2/3 | 0 | 3 | 0 | 15,731 | $0.01622240 | $0.01628000 | $0.00811120 | $0.00814000 | 0 |
| writing · R1 · Lookup filter | 2/3 | 0 | 3 | 0 | 15,731 | $0.01622240 | $0.01628000 | $0.00811120 | $0.00814000 | 0 |
| writing · R2 · Original | 2/3 | 0 | 3 | 0 | 15,731 | $0.01622240 | $0.01628000 | $0.00811120 | $0.00814000 | 0 |
| writing · R2 · Lookup filter | 2/3 | 0 | 3 | 0 | 15,731 | $0.01622240 | $0.01628000 | $0.00811120 | $0.00814000 | 0 |
| writing · Both · Original | 4/6 | 0 | 6 | 0 | 31,462 | $0.03244480 | $0.03256000 | $0.00811120 | $0.00814000 | 0 |
| writing · Both · Lookup filter | 4/6 | 0 | 6 | 0 | 31,462 | $0.03244480 | $0.03256000 | $0.00811120 | $0.00814000 | 0 |
| all · R1 · Original | 9/21 | 0 | 33 | 13 | Unknown | Unknown | Unknown | Unknown | Unknown | 1 |
| all · R1 · Lookup filter | 10/21 | 6 | 33 | 13 | Unknown | Unknown | Unknown | Unknown | Unknown | 1 |
| all · R2 · Original | 10/21 | 0 | 33 | 12 | Unknown | Unknown | Unknown | Unknown | Unknown | 1 |
| all · R2 · Lookup filter | 11/21 | 6 | 33 | 12 | Unknown | Unknown | Unknown | Unknown | Unknown | 1 |
| all · Both · Original | 19/42 | 0 | 66 | 25 | Unknown | Unknown | Unknown | Unknown | Unknown | 2 |
| all · Both · Lookup filter | 21/42 | 12 | 66 | 25 | Unknown | Unknown | Unknown | Unknown | Unknown | 2 |

</details>

<details>
<summary>Language, starting folder and lookup selection</summary>

Each breakdown pools both rounds. Local means the task folder. Other means a different module. Selected and fallback lookups group each question by the offline filter decision in both setups. These overlapping groups are descriptive only.

| Group · setup | First and eventual | Shortened | Calls | Tools | Tokens | Spend | Full spend | Per success | Full per success | Missing |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| English · Original | 5/14 | 0 | 24 | 11 | 134,755 | $0.09419860 | $0.14590000 | $0.01883972 | $0.02918000 | 0 |
| English · Lookup filter | 5/14 | 2 | 24 | 11 | 129,697 | $0.08909860 | $0.14080000 | $0.01781972 | $0.02816000 | 0 |
| Spanish · Original | 6/14 | 0 | 18 | 4 | Unknown | Unknown | Unknown | Unknown | Unknown | 2 |
| Spanish · Lookup filter | 6/14 | 4 | 18 | 4 | Unknown | Unknown | Unknown | Unknown | Unknown | 2 |
| French · Original | 8/14 | 0 | 24 | 10 | 133,823 | $0.09099890 | $0.14262200 | $0.01137486 | $0.01782775 | 0 |
| French · Lookup filter | 10/14 | 6 | 24 | 10 | 118,470 | $0.07543290 | $0.12705600 | $0.00754329 | $0.01270560 | 0 |
| Local folder · Original | 6/14 | 0 | 18 | 4 | Unknown | Unknown | Unknown | Unknown | Unknown | 2 |
| Local folder · Lookup filter | 8/14 | 4 | 18 | 4 | Unknown | Unknown | Unknown | Unknown | Unknown | 2 |
| Project root · Original | 8/14 | 0 | 24 | 10 | 134,118 | $0.09240660 | $0.14407200 | $0.01155083 | $0.01800900 | 0 |
| Project root · Lookup filter | 8/14 | 4 | 24 | 10 | 124,016 | $0.08250260 | $0.13416800 | $0.01031282 | $0.01677100 | 0 |
| Other folder · Original | 5/14 | 0 | 24 | 11 | 133,445 | $0.08852060 | $0.14024000 | $0.01770412 | $0.02804800 | 0 |
| Other folder · Lookup filter | 5/14 | 4 | 24 | 11 | 123,271 | $0.07830460 | $0.13002400 | $0.01566092 | $0.02600480 | 0 |
| Selected lookups · Original | 6/12 | 0 | 12 | 0 | 61,885 | $0.06231250 | $0.06250600 | $0.01038542 | $0.01041767 | 0 |
| Selected lookups · Lookup filter | 8/12 | 12 | 12 | 0 | 31,372 | $0.03174250 | $0.03193600 | $0.00396781 | $0.00399200 | 0 |
| Fallback lookups · Original | 8/12 | 0 | 12 | 0 | 61,824 | $0.06213360 | $0.06234600 | $0.00776670 | $0.00779325 | 0 |
| Fallback lookups · Lookup filter | 8/12 | 0 | 12 | 0 | 61,824 | $0.06213360 | $0.06234600 | $0.00776670 | $0.00779325 | 0 |

</details>
