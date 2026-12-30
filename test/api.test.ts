import {createServer, type Server} from 'node:http';
import type {AddressInfo} from 'node:net';
import {afterAll, beforeAll, describe, expect, it, vi} from 'vitest';
import type {Assumptions} from '../src/core/types';
import {createApiHandler} from '../src/server/api';
import {TEST_ASSUMPTIONS} from './fixtures/assumptions';

let server: Server;
let base: string;

beforeAll(async () => {
  const handler = createApiHandler({
    assumptions: TEST_ASSUMPTIONS,
    maxBodyBytes: 2048,
  });
  server = createServer((req, res) => void handler(req, res));
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
});

function postJson(path: string, body: unknown): Promise<Response> {
  return fetch(`${base}${path}`, {
    method: 'POST',
    headers: {'content-type': 'application/json'},
    body: JSON.stringify(body),
  });
}

describe('GET /v1/health', () => {
  it('says the service is up', async () => {
    const res = await fetch(`${base}/v1/health`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({status: 'ok'});
  });

  it('answers HEAD too, for uptime monitors, with no body', async () => {
    const res = await fetch(`${base}/v1/health`, {method: 'HEAD'});
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe(
      'application/json; charset=utf-8',
    );
    expect(await res.text()).toBe('');
  });
});

describe('POST /v1/plan', () => {
  it('returns a plan using defaults for anything left out', async () => {
    const res = await postJson('/v1/plan', {employees: 1000});
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe(
      'application/json; charset=utf-8',
    );
    const plan = (await res.json()) as {
      inputs: {employees: number};
      volume: {promptsPerMonth: number};
      isEstimate: boolean;
    };
    expect(plan.inputs.employees).toBe(1000);
    expect(plan.volume.promptsPerMonth).toBe(84_000);
    expect(plan.isEstimate).toBe(true);
  });

  it('rejects bad inputs with every problem listed', async () => {
    const res = await postJson('/v1/plan', {employees: -5, workType: 'x'});
    expect(res.status).toBe(400);
    const body = (await res.json()) as {
      error: {code: string; details: {field: string}[]};
    };
    expect(body.error.code).toBe('invalid_input');
    expect(body.error.details.map((d) => d.field)).toEqual([
      'employees',
      'workType',
    ]);
  });

  it('rejects a body that is not JSON', async () => {
    const res = await fetch(`${base}/v1/plan`, {
      method: 'POST',
      headers: {'content-type': 'application/json'},
      body: '{employees: 5',
    });
    expect(res.status).toBe(400);
    expect(((await res.json()) as {error: {code: string}}).error.code).toBe(
      'invalid_json',
    );
  });

  it('treats an empty body as all defaults', async () => {
    const res = await fetch(`${base}/v1/plan`, {
      method: 'POST',
      headers: {'content-type': 'application/json'},
    });
    expect(res.status).toBe(200);
  });

  it('rejects other content types', async () => {
    const res = await fetch(`${base}/v1/plan`, {
      method: 'POST',
      headers: {'content-type': 'text/plain'},
      body: '{}',
    });
    expect(res.status).toBe(415);
  });

  it('rejects a body over the size limit', async () => {
    const res = await postJson('/v1/plan', {pad: 'x'.repeat(4096)});
    expect(res.status).toBe(413);
  });
});

describe('GET /v1/plan', () => {
  it('reads inputs from the query string', async () => {
    const res = await fetch(
      `${base}/v1/plan?employees=100&workType=coding&growthMultipliers=1,3` +
        '&tokensInPerPrompt=900&tokensOutPerPrompt=100',
    );
    expect(res.status).toBe(200);
    const plan = (await res.json()) as {
      inputs: {
        employees: number;
        workType: string;
        growthMultipliers: number[];
        tokenProfile: unknown;
      };
    };
    expect(plan.inputs).toMatchObject({
      employees: 100,
      workType: 'coding',
      growthMultipliers: [1, 3],
      tokenProfile: {tokensInPerPrompt: 900, tokensOutPerPrompt: 100},
    });
  });

  it('rejects a query value that is not a number', async () => {
    const res = await fetch(`${base}/v1/plan?employees=lots`);
    expect(res.status).toBe(400);
  });

  it('rejects only one of the two token sizes', async () => {
    const res = await fetch(`${base}/v1/plan?tokensInPerPrompt=900`);
    expect(res.status).toBe(400);
  });

  it('rejects a repeated query parameter', async () => {
    const res = await fetch(`${base}/v1/plan?employees=1&employees=2`);
    expect(res.status).toBe(400);
  });
});

describe('GET /v1/defaults and /v1/assumptions', () => {
  it('returns the default inputs', async () => {
    const res = await fetch(`${base}/v1/defaults`);
    expect(((await res.json()) as {employees: number}).employees).toBe(500);
  });

  it('returns the dated assumptions', async () => {
    const res = await fetch(`${base}/v1/assumptions`);
    expect(((await res.json()) as {asOf: string}).asOf).toBe('2026-12-16');
  });
});

describe('POST /v1/usage/summary', () => {
  const csv = [
    'user,timestamp,tokens_in,tokens_out',
    'ana,2026-12-01T09:05:00Z,1000,200',
    'ben,2026-12-01T09:10:00Z,3000,400',
    'ben,bad,1,1',
  ].join('\n');

  it('measures the file and reports bad rows', async () => {
    const res = await fetch(`${base}/v1/usage/summary?employees=10`, {
      method: 'POST',
      headers: {'content-type': 'text/csv'},
      body: csv,
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      summary: {activeUsers: number};
      rowErrors: {line: number}[];
      inputs: {shareUsingAi: number};
    };
    expect(body.summary.activeUsers).toBe(2);
    expect(body.rowErrors).toEqual([
      {line: 4, message: 'timestamp is not a date and time.'},
    ]);
    expect(body.inputs.shareUsingAi).toBe(0.2);
  });

  it('answers 422 when no row is usable', async () => {
    const res = await fetch(`${base}/v1/usage/summary`, {
      method: 'POST',
      headers: {'content-type': 'text/csv'},
      body: 'user,timestamp\n',
    });
    expect(res.status).toBe(422);
  });
});

describe('errors and protocol', () => {
  it('answers 404 with JSON for an unknown path', async () => {
    const res = await fetch(`${base}/v2/nothing`);
    expect(res.status).toBe(404);
    expect(((await res.json()) as {error: {code: string}}).error.code).toBe(
      'not_found',
    );
  });

  it('answers 405 and lists allowed methods', async () => {
    const res = await fetch(`${base}/v1/health`, {method: 'DELETE'});
    expect(res.status).toBe(405);
    expect(res.headers.get('allow')).toBe('GET, HEAD, OPTIONS');
  });

  it('allows calls from any web page', async () => {
    const res = await fetch(`${base}/v1/plan`, {method: 'OPTIONS'});
    expect(res.status).toBe(204);
    expect(res.headers.get('access-control-allow-origin')).toBe('*');
    expect(res.headers.get('access-control-allow-methods')).toBe(
      'GET, POST, OPTIONS',
    );
  });

  it('serves its own OpenAPI document', async () => {
    const res = await fetch(`${base}/openapi.json`);
    expect(res.status).toBe(200);
    expect(((await res.json()) as {openapi: string}).openapi).toMatch(/^3\./);
  });
});

describe('unexpected failures', () => {
  it('answers 500 with the error shape and logs the cause', async () => {
    const logError = vi.fn();
    const broken = {} as unknown as Assumptions;
    const handler = createApiHandler({assumptions: broken, logError});
    const failing = createServer((req, res) => void handler(req, res));
    await new Promise<void>((resolve) =>
      failing.listen(0, '127.0.0.1', resolve),
    );
    const port = (failing.address() as AddressInfo).port;
    try {
      const res = await fetch(`http://127.0.0.1:${port}/v1/plan`);
      expect(res.status).toBe(500);
      expect(await res.json()).toEqual({
        error: {
          code: 'internal_error',
          message: 'Something went wrong.',
          details: [],
        },
      });
      expect(logError).toHaveBeenCalledOnce();
    } finally {
      await new Promise((resolve) => failing.close(resolve));
    }
  });
});
