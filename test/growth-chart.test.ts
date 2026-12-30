// @vitest-environment jsdom
import {beforeEach, describe, expect, it} from 'vitest';
import {createPlan} from '../src/core/plan';
import {renderGrowthChart} from '../src/web/growth-chart';
import {chartPanels} from '../src/web/view-model';
import {DOC_DEFAULT_INPUTS, TEST_ASSUMPTIONS} from './fixtures/assumptions';

describe('renderGrowthChart', () => {
  let container: HTMLElement;

  beforeEach(() => {
    document.body.innerHTML = '<div id="chart"></div>';
    const found = document.getElementById('chart');
    if (!found) throw new Error('Test page has no #chart.');
    container = found;
  });

  function render(width = 900): void {
    const plan = createPlan(DOC_DEFAULT_INPUTS, TEST_ASSUMPTIONS);
    renderGrowthChart(container, chartPanels(plan), {width});
  }

  it('draws one panel per model size with a cloud and a self-hosted line', () => {
    render();
    const panels = container.querySelectorAll('svg.panel');
    expect(panels).toHaveLength(3);
    expect(container.querySelectorAll('path.line-cloud')).toHaveLength(3);
    expect(container.querySelectorAll('path.line-self')).toHaveLength(3);
    expect(panels[2]?.getAttribute('aria-label')).toContain('Large');
  });

  it('uses the full width for each panel on a narrow screen', () => {
    render(400);
    const panel = container.querySelector('svg.panel');
    expect(panel?.getAttribute('width')).toBe('400');
  });

  it('marks where self-hosting becomes cheaper', () => {
    render();
    const markers = container.querySelectorAll('.crossover');
    expect(markers).toHaveLength(1);
    expect(markers[0]?.textContent).toContain('3x');
  });

  it('marks where a size outgrows one server', () => {
    const plan = createPlan(
      {...DOC_DEFAULT_INPUTS, workType: 'coding'},
      TEST_ASSUMPTIONS,
    );
    renderGrowthChart(container, chartPanels(plan), {width: 900});
    const limits = container.querySelectorAll('.server-limit');
    expect(limits).toHaveLength(1);
    expect(limits[0]?.textContent).toBe('Outgrows one server');
  });

  it('replaces its contents when drawn again', () => {
    render();
    render();
    expect(container.querySelectorAll('svg.panel')).toHaveLength(3);
  });

  it('shows figures on hover and hides them on leave', () => {
    render();
    const target = container.querySelector('.hover-target');
    const tooltip = container.querySelector<HTMLElement>('.chart-tooltip');
    // jsdom puts every box at 0,0, so clientX is the x inside the panel.
    target?.dispatchEvent(new MouseEvent('pointermove', {clientX: 58}));
    expect(tooltip?.hidden).toBe(false);
    expect(tooltip?.textContent).toMatch(/^Small at 1x: cloud \$/);
    target?.dispatchEvent(new MouseEvent('pointerleave'));
    expect(tooltip?.hidden).toBe(true);
  });
});
