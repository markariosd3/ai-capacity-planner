/**
 * Writes public/sample-usage.csv: two working weeks of made-up gateway
 * traffic for 60 people, with a busy late morning. Seeded, so the file is the
 * same on every run. Run with: npx tsx scripts/make-sample-usage.ts
 */
import {writeFileSync} from 'node:fs';

const PEOPLE = 60;
const DAYS = ['01', '02', '03', '04', '07', '08', '09', '10', '11', '14'];
/** Relative traffic for each UTC hour from 8 to 17. */
const HOUR_WEIGHTS = [2, 4, 6, 9, 7, 5, 6, 5, 3, 2];

/** Mulberry32: a small, well-known seeded generator. */
function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pickHour(random: () => number): number {
  const total = HOUR_WEIGHTS.reduce((a, b) => a + b, 0);
  let roll = random() * total;
  for (const [i, weight] of HOUR_WEIGHTS.entries()) {
    roll -= weight;
    if (roll < 0) return 8 + i;
  }
  return 17;
}

const pad = (n: number): string => String(n).padStart(2, '0');

const random = seeded(20261216);
const rows = ['user,timestamp,tokens_in,tokens_out'];
for (const day of DAYS) {
  for (let person = 1; person <= PEOPLE; person++) {
    if (random() < 0.35) continue; // not using AI that day
    const prompts = 3 + Math.floor(random() * 12);
    for (let i = 0; i < prompts; i++) {
      const time = `${pad(pickHour(random))}:${pad(Math.floor(random() * 60))}:00`;
      const tokensIn = 200 + Math.floor(random() * 800);
      const tokensOut = 100 + Math.floor(random() * 500);
      rows.push(
        `user${pad(person)},2026-12-${day}T${time}Z,${String(tokensIn)},${String(tokensOut)}`,
      );
    }
  }
}
writeFileSync(
  new URL('../public/sample-usage.csv', import.meta.url),
  `${rows.join('\n')}\n`,
);
