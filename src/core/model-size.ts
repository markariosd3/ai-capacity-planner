import {
  MODEL_SIZES,
  type Assumptions,
  type ModelSize,
  type TokenProfile,
  type WorkType,
} from './types';

/** Which check settled the recommendation. */
export type DecidedBy = 'smallest-size' | 'quality-tier' | 'context-window';

export type SizeRecommendation =
  | {
      readonly fits: true;
      readonly size: ModelSize;
      readonly decidedBy: DecidedBy;
    }
  | {readonly fits: false; readonly decidedBy: 'context-window'};

function meetsQualityTier(
  size: ModelSize,
  workType: WorkType,
  assumptions: Assumptions,
): boolean {
  const minimum = assumptions.workTypes[workType].minimumSize;
  return MODEL_SIZES.indexOf(size) >= MODEL_SIZES.indexOf(minimum);
}

function fitsContextWindow(
  size: ModelSize,
  tokens: TokenProfile,
  assumptions: Assumptions,
): boolean {
  const room =
    assumptions.modelSizes[size].contextWindowTokens *
    assumptions.contextFillLimit;
  return tokens.tokensInPerPrompt + tokens.tokensOutPerPrompt <= room;
}

/**
 * The smallest size that clears both checks: the work type's quality tier, and
 * a prompt plus answer that fits within the allowed share of the context
 * window. Also says which check ruled out the sizes below it.
 */
export function recommendModelSize(
  workType: WorkType,
  tokens: TokenProfile,
  assumptions: Assumptions,
): SizeRecommendation {
  let decidedBy: DecidedBy = 'smallest-size';
  for (const size of MODEL_SIZES) {
    if (!meetsQualityTier(size, workType, assumptions)) {
      decidedBy = 'quality-tier';
      continue;
    }
    if (!fitsContextWindow(size, tokens, assumptions)) {
      decidedBy = 'context-window';
      continue;
    }
    return {fits: true, size, decidedBy};
  }
  return {fits: false, decidedBy: 'context-window'};
}
