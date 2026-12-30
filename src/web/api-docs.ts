/** Renders the API reference from the OpenAPI document. */
import type {OpenAPIV3_1} from 'openapi-types';
import spec from '../../docs/openapi.json';
import {docOperations, type DocOperation} from './api-docs-model';
import './styles.css';

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  text?: string,
  className?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function code(text: string): HTMLPreElement {
  const pre = element('pre');
  pre.append(element('code', text));
  return pre;
}

function renderOperation(op: DocOperation): HTMLElement {
  const section = element('section', undefined, 'endpoint');
  section.id = op.id;
  const heading = element('h3');
  heading.append(
    element('span', op.method, `method ${op.method.toLowerCase()}`),
    ` ${op.path}`,
  );
  section.append(heading, element('p', op.summary, 'lead'));
  if (op.description) section.append(element('p', op.description));

  if (op.parameters.length > 0) {
    section.append(element('h4', 'Query parameters'));
    const list = element('dl');
    for (const p of op.parameters)
      list.append(element('dt', p.name), element('dd', p.description));
    section.append(list);
  }
  for (const example of op.requestExamples) {
    section.append(
      element('h4', `Request: ${example.title} (${example.mediaType})`),
      code(example.body),
    );
  }
  section.append(element('h4', 'Try it'), code(op.curl));
  section.append(element('h4', 'Responses'));
  for (const response of op.responses) {
    section.append(
      element(
        'p',
        `${response.status}: ${response.description}`,
        'status-line',
      ),
    );
    if (response.example !== null) section.append(code(response.example));
  }
  return section;
}

function start(): void {
  const openApi = spec as unknown as OpenAPIV3_1.Document;
  const operations = docOperations(openApi);
  const toc = document.getElementById('toc');
  const container = document.getElementById('endpoints');
  if (!toc || !container) return;
  for (const op of operations) {
    const item = element('li');
    const link = element('a', `${op.method} ${op.path}`);
    link.href = `#${op.id}`;
    item.append(link);
    toc.append(item);
    container.append(renderOperation(op));
  }
  const intro = document.getElementById('api-intro');
  if (intro) intro.textContent = openApi.info.description ?? '';
}

start();
