/**
 * Page entry point: reads the form, runs the planner and redraws. All the
 * arithmetic lives in src/core; this file only wires events to it.
 */
import {DEFAULT_ASSUMPTIONS} from '../core/assumptions';
import {planToCsv} from '../core/export-csv';
import {DEFAULT_INPUTS, resolveInputs} from '../core/inputs';
import {createPlan, type Plan} from '../core/plan';
import {decodeInputsFromHash, encodeInputsToHash} from '../core/share-hash';
import type {Assumptions, PlanInputs, TokenProfile} from '../core/types';
import {createBrowserApi, type BrowserApi} from './browser-api';
import {chartToPng} from './chart-png';
import {PRESETS, presetInputs} from './presets';
import {byId, renderChart, renderPlan, renderReport, setText} from './render';
import {findSaver, type Saver} from './save-file';
import {
  applyAssumptionEdits,
  assumptionFields,
  formToRawInputs,
  inputsToFormValues,
} from './view-model';
import './styles.css';

declare global {
  interface Window {
    capacityPlanner: BrowserApi;
  }
}

type FormField = keyof ReturnType<typeof inputsToFormValues>;

const FORM_FIELDS = Object.keys(
  inputsToFormValues(DEFAULT_INPUTS),
) as FormField[];

interface State {
  assumptions: Assumptions;
  assumptionEdits: Record<string, string>;
  tokenProfile: TokenProfile | undefined;
  plan: Plan | undefined;
}

const state: State = {
  assumptions: DEFAULT_ASSUMPTIONS,
  assumptionEdits: {},
  tokenProfile: undefined,
  plan: undefined,
};

function field(id: string): HTMLInputElement | HTMLSelectElement {
  const element = byId(id);
  if (
    element instanceof HTMLInputElement ||
    element instanceof HTMLSelectElement
  ) {
    return element;
  }
  throw new Error(`#${id} is not a form field.`);
}

function readForm(): Record<string, unknown> {
  const values: Record<string, string> = {};
  for (const name of FORM_FIELDS) values[name] = field(name).value;
  const raw = formToRawInputs(values);
  if (state.tokenProfile) raw.tokenProfile = state.tokenProfile;
  return raw;
}

function writeForm(inputs: PlanInputs): void {
  const values = inputsToFormValues(inputs);
  for (const name of FORM_FIELDS) field(name).value = values[name];
  state.tokenProfile = inputs.tokenProfile;
  byId('clear-usage').hidden = inputs.tokenProfile === undefined;
}

function showErrors(id: string, messages: readonly string[]): void {
  const box = byId(id);
  box.hidden = messages.length === 0;
  box.textContent = messages.join(' ');
}

function update(): void {
  const resolved = resolveInputs(readForm());
  if (!resolved.ok) {
    showErrors(
      'input-errors',
      resolved.errors.map((e) => `${e.field}: ${e.message}`),
    );
    return;
  }
  showErrors('input-errors', []);
  state.plan = createPlan(resolved.value, state.assumptions);
  renderPlan(state.plan, state.assumptions);
  history.replaceState(null, '', `#${encodeInputsToHash(resolved.value)}`);
}

function loadFromHash(): void {
  const decoded = decodeInputsFromHash(location.hash);
  const resolved = resolveInputs({...DEFAULT_INPUTS, ...decoded.inputs});
  writeForm(resolved.ok ? resolved.value : DEFAULT_INPUTS);
  if (decoded.ignored.length > 0 || !resolved.ok) {
    setText(
      'action-status',
      'Part of the link could not be read, so defaults fill in.',
    );
  }
}

function renderAssumptionFields(): void {
  const container = byId('assumption-fields');
  const groups = new Map<string, HTMLFieldSetElement>();
  container.replaceChildren();
  for (const item of assumptionFields(DEFAULT_ASSUMPTIONS)) {
    let group = groups.get(item.group);
    if (!group) {
      group = document.createElement('fieldset');
      const legend = document.createElement('legend');
      legend.textContent = item.group;
      group.append(legend);
      groups.set(item.group, group);
      container.append(group);
    }
    const label = document.createElement('label');
    const input = document.createElement('input');
    input.name = item.path;
    input.inputMode = 'decimal';
    input.autocomplete = 'off';
    input.value = state.assumptionEdits[item.path] ?? String(item.value);
    label.append(item.label, input);
    group.append(label);
  }
}

function onAssumptionInput(event: Event): void {
  const input = event.target as HTMLInputElement;
  state.assumptionEdits[input.name] = input.value;
  const applied = applyAssumptionEdits(
    DEFAULT_ASSUMPTIONS,
    state.assumptionEdits,
  );
  if (!applied.ok) {
    showErrors('assumption-errors', applied.error);
    return;
  }
  showErrors('assumption-errors', []);
  state.assumptions = applied.value;
  update();
}

function resetAssumptions(): void {
  state.assumptionEdits = {};
  state.assumptions = DEFAULT_ASSUMPTIONS;
  showErrors('assumption-errors', []);
  renderAssumptionFields();
  update();
}

async function onUsageFile(): Promise<void> {
  const file = byId('usage-file', HTMLInputElement).files?.[0];
  if (!file) return;
  const result = window.capacityPlanner.summarizeUsage(
    await file.text(),
    readForm(),
  );
  if (!result.ok) {
    setText(
      'usage-status',
      result.errors.map((e) => `${e.field}: ${e.message}`).join(' '),
    );
    return;
  }
  const {summary, rowErrors} = result;
  const skipped =
    rowErrors.length > 0
      ? ` Skipped ${String(rowErrors.length)} unreadable rows.`
      : '';
  setText(
    'usage-status',
    `Read ${String(summary.prompts)} prompts from ${String(summary.activeUsers)} people ` +
      `over ${String(summary.days)} days. The form now uses these figures.${skipped}`,
  );
  writeForm(result.inputs);
  update();
}

function clearUsage(): void {
  state.tokenProfile = undefined;
  byId('clear-usage').hidden = true;
  byId('usage-file', HTMLInputElement).value = '';
  setText(
    'usage-status',
    'Back to the type of work defaults for tokens per prompt.',
  );
  update();
}

async function copyText(text: string, done: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    setText('action-status', done);
  } catch {
    setText('action-status', 'This browser blocked copying.');
  }
}

function pageBackground(): string {
  return getComputedStyle(document.body).backgroundColor || '#ffffff';
}

function wireSaving(saver: Saver): void {
  const csvButton = byId('download-csv');
  const pngButton = byId('download-png');
  csvButton.hidden = false;
  pngButton.hidden = false;
  csvButton.addEventListener('click', () => {
    if (!state.plan) return;
    const blob = new Blob([planToCsv(state.plan)], {type: 'text/csv'});
    saver('ai-capacity-plan.csv', blob)
      .then(() => {
        setText('action-status', 'CSV saved.');
      })
      .catch(() => {
        setText('action-status', 'The CSV could not be saved.');
      });
  });
  pngButton.addEventListener('click', () => {
    chartToPng(byId('chart'), pageBackground())
      .then((blob) => saver('ai-capacity-growth.png', blob))
      .then(() => {
        setText('action-status', 'Chart saved.');
      })
      .catch(() => {
        setText('action-status', 'The chart could not be saved.');
      });
  });
}

function renderPresets(): void {
  byId('presets').replaceChildren(
    ...PRESETS.map((preset) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'chip';
      button.dataset.preset = preset.id;
      button.setAttribute('aria-pressed', 'false');
      const name = document.createElement('strong');
      name.textContent = preset.label;
      const blurb = document.createElement('span');
      blurb.textContent = preset.blurb;
      button.append(name, blurb);
      return button;
    }),
  );
}

function choosePreset(id: string): void {
  writeForm(presetInputs(id));
  for (const chip of document.querySelectorAll<HTMLElement>('[data-preset]')) {
    chip.setAttribute('aria-pressed', String(chip.dataset.preset === id));
  }
  update();
}

function tryPrint(): void {
  try {
    window.print();
  } catch {
    setText(
      'action-status',
      'This browser blocked printing; the summary is open to screenshot.',
    );
  }
}

function openSummary(): void {
  if (!state.plan) return;
  renderReport(state.plan, state.assumptions);
  byId('report').hidden = false;
  byId('report-print').focus();
  tryPrint();
}

function closeSummary(): void {
  byId('report').hidden = true;
  byId('print-summary').focus();
}

function wireEvents(): void {
  byId('presets').addEventListener('click', (event) => {
    const chip = (event.target as Element).closest<HTMLElement>(
      '[data-preset]',
    );
    if (chip?.dataset.preset) choosePreset(chip.dataset.preset);
  });
  byId('print-summary').addEventListener('click', openSummary);
  byId('report-print').addEventListener('click', tryPrint);
  byId('report-close').addEventListener('click', closeSummary);
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !byId('report').hidden) closeSummary();
  });
  let openedForPrint = false;
  window.addEventListener('beforeprint', () => {
    if (!state.plan) return;
    renderReport(state.plan, state.assumptions);
    openedForPrint = byId('report').hidden === true;
    byId('report').hidden = false;
  });
  window.addEventListener('afterprint', () => {
    if (openedForPrint) byId('report').hidden = true;
    openedForPrint = false;
  });
  byId('inputs').addEventListener('input', (event) => {
    if ((event.target as Element).closest('#assumption-fields')) {
      onAssumptionInput(event);
    } else if ((event.target as Element).id !== 'usage-file') {
      for (const chip of document.querySelectorAll('[data-preset]')) {
        chip.setAttribute('aria-pressed', 'false');
      }
      update();
    }
  });
  byId('inputs').addEventListener('submit', (event) => {
    event.preventDefault();
  });
  byId('usage-file').addEventListener('change', () => {
    void onUsageFile();
  });
  byId('clear-usage').addEventListener('click', clearUsage);
  byId('reset-assumptions').addEventListener('click', resetAssumptions);
  byId('copy-summary').addEventListener('click', () => {
    void copyText(state.plan?.summary ?? '', 'Summary copied.');
  });
  byId('copy-csv').addEventListener('click', () => {
    if (state.plan) void copyText(planToCsv(state.plan), 'CSV copied.');
  });
  byId('copy-link').addEventListener('click', () => {
    void copyText(location.href, 'Link copied.');
  });
  window.addEventListener('hashchange', () => {
    loadFromHash();
    update();
  });
  new ResizeObserver(() => {
    if (state.plan) renderChart(state.plan);
  }).observe(byId('chart'));
}

function start(): void {
  window.capacityPlanner = createBrowserApi(() => state.assumptions);
  renderPresets();
  renderAssumptionFields();
  loadFromHash();
  wireEvents();
  update();
  void findSaver().then((saver) => {
    if (saver) wireSaving(saver);
  });
}

start();
