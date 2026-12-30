// @vitest-environment jsdom
/**
 * Loads the real index.html into jsdom and runs the page script against it,
 * so the wiring between the form, the planner and the output is tested too.
 */
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

const html = readFileSync(
  resolve(import.meta.dirname, '../index.html'),
  'utf8',
);
const body = /<body>([\s\S]*)<\/body>/.exec(html)?.[1] ?? '';

function el<T extends HTMLElement>(id: string, type: abstract new () => T): T {
  const found = document.getElementById(id);
  if (!(found instanceof type)) throw new Error(`No #${id}.`);
  return found;
}

const text = (id: string): string => el(id, HTMLElement).textContent;

function type(id: string, value: string): void {
  const input = el(id, HTMLElement) as HTMLInputElement;
  input.value = value;
  input.dispatchEvent(new Event('input', {bubbles: true}));
}

async function loadPage(hash = ''): Promise<void> {
  history.replaceState(null, '', `/${hash}`);
  // Only the page's markup; its script tags are not run by innerHTML.
  document.body.innerHTML = body;
  vi.resetModules();
  await import('../src/web/main');
}

beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe(): void {
        // jsdom has no layout, so nothing ever resizes.
      }
    },
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('planner page', () => {
  it('shows the plan for the default inputs on load', async () => {
    await loadPage();
    expect(text('model-size')).toBe('Small');
    expect(text('fig-cloud')).toMatch(/^\$\d/);
    expect(text('summary')).toContain('500 employees');
    expect(el('results', HTMLTableElement).tBodies[0]?.rows).toHaveLength(9);
    expect(document.querySelectorAll('#chart svg.panel')).toHaveLength(3);
    expect(location.hash).toBe('#e500-a40-p10-tq-d21-h20-b2-sb-g1x2x5');
  });

  it('publishes the plan as JSON for agents', async () => {
    await loadPage();
    const plan = JSON.parse(text('plan-json')) as {isEstimate: boolean};
    expect(plan.isEstimate).toBe(true);
  });

  it('replans as the user types and updates the link', async () => {
    await loadPage();
    type('workType', 'coding');
    expect(text('model-size')).toBe('Large');
    expect(location.hash).toContain('-tc-');
  });

  it('names a bad field and keeps the last good plan', async () => {
    await loadPage();
    type('employees', '0');
    expect(el('input-errors', HTMLElement).hidden).toBe(false);
    expect(text('input-errors')).toContain('employees');
    expect(text('model-size')).toBe('Small');
  });

  it('reads inputs from the link', async () => {
    await loadPage('#e120-a90-p40-tc-sc-g1x3');
    expect(el('employees', HTMLInputElement).value).toBe('120');
    expect(el('hosting', HTMLSelectElement).value).toBe('cloud');
    expect(text('fig-self')).toBe('Not asked');
  });

  it('says so when part of a link cannot be read', async () => {
    await loadPage('#e500-zzz');
    expect(text('action-status')).toContain('could not be read');
  });

  it('recalculates with an edited assumption and can reset it', async () => {
    await loadPage();
    const price = document.querySelector<HTMLInputElement>(
      'input[name="modelSizes.small.outputUsdPerMillionTokens"]',
    );
    if (!price) throw new Error('No price field.');
    const before = text('fig-cloud');
    price.value = '60';
    price.dispatchEvent(new Event('input', {bubbles: true}));
    expect(text('fig-cloud')).not.toBe(before);

    price.value = '-1';
    price.dispatchEvent(new Event('input', {bubbles: true}));
    expect(el('assumption-errors', HTMLElement).hidden).toBe(false);

    el('reset-assumptions', HTMLButtonElement).click();
    expect(text('fig-cloud')).toBe(before);
    expect(el('assumption-errors', HTMLElement).hidden).toBe(true);
  });

  it('exposes the browser API', async () => {
    await loadPage();
    const result = window.capacityPlanner.plan({employees: 10});
    expect(result.ok).toBe(true);
  });

  it('uses a usage file and can stop using it', async () => {
    await loadPage();
    const csv =
      'user,timestamp,tokens_in,tokens_out\n' +
      'ana,2026-12-01T09:05:00Z,4000,900\n' +
      'ben,2026-12-01T14:00:00Z,4000,900\n';
    const input = el('usage-file', HTMLInputElement);
    Object.defineProperty(input, 'files', {
      value: [new File([csv], 'usage.csv', {type: 'text/csv'})],
      configurable: true,
    });
    input.dispatchEvent(new Event('change'));
    await vi.waitFor(() => {
      expect(text('usage-status')).toContain('Read 2 prompts from 2 people');
    });
    expect(el('clear-usage', HTMLButtonElement).hidden).toBe(false);
    expect(location.hash).toContain('-i4000-u900');

    el('clear-usage', HTMLButtonElement).click();
    expect(location.hash).not.toContain('-i4000');
  });

  it('reports a usage file it cannot use', async () => {
    await loadPage();
    const input = el('usage-file', HTMLInputElement);
    Object.defineProperty(input, 'files', {
      value: [new File(['nothing,here\n'], 'bad.csv')],
      configurable: true,
    });
    input.dispatchEvent(new Event('change'));
    await vi.waitFor(() => {
      expect(text('usage-status')).not.toBe('');
    });
    expect(el('clear-usage', HTMLButtonElement).hidden).toBe(true);
  });

  it('copies the summary, or says the browser blocked it', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', {clipboard: {writeText}});
    await loadPage();
    el('copy-summary', HTMLButtonElement).click();
    await vi.waitFor(() => {
      expect(text('action-status')).toBe('Summary copied.');
    });
    expect(writeText).toHaveBeenCalledWith(text('summary'));

    writeText.mockRejectedValue(new Error('denied'));
    el('copy-csv', HTMLButtonElement).click();
    await vi.waitFor(() => {
      expect(text('action-status')).toBe('This browser blocked copying.');
    });
  });

  it('shows download buttons where files can be saved', async () => {
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
    await loadPage();
    await vi.waitFor(() => {
      expect(el('download-csv', HTMLButtonElement).hidden).toBe(false);
    });
    el('download-csv', HTMLButtonElement).click();
    await vi.waitFor(() => {
      expect(text('action-status')).toBe('CSV saved.');
    });
  });

  it('follows the link when it changes', async () => {
    await loadPage();
    location.hash = '#e900-tc';
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    expect(el('employees', HTMLInputElement).value).toBe('900');
    expect(text('model-size')).toBe('Large');
  });

  it('leaves out cloud figures when only self-hosting is asked for', async () => {
    await loadPage('#ss');
    expect(text('fig-cloud')).toBe('Not asked');
    const firstRow = el('results', HTMLTableElement).tBodies[0]?.rows[0];
    expect(firstRow?.cells[5]?.textContent).toBe('-');
  });

  it('says when no model size holds the prompt', async () => {
    await loadPage('#i900000-u1000');
    expect(text('model-size')).toBe('None fits');
  });

  it('starts from a ready-made scenario in one tap', async () => {
    await loadPage();
    const chips = document.querySelectorAll('#presets button[data-preset]');
    expect(chips.length).toBeGreaterThanOrEqual(3);
    el('presets', HTMLElement)
      .querySelector<HTMLButtonElement>('[data-preset="soc"]')
      ?.click();
    expect(el('employees', HTMLInputElement).value).toBe('60');
    expect(text('model-size')).toBe('Medium');
    expect(
      document
        .querySelector('[data-preset="soc"]')
        ?.getAttribute('aria-pressed'),
    ).toBe('true');
  });

  it('says in one line which way is cheaper', async () => {
    await loadPage();
    expect(text('verdict')).toMatch(/cheaper/);
  });

  it('lists each price source with the day it was checked', async () => {
    await loadPage();
    const items = document.querySelectorAll('#sources-list li');
    expect(items.length).toBeGreaterThanOrEqual(3);
    expect(text('sources-list')).toContain('Lambda');
  });

  describe('freshness', () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    it('shows when prices were checked while they are current', async () => {
      vi.useFakeTimers({toFake: ['Date']});
      vi.setSystemTime(new Date('2027-01-05T12:00:00Z'));
      await loadPage();
      expect(text('freshness-badge')).toMatch(/^Prices checked/);
      expect(el('freshness-badge', HTMLElement).dataset.state).toBe('fresh');
    });

    it('warns plainly once prices are out of date', async () => {
      vi.useFakeTimers({toFake: ['Date']});
      vi.setSystemTime(new Date('2027-03-01T12:00:00Z'));
      await loadPage();
      expect(text('freshness-badge')).toMatch(/out of date/);
      expect(el('freshness-badge', HTMLElement).dataset.state).toBe('stale');
      expect(text('placeholder-warning')).toContain('last checked');
    });
  });

  it('shows security guidance that follows the hosting choice', async () => {
    await loadPage();
    expect(text('security-disclaimer')).toMatch(/not legal/);
    expect(
      el('security-table', HTMLTableElement).tBodies[0]?.rows.length,
    ).toBeGreaterThanOrEqual(5);
    type('hosting', 'cloud');
    expect(text('security-headline')).toMatch(/leave your network/);
    expect(text('security-exposure')).toMatch(/retention/);
  });

  it('builds the one-page summary and opens printing', async () => {
    const print = vi.fn();
    vi.stubGlobal('print', print);
    await loadPage();
    el('print-summary', HTMLButtonElement).click();
    expect(print).toHaveBeenCalledOnce();
    expect(text('report-figures')).toContain('Recommended model');
    expect(text('report-sources')).toContain('checked');
    expect(text('report-disclaimer')).toMatch(/no warranty/i);
    expect(document.querySelectorAll('#report-chart svg').length).toBe(3);
    expect(el('report', HTMLElement).hidden).toBe(false);
    el('report-close', HTMLButtonElement).click();
    expect(el('report', HTMLElement).hidden).toBe(true);
  });

  it('keeps the summary open to screenshot where printing is blocked', async () => {
    vi.stubGlobal('print', () => {
      throw new Error('blocked');
    });
    await loadPage();
    el('print-summary', HTMLButtonElement).click();
    expect(el('report', HTMLElement).hidden).toBe(false);
    expect(text('action-status')).toMatch(/blocked printing/);
    document.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape'}));
    expect(el('report', HTMLElement).hidden).toBe(true);
  });

  it('prints the summary from the browser menu too', async () => {
    await loadPage();
    window.dispatchEvent(new Event('beforeprint'));
    expect(el('report', HTMLElement).hidden).toBe(false);
    window.dispatchEvent(new Event('afterprint'));
    expect(el('report', HTMLElement).hidden).toBe(true);
  });

  it('carries an estimates-only disclaimer on the page', async () => {
    await loadPage();
    expect(text('disclaimer')).toMatch(/no warranty/i);
  });
});
