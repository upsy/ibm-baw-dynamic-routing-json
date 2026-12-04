# `ibm-baw-dynamic-routing-json`

![IBM BAW Dynamic Routing Architecture](./docs/architecture.svg)

Versioned JSON route schema, publish-time graph validator, and ES5 `Pick next steps` server script for running sequential and parallel user-task routes inside **one fixed IBM Business Automation Workflow (BAW) process** — without deploying a new snapshot when business teams reorder steps.

👉 **Try the interactive Route Builder & parallel BPMN simulator in your browser:**  
**[Dynamic routing in IBM BAW: one process that follows a route the business edits](https://dragosiatan.com/writing/ibm-baw-dynamic-routing?utm_source=github&utm_medium=readme)**

---

## When to use this (and when not to)

| What the business changes | Use this instead |
| :--- | :--- |
| Only a threshold or team name (`amount > 10000`) | **Exposed Process Values (EPVs)** or dynamic team retrieval — stop there. |
| Complex multi-variable decision matrix returning an outcome | **IBM Operational Decision Manager (ODM)** / ADS decision service. |
| **Which user tasks run and in what order (sequential or side-by-side)** | **Versioned Route JSON + one generic BAW loop** (this repo). |

---

## Repository Contents

- [`route.schema.json`](./route.schema.json) — JSON Schema (2020-12) constraining route definitions to developer-approved task IDs and plain condition keys (never `eval()` expression strings).
- [`src/validate-route.mjs`](./src/validate-route.mjs) — Zero-dependency publish-time graph validator checking reachability from `start`, DAG acyclicity, valid targets, and terminal paths (`end` / `stop`).
- [`src/pick-next-steps.es5.js`](./src/pick-next-steps.es5.js) — Null-safe ES5 routing evaluation logic ready to adapt into an IBM BAW Server Script ahead of a parallel multi-instance linked process (`tw.local.steps[tw.system.step.counter]`).
- [`test/run-tests.mjs`](./test/run-tests.mjs) — Node test suite covering publish validation, parallel `Finance` + `IT Security` fan-out, join waiting, and `End` (branch) vs. `Stop` (case terminate) semantics.

---

## Run Tests Locally

Requires Node.js 18+ (zero external npm packages):

```bash
node test/run-tests.mjs
```

---

## Author & Related IBM BAW Guides

Built by **Dragoș Iatan** ([dragosiatan.com](https://dragosiatan.com?utm_source=github&utm_medium=readme)) — independent IBM BAW consultant.

- [Dynamic routing in IBM BAW (Interactive Route Builder + BPMN Runner)](https://dragosiatan.com/writing/ibm-baw-dynamic-routing?utm_source=github&utm_medium=readme)
- [Human in the loop for AI agents: put the approval in a workflow task (BAW 26.0 & Camunda 8.10)](https://dragosiatan.com/writing/human-in-the-loop-ai-agents-approval-task?utm_source=github&utm_medium=readme)
- [IBM BAW and IBM BPM end-of-support dates, version by version (AD26-1012)](https://dragosiatan.com/writing/ibm-baw-end-of-support-dates?utm_source=github&utm_medium=readme)

## License & Trademarks

Licensed under the [Apache License 2.0](./LICENSE). Independent practitioner project — see [TRADEMARKS.md](./TRADEMARKS.md).
