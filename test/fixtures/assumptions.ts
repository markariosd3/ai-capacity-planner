import type {Assumptions, PlanInputs} from '../../src/core/types';

/** Fixed assumptions so tests do not move when the shipped data file does. */
export const TEST_ASSUMPTIONS: Assumptions = {
  version: 'test-1',
  asOf: '2026-12-16',
  status: 'placeholder',
  note: 'Test data.',
  maxAgeDays: 30,
  sources: [
    {
      id: 'test-prices',
      label: 'Test price list',
      url: 'https://example.com/prices',
      checked: '2026-12-16',
      covers: [
        'modelSizes.small.inputUsdPerMillionTokens',
        'modelSizes.small.outputUsdPerMillionTokens',
      ],
    },
  ],
  hoursPerMonth: 730,
  contextFillLimit: 0.5,
  gpusPerServer: 8,
  spareGpus: 1,
  gpuMemoryGb: 80,
  multiGpuOverhead: 0.1,
  workTypes: {
    'quick-chat': {
      label: 'Quick chat',
      tokensInPerPrompt: 500,
      tokensOutPerPrompt: 300,
      minimumSize: 'small',
    },
    'long-documents': {
      label: 'Long documents',
      tokensInPerPrompt: 8000,
      tokensOutPerPrompt: 800,
      minimumSize: 'medium',
    },
    coding: {
      label: 'Coding',
      tokensInPerPrompt: 3000,
      tokensOutPerPrompt: 1000,
      minimumSize: 'large',
    },
  },
  modelSizes: {
    small: {
      label: 'Small',
      inputUsdPerMillionTokens: 0.15,
      outputUsdPerMillionTokens: 0.6,
      contextWindowTokens: 128000,
      outputTokensPerSecondPerGpu: 3000,
      gpuUsdPerHour: 2.5,
      modelMemoryGb: 40,
    },
    medium: {
      label: 'Medium',
      inputUsdPerMillionTokens: 3,
      outputUsdPerMillionTokens: 15,
      contextWindowTokens: 200000,
      outputTokensPerSecondPerGpu: 1200,
      gpuUsdPerHour: 2.5,
      modelMemoryGb: 40,
    },
    large: {
      label: 'Large',
      inputUsdPerMillionTokens: 15,
      outputUsdPerMillionTokens: 75,
      contextWindowTokens: 200000,
      outputTokensPerSecondPerGpu: 300,
      gpuUsdPerHour: 2.5,
      modelMemoryGb: 40,
    },
  },
};

/** The requirements doc's default inputs. */
export const DOC_DEFAULT_INPUTS: PlanInputs = {
  employees: 500,
  shareUsingAi: 0.4,
  promptsPerPersonPerDay: 10,
  workType: 'quick-chat',
  workingDaysPerMonth: 21,
  busiestHourShare: 0.2,
  burstFactor: 2,
  hosting: 'both',
  growthMultipliers: [1, 2, 5],
};
