// Output token counts for the paired runs in eval/reporter/README.md.
const reporterResults = [
  {
    "node": "v22.22.0",
    "encoding": "o200k_base",
    "samples": {
      "focus": [
        { "pass": 6, "fail": 0, "full": 170, "compact": 52 },
        { "pass": 6, "fail": 0, "full": 170, "compact": 52 },
        { "pass": 6, "fail": 0, "full": 170, "compact": 52 }
      ],
      "broader": [
        { "pass": 55, "fail": 0, "full": 1204, "compact": 53 },
        { "pass": 55, "fail": 0, "full": 1206, "compact": 53 },
        { "pass": 55, "fail": 0, "full": 1206, "compact": 53 }
      ],
      "mixed": [
        { "pass": 55, "fail": 1, "full": 1419, "compact": 267 },
        { "pass": 55, "fail": 1, "full": 1410, "compact": 265 },
        { "pass": 55, "fail": 1, "full": 1422, "compact": 267 }
      ],
      "failure": [
        { "pass": 0, "fail": 1, "full": 265, "compact": 265 },
        { "pass": 0, "fail": 1, "full": 265, "compact": 265 },
        { "pass": 0, "fail": 1, "full": 266, "compact": 266 }
      ]
    }
  },
  {
    "node": "v24.22.3",
    "encoding": "o200k_base",
    "samples": {
      "focus": [
        { "pass": 6, "fail": 0, "full": 170, "compact": 52 },
        { "pass": 6, "fail": 0, "full": 169, "compact": 52 },
        { "pass": 6, "fail": 0, "full": 169, "compact": 51 }
      ],
      "broader": [
        { "pass": 55, "fail": 0, "full": 1206, "compact": 53 },
        { "pass": 55, "fail": 0, "full": 1207, "compact": 53 },
        { "pass": 55, "fail": 0, "full": 1209, "compact": 53 }
      ],
      "mixed": [
        { "pass": 55, "fail": 1, "full": 1420, "compact": 268 },
        { "pass": 55, "fail": 1, "full": 1422, "compact": 268 },
        { "pass": 55, "fail": 1, "full": 1422, "compact": 266 }
      ],
      "failure": [
        { "pass": 0, "fail": 1, "full": 267, "compact": 267 },
        { "pass": 0, "fail": 1, "full": 267, "compact": 267 },
        { "pass": 0, "fail": 1, "full": 267, "compact": 267 }
      ]
    }
  }
];
