/**
 * Turns the OpenAPI document into plain data for the API docs page, so the
 * page and the spec can never disagree: there is one source, the spec.
 */
import type {OpenAPIV3_1} from 'openapi-types';

type Document = OpenAPIV3_1.Document;
type Operation = OpenAPIV3_1.OperationObject;
type Parameter = OpenAPIV3_1.ParameterObject;

const METHODS = ['post', 'get'] as const;
type Method = (typeof METHODS)[number];

export interface DocExample {
  readonly title: string;
  readonly mediaType: string;
  readonly body: string;
}

export interface DocResponse {
  readonly status: string;
  readonly description: string;
  readonly example: string | null;
}

export interface DocParameter {
  readonly name: string;
  readonly description: string;
}

export interface DocOperation {
  readonly id: string;
  readonly method: Uppercase<Method>;
  readonly path: string;
  readonly summary: string;
  readonly description: string;
  readonly parameters: readonly DocParameter[];
  readonly requestExamples: readonly DocExample[];
  readonly responses: readonly DocResponse[];
  readonly curl: string;
}

function show(value: unknown): string {
  return typeof value === 'string' ? value : JSON.stringify(value, null, 2);
}

function shellQuote(text: string): string {
  return `'${text.replaceAll("'", `'\\''`)}'`;
}

function requestExamples(operation: Operation): DocExample[] {
  const body = operation.requestBody as
    OpenAPIV3_1.RequestBodyObject | undefined;
  if (!body) return [];
  return Object.entries(body.content).flatMap(([mediaType, media]) => {
    if (media.examples) {
      return Object.entries(media.examples).map(([name, example]) => {
        const ex = example as OpenAPIV3_1.ExampleObject;
        return {title: ex.summary ?? name, mediaType, body: show(ex.value)};
      });
    }
    return media.example === undefined
      ? []
      : [{title: 'Example', mediaType, body: show(media.example)}];
  });
}

function responses(operation: Operation): DocResponse[] {
  return Object.entries(operation.responses ?? {}).map(([status, raw]) => {
    const response = raw as OpenAPIV3_1.ResponseObject;
    const media = Object.values(response.content ?? {})[0];
    const named = media?.examples
      ? Object.values(media.examples)[0]
      : undefined;
    const example: unknown =
      (media?.example as unknown) ??
      ((named as OpenAPIV3_1.ExampleObject | undefined)?.value as unknown);
    return {
      status,
      description: response.description,
      example: example === undefined ? null : show(example),
    };
  });
}

function parameters(operation: Operation): DocParameter[] {
  return (operation.parameters ?? []).map((raw) => {
    const p = raw as Parameter;
    return {name: p.name, description: p.description ?? ''};
  });
}

/** A copy-and-paste curl command for the operation's first example. */
export function curlExample(
  baseUrl: string,
  method: Method,
  path: string,
  example: DocExample | undefined,
): string {
  const url = `${baseUrl}${path}`;
  if (method === 'get') return `curl ${shellQuote(url)}`;
  if (!example) return `curl -X POST ${shellQuote(url)}`;
  return [
    `curl -X POST ${shellQuote(url)}`,
    `  -H ${shellQuote(`Content-Type: ${example.mediaType}`)}`,
    `  --data-binary ${shellQuote(example.body)}`,
  ].join(' \\\n');
}

/** Every operation in the spec, in document order. */
export function docOperations(spec: Document): DocOperation[] {
  const baseUrl = spec.servers?.[0]?.url ?? 'http://localhost:8787';
  return Object.entries(spec.paths ?? {}).flatMap(([path, item]) =>
    METHODS.flatMap((method) => {
      const operation = item?.[method];
      if (!operation) return [];
      const examples = requestExamples(operation);
      return [
        {
          id: operation.operationId ?? `${method}-${path}`,
          method: method.toUpperCase() as Uppercase<Method>,
          path,
          summary: operation.summary ?? '',
          description: operation.description ?? '',
          parameters: parameters(operation),
          requestExamples: examples,
          responses: responses(operation),
          curl: curlExample(baseUrl, method, path, examples[0]),
        },
      ];
    }),
  );
}
