import {
  formatCount,
  formatPercent,
  formatRate,
  formatUsd,
} from '../core/format';
import {staleSentence, type Plan} from '../core/plan';
import type {Assumptions} from '../core/types';
import {securityNotes, type SecurityNotes} from './security';

export interface ReportFigure {
  readonly label: string;
  readonly value: string;
}

export interface ReportSource {
  readonly label: string;
  readonly url: string;
  readonly checked: string;
  readonly stale: boolean;
}

/** Everything the one-page summary shows, as plain text. */
export interface ReportModel {
  readonly title: string;
  readonly date: string;
  readonly scenario: string;
  readonly figures: readonly ReportFigure[];
  readonly recommendation: string;
  readonly sources: readonly ReportSource[];
  readonly estimates: string;
  readonly warning: string;
  readonly security: SecurityNotes;
  readonly disclaimer: string;
}

export const DISCLAIMER =
  'Estimates only, with no warranty. Figures come from public price lists and stated assumptions; real costs depend on your contracts, usage and setup. Not financial, legal or compliance advice.';

function gpuText(gpus: number, perCopy: number): string {
  const each = perCopy > 1 ? `, ${String(perCopy)} per model copy` : '';
  return `${String(gpus)} GPUs${each}`;
}

/** The plan boiled down to one page for a slide or a review. */
export function reportModel(plan: Plan, assumptions: Assumptions): ReportModel {
  const rec = plan.recommendation;
  const chosen = rec.fits
    ? plan.sizes.find((s) => s.size === rec.size)
    : undefined;
  const {inputs} = plan;
  const fresh = plan.data.freshness;
  const stale = new Set(fresh.staleSources.map((s) => s.id));
  return {
    title: 'AI capacity plan',
    date: fresh.today,
    scenario:
      `${formatCount(inputs.employees)} employees, ${formatPercent(inputs.shareUsingAi)} using AI, ` +
      `${formatCount(inputs.promptsPerPersonPerDay)} prompts a day each, ` +
      `${assumptions.workTypes[inputs.workType].label.toLowerCase()}: about ` +
      `${formatCount(Math.round(plan.volume.promptsPerMonth))} prompts a month.`,
    figures: [
      {label: 'Recommended model', value: chosen?.label ?? 'None fits'},
      {
        label: 'Cloud API a month',
        value:
          chosen?.cloudMonthlyUsd == null
            ? 'Not asked'
            : formatUsd(chosen.cloudMonthlyUsd),
      },
      {
        label: 'Self-hosted a month',
        value:
          chosen?.selfHosted == null
            ? 'Not asked'
            : `${formatUsd(chosen.selfHosted.monthlyUsd)} (${gpuText(chosen.selfHosted.gpus, chosen.selfHosted.gpusPerReplica)})`,
      },
      {
        label: 'Peak requests a second',
        value: formatRate(plan.peakLoad.requestsPerSecond),
      },
    ],
    recommendation: rec.reason,
    sources: assumptions.sources.map((s) => ({
      label: s.label,
      url: s.url,
      checked: s.checked,
      stale: stale.has(s.id),
    })),
    estimates:
      fresh.estimatedFields.length > 0
        ? `${String(fresh.estimatedFields.length)} figures are estimates rather than vendor prices, including GPU throughput and model memory.`
        : 'Every figure has a dated source.',
    warning: staleSentence(fresh),
    security: securityNotes(inputs),
    disclaimer: DISCLAIMER,
  };
}

/** One sentence on which way of running the pick is cheaper, and when that flips. */
export function verdictLine(plan: Plan): string {
  const rec = plan.recommendation;
  if (!rec.fits) return '';
  const chosen = plan.sizes.find((s) => s.size === rec.size);
  if (chosen?.cloudMonthlyUsd == null || chosen.selfHosted == null) return '';
  const cloud = chosen.cloudMonthlyUsd;
  const self = chosen.selfHosted.monthlyUsd;
  const gap = formatUsd(Math.abs(cloud - self));
  if (self < cloud) {
    return `Self-hosting is cheaper today, by about ${gap} a month.`;
  }
  const flip = plan.growth.selfHostingCheaperFrom[rec.size];
  const later =
    flip === null
      ? 'Self-hosting does not get cheaper up to 10x usage.'
      : `Self-hosting gets cheaper from ${String(flip)}x usage.`;
  return `A cloud API is cheaper today, by about ${gap} a month. ${later}`;
}
