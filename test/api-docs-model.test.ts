import {describe, expect, it} from 'vitest';
import type {OpenAPIV3_1} from 'openapi-types';
import spec from '../docs/openapi.json';
import {curlExample, docOperations} from '../src/web/api-docs-model';

const document = spec as unknown as OpenAPIV3_1.Document;

describe('docOperations', () => {
  const operations = docOperations(document);

  it('lists every operation in the spec', () => {
    expect(operations.map((o) => `${o.method} ${o.path}`)).toEqual([
      'POST /v1/plan',
      'GET /v1/plan',
      'POST /v1/usage/summary',
      'GET /v1/defaults',
      'GET /v1/assumptions',
      'GET /v1/health',
      'GET /openapi.json',
    ]);
  });

  it('carries named request examples and error examples', () => {
    const plan = operations.find((o) => o.id === 'createPlan');
    expect(plan?.requestExamples.map((e) => e.title)).toContain(
      'The four simple inputs',
    );
    const bad = plan?.responses.find((r) => r.status === '400');
    expect(bad?.example).toContain('invalid_input');
  });

  it('builds a POST curl command with the first example as the body', () => {
    const plan = operations.find((o) => o.id === 'createPlan');
    expect(plan?.curl).toContain(
      "curl -X POST 'https://capacity-planner-api-uamx.onrender.com/v1/plan'",
    );
    expect(plan?.curl).toContain("'Content-Type: application/json'");
    expect(plan?.curl).toContain('"employees": 500');
  });
});

describe('curlExample', () => {
  it('quotes single quotes in the body for the shell', () => {
    const command = curlExample('http://x', 'post', '/p', {
      title: 't',
      mediaType: 'text/plain',
      body: "it's",
    });
    expect(command).toContain(`'it'\\''s'`);
  });

  it('makes a plain GET', () => {
    expect(curlExample('http://x', 'get', '/v1/health', undefined)).toBe(
      "curl 'http://x/v1/health'",
    );
  });
});
