import type {IncomingMessage, ServerResponse} from 'node:http';
import openApiDocument from '../../docs/openapi.json';
import {DEFAULT_INPUTS, resolveInputs} from '../core/inputs';
import {createPlan} from '../core/plan';
import type {Assumptions, PlanInputs} from '../core/types';
import {applyUsage, parseUsageCsv, summarizeUsage} from '../core/usage';
import {HttpError} from './http-error';
import {queryToInputs} from './query';

export interface ApiOptions {
  readonly assumptions: Assumptions;
  /** Largest request body accepted, in bytes. */
  readonly maxBodyBytes?: number;
  /** Told about unexpected failures (500s). Defaults to console.error. */
  readonly logError?: (error: unknown) => void;
}

const DEFAULT_MAX_BODY_BYTES = 5 * 1024 * 1024;

const CORS_HEADERS: Readonly<Record<string, string>> = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
  'access-control-allow-headers': 'content-type',
};

interface Request {
  readonly method: string;
  readonly url: URL;
  readonly contentType: string;
  readBody(): Promise<string>;
}

type Handler = (request: Request) => Promise<unknown>;
type Routes = Readonly<
  Record<string, Readonly<Partial<Record<string, Handler>>>>
>;

function sendJson(
  res: ServerResponse,
  status: number,
  body: unknown,
  headers: Readonly<Record<string, string>> = {},
  withBody = true,
): void {
  res.writeHead(status, {
    ...CORS_HEADERS,
    ...headers,
    'content-type': 'application/json; charset=utf-8',
  });
  res.end(withBody ? JSON.stringify(body) : undefined);
}

function readBody(req: IncomingMessage, maxBytes: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(
          new HttpError(
            413,
            'payload_too_large',
            `Body is over ${maxBytes} bytes.`,
          ),
        );
        req.resume();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      resolve(Buffer.concat(chunks).toString('utf8'));
    });
    req.on('error', reject);
  });
}

function requireContentType(request: Request, expected: string): void {
  if (request.contentType !== expected) {
    throw new HttpError(
      415,
      'unsupported_media_type',
      `Send the body as ${expected}.`,
    );
  }
}

function parseJson(text: string): unknown {
  if (text.trim() === '') return {};
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new HttpError(400, 'invalid_json', 'The body is not valid JSON.');
  }
}

function resolveOrThrow(raw: unknown): PlanInputs {
  const resolved = resolveInputs(raw);
  if (!resolved.ok) {
    throw new HttpError(
      400,
      'invalid_input',
      'Some inputs are not valid.',
      resolved.errors,
    );
  }
  return resolved.value;
}

function inputsFromQuery(url: URL): unknown {
  const query = queryToInputs(url.searchParams);
  if (!query.ok) {
    throw new HttpError(
      400,
      'invalid_input',
      'Some inputs are not valid.',
      query.error,
    );
  }
  return query.value;
}

function buildRoutes(assumptions: Assumptions): Routes {
  return {
    '/v1/health': {GET: () => Promise.resolve({status: 'ok'})},
    '/v1/defaults': {GET: () => Promise.resolve(DEFAULT_INPUTS)},
    '/v1/assumptions': {GET: () => Promise.resolve(assumptions)},
    '/openapi.json': {GET: () => Promise.resolve(openApiDocument)},
    '/v1/plan': {
      GET: (request) =>
        Promise.resolve(
          createPlan(resolveOrThrow(inputsFromQuery(request.url)), assumptions),
        ),
      POST: async (request) => {
        requireContentType(request, 'application/json');
        const raw = parseJson(await request.readBody());
        return createPlan(resolveOrThrow(raw), assumptions);
      },
    },
    '/v1/usage/summary': {
      POST: async (request) => {
        requireContentType(request, 'text/csv');
        const inputs = resolveOrThrow(inputsFromQuery(request.url));
        const parsed = parseUsageCsv(await request.readBody());
        const summary = summarizeUsage(parsed.records);
        if (!summary.ok) {
          throw new HttpError(422, 'no_usable_rows', summary.error, [
            ...parsed.errors.map((e) => ({
              field: `line ${e.line}`,
              message: e.message,
            })),
          ]);
        }
        return {
          summary: summary.value,
          rowErrors: parsed.errors,
          inputs: applyUsage(inputs, summary.value),
        };
      },
    },
  };
}

function allowHeader(
  methods: Readonly<Partial<Record<string, Handler>>>,
): string {
  const names = Object.keys(methods);
  if ('GET' in methods) names.splice(names.indexOf('GET') + 1, 0, 'HEAD');
  return [...names, 'OPTIONS'].join(', ');
}

function findHandler(routes: Routes, request: Request): Handler {
  const methods = routes[request.url.pathname];
  if (!methods) {
    throw new HttpError(
      404,
      'not_found',
      `No route for ${request.url.pathname}.`,
    );
  }
  // HEAD runs the GET handler; the body is dropped when the answer is sent.
  const method = request.method === 'HEAD' ? 'GET' : request.method;
  const handler = methods[method];
  if (!handler) {
    throw new HttpError(
      405,
      'method_not_allowed',
      `${request.method} is not allowed here.`,
      [],
      {allow: allowHeader(methods)},
    );
  }
  return handler;
}

function toRequest(req: IncomingMessage, maxBodyBytes: number): Request {
  const mediaType = (req.headers['content-type'] ?? '').split(';')[0] ?? '';
  return {
    method: req.method ?? 'GET',
    url: new URL(req.url ?? '/', 'http://localhost'),
    contentType: mediaType.trim().toLowerCase(),
    readBody: () => readBody(req, maxBodyBytes),
  };
}

/**
 * A Node request listener for the planner's JSON API. Every response is JSON;
 * every failure is {error: {code, message, details}} with a fitting status.
 */
export function createApiHandler(
  options: ApiOptions,
): (req: IncomingMessage, res: ServerResponse) => Promise<void> {
  const routes = buildRoutes(options.assumptions);
  const maxBodyBytes = options.maxBodyBytes ?? DEFAULT_MAX_BODY_BYTES;
  const logError = options.logError ?? console.error;
  return async (req, res) => {
    const request = toRequest(req, maxBodyBytes);
    if (request.method === 'OPTIONS') {
      res.writeHead(204, CORS_HEADERS);
      res.end();
      return;
    }
    const withBody = request.method !== 'HEAD';
    try {
      sendJson(
        res,
        200,
        await findHandler(routes, request)(request),
        {},
        withBody,
      );
    } catch (error: unknown) {
      if (!(error instanceof HttpError)) logError(error);
      const httpError =
        error instanceof HttpError
          ? error
          : new HttpError(500, 'internal_error', 'Something went wrong.');
      sendJson(
        res,
        httpError.status,
        httpError.toBody(),
        httpError.headers,
        withBody,
      );
    }
  };
}
