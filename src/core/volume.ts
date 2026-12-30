import type {Assumptions, PlanInputs, TokenProfile} from './types';

/** Prompts and tokens a company sends in one month. */
export interface MonthlyVolume {
  readonly promptsPerMonth: number;
  readonly tokensInPerMonth: number;
  readonly tokensOutPerMonth: number;
}

/** The measured token sizes if there are any, else the work type's defaults. */
export function tokenProfileFor(
  inputs: PlanInputs,
  assumptions: Assumptions,
): TokenProfile {
  if (inputs.tokenProfile) {
    return inputs.tokenProfile;
  }
  const {tokensInPerPrompt, tokensOutPerPrompt} =
    assumptions.workTypes[inputs.workType];
  return {tokensInPerPrompt, tokensOutPerPrompt};
}

/** Prompts sent by everyone using AI in one working day. */
export function dailyPrompts(inputs: PlanInputs, usageMultiplier = 1): number {
  return (
    inputs.employees *
    inputs.shareUsingAi *
    inputs.promptsPerPersonPerDay *
    usageMultiplier
  );
}

/** prompts/month = E x a x p x d, then tokens = prompts x tokens per prompt. */
export function monthlyVolume(
  inputs: PlanInputs,
  assumptions: Assumptions,
  usageMultiplier = 1,
): MonthlyVolume {
  const promptsPerMonth =
    dailyPrompts(inputs, usageMultiplier) * inputs.workingDaysPerMonth;
  const tokens = tokenProfileFor(inputs, assumptions);
  return {
    promptsPerMonth,
    tokensInPerMonth: promptsPerMonth * tokens.tokensInPerPrompt,
    tokensOutPerMonth: promptsPerMonth * tokens.tokensOutPerPrompt,
  };
}
