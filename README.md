# AI capacity planner

Turns headcount and AI usage into three answers: what AI will cost a month,
what peak load it has to handle, and the smallest model size that does the
job. It compares a cloud API with self-hosted GPUs and shows how cost grows
from 1x to 10x usage.

It comes in three parts that share one model:

- a website (`index.html`) where people change the inputs and see the
  results, chart and table update live;
- an HTTP API with an OpenAPI 3.1 document, for programs and agents;
- a JavaScript API on the website (`window.capacityPlanner`), for agents that
  drive a browser.

> **Every figure is an estimate, with no warranty.** Cloud API prices and the
> GPU hourly rate in `data/assumptions.json` come from vendors' price pages,
> each with the day it was last checked (`sources`). GPU throughput, model
> memory and token sizes are estimates. Every plan carries
> `data.freshness`, and the site warns when a source is over 30 days old.
> `npm run refresh-prices` (and a monthly GitHub Action) keeps the Claude API
> prices current without AI; see `DEPLOY.md`.

## Quick start

Needs Node 22 or later.

```sh
npm install
npm run dev          # website on http://localhost:5173
npm run serve:api    # HTTP API on http://localhost:8787 (set PORT to change)
npm test             # all tests
npm run check        # typecheck, lint, format check, tests with coverage gates
npm run build        # static site in dist/
```

## Calling the API

Live: website <https://capacity-planner-site.onrender.com>, API
<https://capacity-planner-api-uamx.onrender.com>. Swap the address below for the live one to call it.

```sh
curl -X POST http://localhost:8787/v1/plan \
  -H 'Content-Type: application/json' \
  -d '{"employees": 500, "shareUsingAi": 0.4, "promptsPerPersonPerDay": 10, "workType": "quick-chat"}'
```

- `docs/openapi.json` is the contract: every endpoint, schema, example and
  error. The built site serves it at `openapi.json` and renders it at
  `api.html`.
- `public/llms.txt` is a one-page guide for agents.
- All errors share one shape:
  `{"error": {"code", "message", "details": [{"field", "message"}]}}`.

| Method and path          | What it does                                           |
| ------------------------ | ------------------------------------------------------ |
| `POST /v1/plan`          | Plan from a JSON body of any inputs; the rest default. |
| `GET /v1/plan`           | The same, from query parameters.                       |
| `POST /v1/usage/summary` | Measure inputs from a gateway usage CSV (`text/csv`).  |
| `GET /v1/defaults`       | Default inputs.                                        |
| `GET /v1/assumptions`    | Prices, throughput and limits behind the figures.      |
| `GET /v1/health`         | Liveness.                                              |
| `GET /openapi.json`      | The OpenAPI document.                                  |

## How the numbers are worked out

With `E` employees, share `a` using AI, `p` prompts per person per day, `d`
working days and busiest-hour share `h`:

- prompts a month = `E × a × p × d`
- tokens a month = prompts × tokens per prompt (from the type of work, or
  measured from a usage file)
- peak requests a second = `E × a × p × h ÷ 3600`; peak output tokens a
  second = that × tokens out per prompt; with bursts = × burst factor
- cloud cost = tokens in × input price + tokens out × output price (prices per
  million tokens)
- GPUs per model copy = ceil(model memory ÷ one GPU's memory); one copy's
  throughput = GPUs per copy × per-GPU throughput × (1 − multi-GPU overhead
  when a copy spans more than one GPU)
- self-hosted GPUs = (ceil(burst output tokens a second ÷ one copy's
  throughput) + enough copies to hold the spare GPUs) × GPUs per copy (none
  when there is no load); cost = GPUs × $/hour × 730
- model size = the smallest size that meets the type of work's minimum
  quality tier and whose context window holds a prompt and its answer within
  the fill limit (50% by default)

The growth curve runs 1x to 10x in 0.5x steps and notes, for each size, where
self-hosting gets cheaper than the cloud and where one 8-GPU server is
outgrown.

## Layout

```
data/assumptions.json   dated prices, throughput and limits (edit these)
docs/openapi.json       API contract
src/core/               the model: pure functions, no I/O, no DOM
src/server/             Node HTTP API over the model
src/web/                website: view model, D3 chart, page wiring
test/                   Vitest tests, one file per module, plus contract,
                        spec-sync and whole-page tests
scripts/                sample usage file generator
public/                 llms.txt and sample-usage.csv, copied into the site
```

`src/core` knows nothing about HTTP or the browser, so the website, the HTTP
API and the browser API all return the same plan for the same inputs.

## Changing the assumptions

Edit `data/assumptions.json`, bump `version` and `asOf`, and set `status` to
`"sourced"` once the figures come from real price lists. The file is checked
on load (`src/core/assumptions.ts`); a bad value fails with a message naming
the field. People can also try other values in the website's Advanced panel
without changing the file.

## How it was built and tested

- Test-driven: each module's tests were written first and seen failing, then
  the code was written to pass them.
- TypeScript in strict mode (including `noUncheckedIndexedAccess` and
  `exactOptionalPropertyTypes`), ESLint with typescript-eslint's strict and
  stylistic type-checked rules, Prettier, following the Google TypeScript
  style guide where the tools allow.
- `test/openapi-contract.test.ts` validates the OpenAPI document and checks
  real API responses against its schemas; `test/spec-sync.test.ts` keeps its
  limits, enums and defaults equal to the code's.
- `test/page.test.ts` loads the real `index.html` in jsdom and drives it.
- Coverage gates: 90% lines, functions and statements, 85% branches.

## Known limits

- GPU throughput, model memory, the multi-GPU overhead and token sizes are
  estimates, not benchmarks; the GPU rate and context windows are checked by
  hand.
- Batching effects and the memory a long context needs at peak are not
  modelled beyond the per-copy memory figure.
- The security section is general guidance, not legal or compliance advice.
- The growth curve has 0.5x resolution, so crossover points are to the
  nearest half step.
- The PNG export (`src/web/chart-png.ts`) needs a real browser canvas and is
  not covered by automated tests.
- The static site cannot host the HTTP API; run `npm run serve:api` or deploy
  `src/server` to serve it. `DEPLOY.md` and `render.yaml` put both on Render.

## License

MIT. See `LICENSE`.
