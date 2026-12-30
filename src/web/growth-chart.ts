import {axisBottom, axisLeft} from 'd3-axis';
import {
  scaleLinear,
  scaleLog,
  type ScaleLinear,
  type ScaleLogarithmic,
} from 'd3-scale';
import {select, type Selection} from 'd3-selection';
import {curveStepAfter, line} from 'd3-shape';
import {formatUsd} from '../core/format';
import type {ChartPanel, ChartPoint} from './view-model';

export interface ChartOptions {
  /** Width available to all panels together, in CSS pixels. */
  readonly width: number;
}

interface Scales {
  readonly x: ScaleLinear<number, number>;
  readonly y: ScaleLogarithmic<number, number>;
}

type Svg = Selection<SVGSVGElement, unknown, null, undefined>;

const PANEL_HEIGHT = 230;
const MARGIN = {top: 28, right: 14, bottom: 34, left: 58};
const GAP = 16;
const ONE_COLUMN_BELOW = 640;

function panelWidth(total: number, count: number): number {
  if (total < ONE_COLUMN_BELOW) return total;
  return Math.floor((total - GAP * (count - 1)) / count);
}

function costDomain(panels: readonly ChartPanel[]): [number, number] {
  const costs = panels
    .flatMap((p) => p.points.flatMap((pt) => [pt.cloudUsd, pt.selfHostedUsd]))
    .filter((usd) => usd > 0);
  if (costs.length === 0) return [1, 10];
  return [Math.min(...costs) * 0.8, Math.max(...costs) * 1.25];
}

function makeScales(width: number, domain: [number, number]): Scales {
  return {
    x: scaleLinear()
      .domain([1, 10])
      .range([MARGIN.left, width - MARGIN.right]),
    y: scaleLog()
      .domain(domain)
      .range([PANEL_HEIGHT - MARGIN.bottom, MARGIN.top])
      .nice(),
  };
}

function drawAxes(svg: Svg, scales: Scales): void {
  svg
    .append('g')
    .attr('class', 'axis')
    .attr('transform', `translate(0,${PANEL_HEIGHT - MARGIN.bottom})`)
    .call(
      axisBottom(scales.x)
        .ticks(5)
        .tickFormat((m) => `${String(m)}x`),
    );
  svg
    .append('g')
    .attr('class', 'axis')
    .attr('transform', `translate(${MARGIN.left},0)`)
    .call(
      axisLeft(scales.y)
        .ticks(4, '~s')
        .tickFormat((usd) => formatUsd(Number(usd))),
    );
}

function drawLines(svg: Svg, panel: ChartPanel, scales: Scales): void {
  const path = (
    pick: (p: ChartPoint) => number,
    stepped: boolean,
  ): string | null => {
    const gen = line<ChartPoint>()
      .defined((p) => pick(p) > 0)
      .x((p) => scales.x(p.multiplier))
      .y((p) => scales.y(pick(p)));
    return (stepped ? gen.curve(curveStepAfter) : gen)(panel.points) ?? '';
  };
  svg
    .append('path')
    .attr('class', 'line-cloud')
    .attr(
      'd',
      path((p) => p.cloudUsd, false),
    );
  svg
    .append('path')
    .attr('class', 'line-self')
    .attr(
      'd',
      path((p) => p.selfHostedUsd, true),
    );
}

function drawCrossover(svg: Svg, panel: ChartPanel, scales: Scales): void {
  const at = panel.selfHostingCheaperFrom;
  const point = panel.points.find((p) => p.multiplier === at);
  if (at === null || !point) return;
  const x = scales.x(at);
  const y = scales.y(point.selfHostedUsd);
  const group = svg.append('g').attr('class', 'crossover');
  group.append('circle').attr('cx', x).attr('cy', y).attr('r', 5);
  group
    .append('text')
    .attr('x', Math.min(x + 8, scales.x(10)))
    .attr('y', y + 18)
    .attr('text-anchor', x > scales.x(7) ? 'end' : 'start')
    .text(`Self-hosting cheaper from ${String(at)}x`);
}

function drawServerLimit(svg: Svg, panel: ChartPanel, scales: Scales): void {
  const at = panel.outgrowsServerAt;
  if (at === null) return;
  const x = scales.x(at);
  const group = svg.append('g').attr('class', 'server-limit');
  group
    .append('line')
    .attr('x1', x)
    .attr('x2', x)
    .attr('y1', MARGIN.top)
    .attr('y2', PANEL_HEIGHT - MARGIN.bottom);
  group
    .append('text')
    .attr('x', x - 4)
    .attr('y', MARGIN.top + 10)
    .attr('text-anchor', 'end')
    .text('Outgrows one server');
}

function tooltipText(panel: ChartPanel, point: ChartPoint): string {
  return (
    `${panel.label} at ${String(point.multiplier)}x: ` +
    `cloud ${formatUsd(point.cloudUsd)}, self-hosted ` +
    `${formatUsd(point.selfHostedUsd)} (${String(point.gpus)} GPUs) a month`
  );
}

function addHover(
  svg: Svg,
  panel: ChartPanel,
  scales: Scales,
  tooltip: HTMLElement,
): void {
  const rule = svg
    .append('line')
    .attr('class', 'hover-rule')
    .attr('y1', MARGIN.top)
    .attr('y2', PANEL_HEIGHT - MARGIN.bottom)
    .style('display', 'none');
  svg
    .append('rect')
    .attr('class', 'hover-target')
    .attr('x', MARGIN.left)
    .attr('y', MARGIN.top)
    .attr('width', scales.x(10) - MARGIN.left)
    .attr('height', PANEL_HEIGHT - MARGIN.top - MARGIN.bottom)
    .on('pointermove', (event: PointerEvent) => {
      const node = svg.node();
      if (!node) return;
      const svgBox = node.getBoundingClientRect();
      const m =
        Math.round(scales.x.invert(event.clientX - svgBox.left) * 2) / 2;
      const point = panel.points.find((p) => p.multiplier === m);
      if (!point) return;
      rule
        .attr('x1', scales.x(m))
        .attr('x2', scales.x(m))
        .style('display', null);
      tooltip.textContent = tooltipText(panel, point);
      tooltip.hidden = false;
    })
    .on('pointerleave', () => {
      rule.style('display', 'none');
      tooltip.hidden = true;
    });
}

function drawPanel(
  container: HTMLElement,
  panel: ChartPanel,
  width: number,
  domain: [number, number],
  tooltip: HTMLElement,
): void {
  const scales = makeScales(width, domain);
  const svg: Svg = select(container)
    .append('svg')
    .attr('class', 'panel')
    .attr('width', width)
    .attr('height', PANEL_HEIGHT)
    .attr('viewBox', `0 0 ${String(width)} ${String(PANEL_HEIGHT)}`)
    .attr('role', 'img')
    .attr(
      'aria-label',
      `${panel.label} model: monthly cost from 1x to 10x usage, cloud API ` +
        'against self-hosted.',
    );
  svg
    .append('text')
    .attr('class', 'panel-title')
    .attr('x', MARGIN.left)
    .attr('y', 16)
    .text(`${panel.label} model`);
  drawAxes(svg, scales);
  drawLines(svg, panel, scales);
  drawCrossover(svg, panel, scales);
  drawServerLimit(svg, panel, scales);
  addHover(svg, panel, scales, tooltip);
}

/**
 * Draws cost against usage as small multiples, one panel per model size, on
 * a shared log scale so the panels compare directly. Redraws from scratch.
 */
export function renderGrowthChart(
  container: HTMLElement,
  panels: readonly ChartPanel[],
  options: ChartOptions,
): void {
  container.replaceChildren();
  const tooltip = document.createElement('div');
  tooltip.className = 'chart-tooltip';
  tooltip.setAttribute('role', 'status');
  tooltip.hidden = true;
  const width = panelWidth(options.width, panels.length);
  const domain = costDomain(panels);
  for (const panel of panels) {
    drawPanel(container, panel, width, domain, tooltip);
  }
  container.append(tooltip);
}
