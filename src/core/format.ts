const WHOLE = new Intl.NumberFormat('en-US', {maximumFractionDigits: 0});
const UP_TO_ONE_PLACE = new Intl.NumberFormat('en-US', {
  maximumFractionDigits: 1,
});
const TWO_PLACES = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** 42000 -> "42,000"; 2.5 -> "2.5". */
export function formatCount(value: number): string {
  return UP_TO_ONE_PLACE.format(value);
}

/** 10.71 -> "$11"; whole dollars read better in a plan. */
export function formatUsd(value: number): string {
  return `$${WHOLE.format(value)}`;
}

/** 0.1111 -> "0.11". */
export function formatRate(value: number): string {
  return TWO_PLACES.format(value);
}

/** 0.4 -> "40%". */
export function formatPercent(fraction: number): string {
  return `${UP_TO_ONE_PLACE.format(fraction * 100)}%`;
}

/** Rounds for machine output without trailing zeros: 3650.0 -> "3650". */
export function plainNumber(value: number, places: number): string {
  return String(Number(value.toFixed(places)));
}
