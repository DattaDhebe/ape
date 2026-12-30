# What did it cost to answer a new record?

[Study design and limitations](README.md) · [Explore results](https://dattadhebe.github.io/ape/reporter/recurring.html) · [Download usage](../../../docs/reporter/recurring.csv)

## Original project versus recurring instructions

First passes and tokens use **original / installed / recurring** order. Original has the existing project rule. Installed adds the normal APE coding rule. Recurring also selects a short read-only role for six approved instructions. All three use fresh answers. Task tokens include failed attempts and cache reads. Setup appears separately below.

| Agent and task | Tries each | First passes | Task tokens | Original per pass | Recurring per pass | Discounted reads | Full price | Both rounds and prices |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Codex · Extraction | 20 | 14 / 8 / 17 | 109146 / 111673 / 47624 | $0.0012103 | $0.0005943 | 50.90% less | 63.85% less | Reached 30% |
| Codex · Classification | 20 | 8 / 5 / 8 | 108147 / 110225 / 47251 | $0.0017260 | $0.0011835 | 31.43% less | 55.49% less | Inconclusive |
| Codex · Repair | 6 | 2 / 2 / 2 | 33518 / 34285 / 34158 | $0.0040165 | $0.0043266 | 7.72% more | 2.92% more | Below target |
| Codex · Writing | 6 | 5 / 5 / 4 | 32691 / 33164 / 33168 | $0.0010434 | $0.0012963 | 24.24% more | 26.54% more | Below target |
| Claude Code · Extraction | 20 | 18 / 10 / 18 | 32746 / 34646 / 18784 | $0.0009638 | $0.0007865 | 18.40% less | 40.72% less | Inconclusive |
| Claude Code · Classification | 20 | 10 / 8 / 13 | 32871 / 34464 / 18290 | $0.0018766 | $0.0010052 | 46.43% less | 58.66% less | Reached 30% |
| Claude Code · Repair | 6 | 3 / 2 / 2 | 10483 / 11748 / 11504 | $0.0041267 | $0.0073964 | 79.23% more | 78.97% more | Below target |
| Claude Code · Writing | 6 | 5 / 4 / 4 | 9955 / 10521 / 10525 | $0.0021494 | $0.0028390 | 32.08% more | 32.01% more | Below target |

Each attempt has a single response. First and eventual successes coincide. The costs include one warmup spread across 200 requests. No successes means the cost per success is undefined. All prices are estimates. The decision checks both rounds and the combined sample at both prices. Changes in the decision or a zero-pass round make the comparison inconclusive.

## Separate the two changes

Each comparison includes changed instructions and misses. A gained or lost pass refers to the same agent, task and round. Even when totals match, individual outcomes can change.

| Agent and task | Comparison | Gained | Lost | Discounted reads | Full price | Decision |
| --- | --- | --- | --- | --- | --- | --- |
| Codex · Extraction | Original → Recurring | 3 | 0 | 50.90% less | 63.85% less | Reached 30% |
| Codex · Extraction | Original → Installed | 0 | 6 | 112.62% more | 82.96% more | Below target |
| Codex · Extraction | Installed → Recurring | 9 | 0 | 76.91% less | 80.24% less | Reached 50% |
| Codex · Classification | Original → Recurring | 1 | 1 | 31.43% less | 55.49% less | Inconclusive |
| Codex · Classification | Original → Installed | 2 | 5 | 81.39% more | 64.87% more | Below target |
| Codex · Classification | Installed → Recurring | 5 | 2 | 62.20% less | 73.00% less | Inconclusive |
| Codex · Repair | Original → Recurring | 0 | 0 | 7.72% more | 2.92% more | Below target |
| Codex · Repair | Original → Installed | 0 | 0 | 14.05% more | 4.31% more | Below target |
| Codex · Repair | Installed → Recurring | 0 | 0 | 5.55% less | 1.33% less | Below target |
| Codex · Writing | Original → Recurring | 0 | 1 | 24.24% more | 26.54% more | Below target |
| Codex · Writing | Original → Installed | 1 | 1 | 0.91% less | 1.19% more | Below target |
| Codex · Writing | Installed → Recurring | 1 | 2 | 25.39% more | 25.06% more | Below target |
| Claude Code · Extraction | Original → Recurring | 0 | 0 | 18.40% less | 40.72% less | Inconclusive |
| Claude Code · Extraction | Original → Installed | 0 | 8 | 88.90% more | 90.66% more | Below target |
| Claude Code · Extraction | Installed → Recurring | 8 | 0 | 56.80% less | 68.91% less | Reached 50% |
| Claude Code · Classification | Original → Recurring | 3 | 0 | 46.43% less | 58.66% less | Reached 30% |
| Claude Code · Classification | Original → Installed | 0 | 2 | 22.53% more | 27.82% more | Below target |
| Claude Code · Classification | Installed → Recurring | 5 | 0 | 56.28% less | 67.66% less | Reached 50% |
| Claude Code · Repair | Original → Recurring | 0 | 1 | 79.23% more | 78.97% more | Below target |
| Claude Code · Repair | Original → Installed | 0 | 1 | 91.06% more | 90.69% more | Below target |
| Claude Code · Repair | Installed → Recurring | 1 | 1 | 6.19% less | 6.15% less | Below target |
| Claude Code · Writing | Original → Recurring | 0 | 1 | 32.08% more | 32.01% more | Below target |
| Claude Code · Writing | Original → Installed | 0 | 1 | 31.89% more | 31.82% more | Below target |
| Claude Code · Writing | Installed → Recurring | 0 | 0 | 0.14% more | 0.14% more | Below target |

## Round by round

Each cell with three counts follows original / installed / recurring order. The price changes and individual losses compare recurring with original. Task IDs end with a slash and round number. Changed English requirements are e4-1 and c4-1.

| Agent and task | Round | Passes | Short roles | Discounted reads | Full price | Gained | Lost |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Codex · Extraction | 1 | 7 / 4 / 8 | 9 | 38.95% less | 61.56% less | e3-3/1 | — |
| Codex · Extraction | 2 | 7 / 4 / 9 | 9 | 61.52% less | 65.88% less | e3-3/2, e3-1/2 | — |
| Codex · Classification | 1 | 4 / 2 / 5 | 9 | 55.43% less | 64.44% less | c1-3/1 | — |
| Codex · Classification | 2 | 4 / 3 / 3 | 9 | 8.65% more | 40.58% less | — | c3-2/2 |
| Codex · Repair | 1 | 1 / 1 / 1 | 0 | 10.12% more | 3.45% more | — | — |
| Codex · Repair | 2 | 1 / 1 / 1 | 0 | 5.37% more | 2.40% more | — | — |
| Codex · Writing | 1 | 2 / 2 / 2 | 0 | 0.09% more | 1.36% more | — | — |
| Codex · Writing | 2 | 3 / 3 / 2 | 0 | 48.04% more | 51.66% more | — | w1/2 |
| Claude Code · Extraction | 1 | 9 / 5 / 9 | 9 | 18.40% less | 40.72% less | — | — |
| Claude Code · Extraction | 2 | 9 / 5 / 9 | 9 | 18.39% less | 40.72% less | — | — |
| Claude Code · Classification | 1 | 5 / 4 / 6 | 9 | 40.34% less | 54.42% less | c1-3/1 | — |
| Claude Code · Classification | 2 | 5 / 4 / 7 | 9 | 51.63% less | 62.29% less | c1-3/2, c1-1/2 | — |
| Claude Code · Repair | 1 | 1 / 1 / 1 | 0 | 4.11% more | 4.07% more | — | — |
| Claude Code · Repair | 2 | 2 / 1 / 1 | 0 | 175.65% more | 174.90% more | — | r1/2 |
| Claude Code · Writing | 1 | 3 / 2 / 2 | 0 | 58.70% more | 58.61% more | — | w2/1 |
| Claude Code · Writing | 2 | 2 / 2 / 2 | 0 | 5.53% more | 5.47% more | — | — |

## Language breakdown

These slices describe a few specific records. Each language uses a different task. The English counts include the two changes of requirement. They cannot establish a language effect.

| Agent and task | Language | Tries each | Passes | Task tokens | Discounted reads | Full price |
| --- | --- | --- | --- | --- | --- | --- |
| Codex · Extraction | English | 8 | 8 / 8 / 8 | 43198 / 43862 / 23006 | 5.64% less | 45.97% less |
| Codex · Extraction | Spanish | 6 | 6 / 0 / 6 | 32584 / 33564 / 12226 | 46.59% less | 61.36% less |
| Codex · Extraction | Japanese | 6 | 0 / 0 / 3 | 33364 / 34247 / 12392 | Undefined | Undefined |
| Codex · Classification | English | 8 | 0 / 0 / 1 | 43125 / 43890 / 22794 | Undefined | Undefined |
| Codex · Classification | Spanish | 6 | 4 / 5 / 4 | 32450 / 32950 / 12092 | 52.46% less | 62.31% less |
| Codex · Classification | Japanese | 6 | 4 / 0 / 3 | 32572 / 33385 / 12365 | 42.28% more | 46.95% less |
| Codex · Repair | English | 2 | 0 / 0 / 0 | 11218 / 11401 / 11441 | Undefined | Undefined |
| Codex · Repair | Spanish | 2 | 0 / 0 / 0 | 11226 / 11636 / 11469 | Undefined | Undefined |
| Codex · Repair | Japanese | 2 | 2 / 2 / 2 | 11074 / 11248 / 11248 | 2.36% more | 1.71% more |
| Codex · Writing | English | 2 | 2 / 1 / 1 | 10842 / 11003 / 11003 | 99.68% more | 102.64% more |
| Codex · Writing | Spanish | 2 | 1 / 2 / 1 | 10896 / 11059 / 11057 | 0.15% less | 1.31% more |
| Codex · Writing | Japanese | 2 | 2 / 2 / 2 | 10953 / 11102 / 11108 | 1.41% less | 1.08% more |
| Claude Code · Extraction | English | 8 | 8 / 8 / 8 | 12894 / 13638 / 8364 | 9.06% more | 33.62% less |
| Claude Code · Extraction | Spanish | 6 | 6 / 1 / 6 | 9844 / 10422 / 5128 | 34.41% less | 45.66% less |
| Claude Code · Extraction | Japanese | 6 | 4 / 1 / 4 | 10008 / 10586 / 5292 | 34.13% less | 44.98% less |
| Claude Code · Classification | English | 8 | 0 / 0 / 3 | 12912 / 13790 / 8166 | Undefined | Undefined |
| Claude Code · Classification | Spanish | 6 | 4 / 4 / 4 | 10117 / 10272 / 4998 | 52.85% less | 55.27% less |
| Claude Code · Classification | Japanese | 6 | 6 / 4 / 6 | 9842 / 10402 / 5126 | 37.21% less | 47.35% less |
| Claude Code · Repair | English | 2 | 1 / 1 / 0 | 3615 / 4508 / 4264 | Undefined | Undefined |
| Claude Code · Repair | Spanish | 2 | 0 / 0 / 0 | 3378 / 3564 / 3564 | Undefined | Undefined |
| Claude Code · Repair | Japanese | 2 | 2 / 1 / 2 | 3490 / 3676 / 3676 | 4.77% more | 4.73% more |
| Claude Code · Writing | English | 2 | 2 / 2 / 2 | 3268 / 3454 / 3454 | 5.40% more | 5.34% more |
| Claude Code · Writing | Spanish | 2 | 1 / 0 / 0 | 3316 / 3504 / 3501 | Undefined | Undefined |
| Claude Code · Writing | Japanese | 2 | 2 / 2 / 2 | 3371 / 3563 / 3570 | 6.44% more | 6.37% more |

## Token accounting

The four token classes are disjoint. The warmup column gives average spend per block at discounted read prices before allocation. First-pass counts include replies that fail formatting or return a wrong value.

| Agent and task | Setup | Passes | Fresh | Read | Write | Output | Warmup | Per pass | Full price |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Codex · Extraction | Original | 14/20 | 1414 | 106648 | 0 | 1084 | $0.0053000 | $0.0012103 | $0.0080663 |
| Codex · Extraction | Installed | 8/20 | 1414 | 108308 | 0 | 1951 | $0.0053830 | $0.0025734 | $0.0147580 |
| Codex · Extraction | Recurring | 17/20 | 3299 | 43855 | 0 | 470 | $0.0053830 | $0.0005943 | $0.0029160 |
| Codex · Classification | Original | 8/20 | 1320 | 106500 | 0 | 327 | $0.0053000 | $0.0017260 | $0.0137073 |
| Codex · Classification | Installed | 5/20 | 1320 | 108160 | 0 | 745 | $0.0053830 | $0.0031309 | $0.0225997 |
| Codex · Classification | Recurring | 8/20 | 3203 | 43709 | 0 | 339 | $0.0053830 | $0.0011835 | $0.0061008 |
| Codex · Repair | Original | 2/6 | 882 | 31680 | 0 | 956 | $0.0053000 | $0.0040165 | $0.0182725 |
| Codex · Repair | Installed | 2/6 | 882 | 32178 | 0 | 1225 | $0.0053830 | $0.0045806 | $0.0190607 |
| Codex · Repair | Recurring | 2/6 | 882 | 32178 | 0 | 1098 | $0.0053830 | $0.0043266 | $0.0188067 |
| Codex · Writing | Original | 5/6 | 718 | 31680 | 0 | 293 | $0.0053000 | $0.0010434 | $0.0067458 |
| Codex · Writing | Installed | 5/6 | 718 | 32178 | 0 | 268 | $0.0053830 | $0.0010339 | $0.0068259 |
| Codex · Writing | Recurring | 4/6 | 718 | 32178 | 0 | 272 | $0.0053830 | $0.0012963 | $0.0085364 |
| Claude Code · Extraction | Original | 18/20 | 13493 | 18797 | 0 | 456 | $0.0015120 | $0.0009638 | $0.0019036 |
| Claude Code · Extraction | Installed | 10/20 | 14051 | 20099 | 0 | 496 | $0.0016050 | $0.0018205 | $0.0036295 |
| Claude Code · Extraction | Recurring | 18/20 | 11488 | 6840 | 0 | 456 | $0.0016050 | $0.0007865 | $0.0011285 |
| Claude Code · Classification | Original | 10/20 | 13430 | 18610 | 0 | 831 | $0.0015120 | $0.0018766 | $0.0035515 |
| Claude Code · Classification | Installed | 8/20 | 13988 | 19912 | 0 | 564 | $0.0016050 | $0.0022995 | $0.0045396 |
| Claude Code · Classification | Recurring | 13/20 | 11391 | 6687 | 0 | 212 | $0.0016050 | $0.0010052 | $0.0014682 |
| Claude Code · Repair | Original | 3/6 | 9702 | 126 | 0 | 655 | $0.0015120 | $0.0041267 | $0.0041645 |
| Claude Code · Repair | Installed | 2/6 | 10260 | 126 | 0 | 1362 | $0.0016050 | $0.0078844 | $0.0079411 |
| Claude Code · Repair | Recurring | 2/6 | 10260 | 126 | 0 | 1118 | $0.0016050 | $0.0073964 | $0.0074531 |
| Claude Code · Writing | Original | 5/6 | 9541 | 127 | 0 | 287 | $0.0015120 | $0.0021494 | $0.0021723 |
| Claude Code · Writing | Installed | 4/6 | 10099 | 127 | 0 | 295 | $0.0016050 | $0.0028350 | $0.0028635 |
| Claude Code · Writing | Recurring | 4/6 | 10099 | 127 | 0 | 299 | $0.0016050 | $0.0028390 | $0.0028675 |

## All warmups

| Agent | Round | Setup | Fresh | Read | Write | Output | Spend |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Codex | 1 | Original | 5292 | 0 | 0 | 2 | $0.0053000 |
| Codex | 1 | Installed | 5375 | 0 | 0 | 2 | $0.0053830 |
| Codex | 1 | Recurring | 5376 | 0 | 0 | 2 | $0.0053840 |
| Claude Code | 1 | Original | 1504 | 0 | 0 | 2 | $0.0015120 |
| Claude Code | 1 | Installed | 1597 | 0 | 0 | 2 | $0.0016050 |
| Claude Code | 1 | Recurring | 1597 | 0 | 0 | 2 | $0.0016050 |
| Claude Code | 2 | Recurring | 1597 | 0 | 0 | 2 | $0.0016050 |
| Claude Code | 2 | Installed | 1597 | 0 | 0 | 2 | $0.0016050 |
| Claude Code | 2 | Original | 1504 | 0 | 0 | 2 | $0.0015120 |
| Codex | 2 | Recurring | 5374 | 0 | 0 | 2 | $0.0053820 |
| Codex | 2 | Installed | 5375 | 0 | 0 | 2 | $0.0053830 |
| Codex | 2 | Original | 5292 | 0 | 0 | 2 | $0.0053000 |
