/**
 * Writes a plan into the page. Every value goes in with textContent, never as
 * HTML, so nothing typed or uploaded can inject markup.
 */
import {formatCount, formatRate, formatUsd} from '../core/format';
import {staleSentence, type Plan, type SizePlan} from '../core/plan';
import type {Assumptions} from '../core/types';
import {renderGrowthChart} from './growth-chart';
import {DISCLAIMER, reportModel, verdictLine} from './report';
import {securityNotes} from './security';
import {chartPanels, jumpPointNotes} from './view-model';

/** Finds an element by id and checks its type, so a wrong page fails loudly. */
export function byId<T extends HTMLElement>(
  id: string,
  type: abstract new () => T = HTMLElement as unknown as abstract new () => T,
): T {
  const element = document.getElementById(id);
  if (!(element instanceof type)) throw new Error(`Page is missing #${id}.`);
  return element;
}

export function setText(id: string, text: string): void {
  byId(id).textContent = text;
}

function listInto(id: string, items: readonly string[]): void {
  byId(id).replaceChildren(
    ...items.map((text) => {
      const item = document.createElement('li');
      item.textContent = text;
      return item;
    }),
  );
}

/** "8 GPUs, 4 per copy" for big models; "2 GPUs" otherwise. */
export function gpuLabel(gpus: number, perCopy: number): string {
  const each = perCopy > 1 ? `, ${String(perCopy)} per copy` : '';
  return `${String(gpus)} GPUs${each}`;
}

function recommendedSize(plan: Plan): SizePlan | undefined {
  const {recommendation} = plan;
  return recommendation.fits
    ? plan.sizes.find((s) => s.size === recommendation.size)
    : undefined;
}

function renderAnswer(plan: Plan): void {
  const chosen = recommendedSize(plan);
  setText('model-size', chosen?.label ?? 'None fits');
  setText('model-reason', plan.recommendation.reason);
  setText(
    'fig-cloud',
    chosen?.cloudMonthlyUsd == null
      ? 'Not asked'
      : formatUsd(chosen.cloudMonthlyUsd),
  );
  setText(
    'fig-self',
    chosen?.selfHosted == null
      ? 'Not asked'
      : `${formatUsd(chosen.selfHosted.monthlyUsd)} (${gpuLabel(chosen.selfHosted.gpus, chosen.selfHosted.gpusPerReplica)})`,
  );
  setText('fig-rps', formatRate(plan.peakLoad.requestsPerSecond));
  setText(
    'fig-tps',
    formatCount(Math.round(plan.peakLoad.burstOutputTokensPerSecond)),
  );
  setText('summary', plan.summary);
  setText('verdict', verdictLine(plan));
}

function cell(row: HTMLTableRowElement, label: string, text: string): void {
  const td = row.insertCell();
  td.dataset.label = label;
  td.textContent = text;
}

function renderTable(plan: Plan): void {
  const body = byId('results', HTMLTableElement).tBodies[0];
  if (!body) return;
  body.replaceChildren();
  const pick = plan.recommendation.fits ? plan.recommendation.size : null;
  for (const scenario of plan.scenarios) {
    for (const size of scenario.sizes) {
      const row = body.insertRow();
      if (size.size === pick) row.className = 'recommended';
      cell(row, 'Usage', `${String(scenario.multiplier)}x`);
      cell(
        row,
        'Model',
        size.size === pick ? `${size.label} (pick)` : size.label,
      );
      cell(
        row,
        'Prompts a month',
        formatCount(Math.round(scenario.volume.promptsPerMonth)),
      );
      cell(
        row,
        'Tokens in',
        formatCount(Math.round(scenario.volume.tokensInPerMonth)),
      );
      cell(
        row,
        'Tokens out',
        formatCount(Math.round(scenario.volume.tokensOutPerMonth)),
      );
      cell(
        row,
        'Cloud API',
        size.cloudMonthlyUsd === null ? '-' : formatUsd(size.cloudMonthlyUsd),
      );
      cell(
        row,
        'GPUs',
        size.selfHosted === null
          ? '-'
          : size.selfHosted.gpusPerReplica > 1
            ? `${String(size.selfHosted.gpus)} (${String(size.selfHosted.gpusPerReplica)} per copy)`
            : String(size.selfHosted.gpus),
      );
      cell(
        row,
        'Self-hosted',
        size.selfHosted === null ? '-' : formatUsd(size.selfHosted.monthlyUsd),
      );
    }
  }
}

function renderNotes(plan: Plan, assumptions: Assumptions): void {
  const list = byId('jump-points');
  list.replaceChildren(
    ...jumpPointNotes(plan, assumptions.gpusPerServer).map((note) => {
      const item = document.createElement('li');
      item.textContent = note;
      return item;
    }),
  );
}

function renderDataNote(plan: Plan, assumptions: Assumptions): void {
  setText(
    'data-note',
    `Estimate from assumptions version ${plan.data.version}, as of ${plan.data.asOf}.`,
  );
  const fresh = plan.data.freshness;
  const stale = staleSentence(fresh);
  const warning = byId('placeholder-warning');
  const text = [stale, assumptions.status === 'sourced' ? '' : assumptions.note]
    .filter((t) => t !== '')
    .join(' ');
  warning.hidden = text === '';
  warning.textContent = text;
  const badge = byId('freshness-badge');
  badge.dataset.state = fresh.stale ? 'stale' : 'fresh';
  badge.textContent = fresh.stale
    ? `Some prices are out of date: last checked ${fresh.staleSources[0]?.checked ?? ''}`
    : `Prices checked ${fresh.oldestCheck ?? 'never'} against vendor price lists`;
  const staleIds = new Set(fresh.staleSources.map((s) => s.id));
  byId('sources-list').replaceChildren(
    ...assumptions.sources.map((source) => {
      const item = document.createElement('li');
      const link = document.createElement('a');
      link.href = source.url;
      link.rel = 'noopener';
      link.textContent = source.label;
      const when = document.createElement('span');
      when.className = staleIds.has(source.id) ? 'when stale' : 'when';
      when.textContent = staleIds.has(source.id)
        ? `checked ${source.checked}, out of date`
        : `checked ${source.checked}`;
      item.append(link, ' ', when);
      if (source.note) {
        const note = document.createElement('span');
        note.className = 'hint block';
        note.textContent = source.note;
        item.append(note);
      }
      return item;
    }),
  );
  setText('disclaimer', DISCLAIMER);
}

function renderSecurity(plan: Plan): void {
  const notes = securityNotes(plan.inputs);
  setText('security-headline', notes.headline);
  listInto('security-exposure', notes.exposure);
  listInto('security-compliance', notes.compliance);
  setText('security-disclaimer', notes.disclaimer);
  const body = byId('security-table', HTMLTableElement).tBodies[0];
  if (!body) return;
  body.replaceChildren();
  for (const risk of notes.comparison) {
    const row = body.insertRow();
    cell(row, 'Risk', risk.topic);
    cell(row, 'Cloud API', risk.cloud);
    cell(row, 'Self-hosted', risk.selfHosted);
  }
}

/** Fills the print-only one-page summary from the current plan. */
export function renderReport(plan: Plan, assumptions: Assumptions): void {
  const report = reportModel(plan, assumptions);
  setText('report-title', report.title);
  setText('report-date', report.date);
  setText('report-scenario', report.scenario);
  byId('report-figures').replaceChildren(
    ...report.figures.flatMap((figure) => {
      const term = document.createElement('dt');
      term.textContent = figure.label;
      const value = document.createElement('dd');
      value.textContent = figure.value;
      const box = document.createElement('div');
      box.append(term, value);
      return [box];
    }),
  );
  setText('report-recommendation', report.recommendation);
  setText('report-verdict', verdictLine(plan));
  byId('report-chart').replaceChildren(
    ...[...byId('chart').querySelectorAll('svg')].map((svg) =>
      svg.cloneNode(true),
    ),
  );
  setText('report-security-headline', report.security.headline);
  listInto('report-security', [
    ...report.security.exposure.slice(0, 3),
    report.security.disclaimer,
  ]);
  listInto(
    'report-sources',
    report.sources.map(
      (s) =>
        `${s.label}: checked ${s.checked}${s.stale ? ' (out of date)' : ''}`,
    ),
  );
  setText('report-estimates', report.estimates);
  setText('report-warning', report.warning);
  setText('report-disclaimer', report.disclaimer);
}

/** Writes the plan as JSON for agents that read the page. */
function renderPlanJson(plan: Plan): void {
  byId('plan-json').textContent = JSON.stringify(plan).replaceAll(
    '<',
    '\\u003c',
  );
}

export function renderChart(plan: Plan): void {
  const container = byId('chart');
  renderGrowthChart(container, chartPanels(plan), {
    width: container.clientWidth || 900,
  });
}

export function renderPlan(plan: Plan, assumptions: Assumptions): void {
  renderAnswer(plan);
  renderTable(plan);
  renderChart(plan);
  renderNotes(plan, assumptions);
  renderDataNote(plan, assumptions);
  renderSecurity(plan);
  renderPlanJson(plan);
}
