import {DEFAULT_INPUTS, resolveInputs, type FieldError} from '../core/inputs';
import {createPlan, type Plan} from '../core/plan';
import type {Assumptions, PlanInputs} from '../core/types';
import {
  applyUsage,
  parseUsageCsv,
  summarizeUsage,
  type UsageRowError,
  type UsageSummary,
} from '../core/usage';

export type PlanResponse =
  | {readonly ok: true; readonly plan: Plan}
  | {readonly ok: false; readonly errors: readonly FieldError[]};

export type UsageResponse =
  | {
      readonly ok: true;
      readonly summary: UsageSummary;
      readonly rowErrors: readonly UsageRowError[];
      readonly inputs: PlanInputs;
    }
  | {readonly ok: false; readonly errors: readonly FieldError[]};

/**
 * The planner as a JavaScript API on the page (window.capacityPlanner), for
 * agents that drive a browser. Same inputs and outputs as the HTTP API.
 */
export interface BrowserApi {
  readonly version: '1';
  plan(rawInputs: unknown): PlanResponse;
  summarizeUsage(csvText: string, rawInputs: unknown): UsageResponse;
  defaults(): PlanInputs;
  assumptions(): Assumptions;
}

export function createBrowserApi(
  getAssumptions: () => Assumptions,
): BrowserApi {
  return {
    version: '1',
    plan(rawInputs) {
      const resolved = resolveInputs(rawInputs);
      return resolved.ok
        ? {ok: true, plan: createPlan(resolved.value, getAssumptions())}
        : {ok: false, errors: resolved.errors};
    },
    summarizeUsage(csvText, rawInputs) {
      const resolved = resolveInputs(rawInputs);
      if (!resolved.ok) return {ok: false, errors: resolved.errors};
      const parsed = parseUsageCsv(csvText);
      const summary = summarizeUsage(parsed.records);
      if (!summary.ok) {
        return {
          ok: false,
          errors: [
            {field: 'csv', message: summary.error},
            ...parsed.errors.map((e) => ({
              field: `line ${e.line}`,
              message: e.message,
            })),
          ],
        };
      }
      return {
        ok: true,
        summary: summary.value,
        rowErrors: parsed.errors,
        inputs: applyUsage(resolved.value, summary.value),
      };
    },
    defaults: () => DEFAULT_INPUTS,
    assumptions: getAssumptions,
  };
}
