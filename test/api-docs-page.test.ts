// @vitest-environment jsdom
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {describe, expect, it} from 'vitest';

const html = readFileSync(resolve(import.meta.dirname, '../api.html'), 'utf8');

describe('API docs page', () => {
  it('lists every endpoint with a curl command and its errors', async () => {
    document.body.innerHTML = /<body>([\s\S]*)<\/body>/.exec(html)?.[1] ?? '';
    await import('../src/web/api-docs');
    expect(document.querySelectorAll('#toc li')).toHaveLength(7);
    const plan = document.getElementById('createPlan');
    expect(plan?.textContent).toContain('curl -X POST');
    expect(plan?.textContent).toContain('invalid_input');
    expect(document.getElementById('api-intro')?.textContent).toContain(
      'Stateless JSON API',
    );
  });
});
