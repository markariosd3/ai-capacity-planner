import SwaggerParser from '@apidevtools/swagger-parser';
import Ajv2020 from 'ajv/dist/2020';
import addFormats from 'ajv-formats';
import {createServer, type Server} from 'node:http';
import type {AddressInfo} from 'node:net';
import type {OpenAPIV3_1} from 'openapi-types';
import {afterAll, beforeAll, describe, expect, it} from 'vitest';
import spec from '../docs/openapi.json';
import {DEFAULT_ASSUMPTIONS} from '../src/core/assumptions';
import {createApiHandler} from '../src/server/api';

/**
 * Calls the real server with the examples in docs/openapi.json and checks each
 * response against the schema the document promises, so the docs cannot drift
 * from the code.
 */

let server: Server;
let base: string;
let doc: OpenAPIV3_1.Document;
const ajv = new Ajv2020({strict: false, allErrors: true});
addFormats(ajv);

beforeAll(async () => {
  doc = (await SwaggerParser.dereference(
    structuredClone(spec) as unknown as OpenAPIV3_1.Document,
  )) as OpenAPIV3_1.Document;
  const handler = createApiHandler({assumptions: DEFAULT_ASSUMPTIONS});
  server = createServer((req, res) => void handler(req, res));
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
});

function operation(
  path: string,
  method: 'get' | 'post',
): OpenAPIV3_1.OperationObject {
  const op = doc.paths?.[path]?.[method];
  if (!op) throw new Error(`${method} ${path} is not documented.`);
  return op;
}

function responseSchema(
  op: OpenAPIV3_1.OperationObject,
  status: string,
): object {
  const response = op.responses?.[status] as
    OpenAPIV3_1.ResponseObject | undefined;
  const schema = response?.content?.['application/json']?.schema;
  if (!schema) throw new Error(`No JSON schema for ${status}.`);
  return schema;
}

async function expectMatches(
  res: Response,
  op: OpenAPIV3_1.OperationObject,
): Promise<void> {
  const status = String(res.status);
  const validate = ajv.compile(responseSchema(op, status));
  const body: unknown = await res.json();
  const valid = validate(body);
  expect(valid ? [] : validate.errors).toEqual([]);
}

describe('OpenAPI document', () => {
  it('is a valid OpenAPI 3.1 document', async () => {
    await expect(
      SwaggerParser.validate(
        structuredClone(spec) as unknown as OpenAPIV3_1.Document,
      ),
    ).resolves.toBeTruthy();
  });

  it('gives every operation an id, a summary and a 200 response', () => {
    for (const [path, item] of Object.entries(doc.paths ?? {})) {
      for (const method of ['get', 'post'] as const) {
        const op = item?.[method];
        if (!op) continue;
        expect(op.operationId, `${method} ${path}`).toBeTruthy();
        expect(op.summary, `${method} ${path}`).toBeTruthy();
        expect(op.responses['200'], `${method} ${path}`).toBeTruthy();
      }
    }
  });
});

describe('responses match the document', () => {
  it('POST /v1/plan with each documented example', async () => {
    const op = operation('/v1/plan', 'post');
    const content = (op.requestBody as OpenAPIV3_1.RequestBodyObject).content;
    const examples = content['application/json']?.examples ?? {};
    expect(Object.keys(examples).length).toBeGreaterThan(0);
    for (const example of Object.values(examples)) {
      const res = await fetch(`${base}/v1/plan`, {
        method: 'POST',
        headers: {'content-type': 'application/json'},
        body: JSON.stringify((example as OpenAPIV3_1.ExampleObject).value),
      });
      expect(res.status).toBe(200);
      await expectMatches(res, op);
    }
  });

  it('POST /v1/plan error shape for invalid input', async () => {
    const res = await fetch(`${base}/v1/plan`, {
      method: 'POST',
      headers: {'content-type': 'application/json'},
      body: JSON.stringify({employees: 0}),
    });
    expect(res.status).toBe(400);
    await expectMatches(res, operation('/v1/plan', 'post'));
  });

  it('GET /v1/plan', async () => {
    const res = await fetch(`${base}/v1/plan?employees=1000&hosting=cloud`);
    await expectMatches(res, operation('/v1/plan', 'get'));
  });

  it('POST /v1/usage/summary with the documented example', async () => {
    const op = operation('/v1/usage/summary', 'post');
    const content = (op.requestBody as OpenAPIV3_1.RequestBodyObject).content;
    const res = await fetch(`${base}/v1/usage/summary?employees=50`, {
      method: 'POST',
      headers: {'content-type': 'text/csv'},
      body: content['text/csv']?.example as string,
    });
    expect(res.status).toBe(200);
    await expectMatches(res, op);
  });

  it.each(['/v1/defaults', '/v1/assumptions', '/v1/health', '/openapi.json'])(
    'GET %s',
    async (path) => {
      const res = await fetch(`${base}${path}`);
      expect(res.status).toBe(200);
      await expectMatches(res, operation(path, 'get'));
    },
  );
});
