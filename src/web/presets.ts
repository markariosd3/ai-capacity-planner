import {DEFAULT_INPUTS} from '../core/inputs';
import type {PlanInputs} from '../core/types';

/** A named starting point, so a first visit shows a real answer in one tap. */
export interface Preset {
  readonly id: string;
  readonly label: string;
  readonly blurb: string;
  readonly inputs: Partial<PlanInputs>;
}

export const PRESETS: readonly Preset[] = [
  {
    id: 'company',
    label: 'Company-wide chat',
    blurb: '500 people, 40% using AI, 10 quick questions a day.',
    inputs: {},
  },
  {
    id: 'soc',
    label: 'Security operations team',
    blurb: '60 analysts, all using AI on long alerts and reports, bursty.',
    inputs: {
      employees: 60,
      shareUsingAi: 1,
      promptsPerPersonPerDay: 40,
      workType: 'long-documents',
      burstFactor: 3,
    },
  },
  {
    id: 'engineering',
    label: 'Engineering on coding assistants',
    blurb: '300 engineers, 80% using AI, 30 coding prompts a day.',
    inputs: {
      employees: 300,
      shareUsingAi: 0.8,
      promptsPerPersonPerDay: 30,
      workType: 'coding',
    },
  },
  {
    id: 'enterprise',
    label: 'Enterprise rollout',
    blurb: '10,000 people, 30% using AI, planned up to 10x growth.',
    inputs: {
      employees: 10_000,
      shareUsingAi: 0.3,
      promptsPerPersonPerDay: 8,
      workType: 'quick-chat',
      growthMultipliers: [1, 2, 5, 10],
    },
  },
];

/** The defaults with a preset's changes on top; the defaults if unknown. */
export function presetInputs(id: string): PlanInputs {
  const preset = PRESETS.find((p) => p.id === id);
  return {...DEFAULT_INPUTS, ...preset?.inputs};
}
