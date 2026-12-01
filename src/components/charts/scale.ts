/** A point on a chart: x is a day number (days since 1970), so time runs evenly. */
export type ChartPoint = { x: number; y: number };

/** One line on a chart; several share the axes, e.g. the readings (solid, with dots) and a projection (dashed). */
export type ChartSeries = { key: string; points: ChartPoint[]; style: "solid" | "dashed"; dots?: boolean; label?: string };

const NICE_STEPS = [1, 2, 2.5, 5];

/** Ticks every `step` from at or below `low` to at or above `high`. */
function ticksEvery(step: number, low: number, high: number): number[] {
  const from = Math.floor(low / step);
  // toPrecision drops the binary noise of steps like 0.1
  return Array.from({ length: Math.ceil(high / step) - from + 1 }, (_, index) => Number(((from + index) * step).toPrecision(12)));
}

const spanOf = (ticks: number[]) => ticks[ticks.length - 1] - ticks[0];

/**
 * `count` to `count` + 2 round values (steps of 1, 2, 2.5 or 5 times a power of ten) from at or below `min` to at or above `max`,
 * so the first and last can be the ends of an axis: the set that wastes the least room, then the one with fewer ticks.
 * Equal ends are spread apart, so there are always at least two.
 */
export function niceTicks(min: number, max: number, count: number): number[] {
  const spread = min === max ? Math.abs(min) * 0.1 || 1 : 0;
  const low = min - spread;
  const high = max + spread;
  const magnitude = 10 ** Math.floor(Math.log10(high - low));
  const candidates = [magnitude / 100, magnitude / 10, magnitude]
    .flatMap((power) => NICE_STEPS.map((multiple) => multiple * power))
    .map((step) => ticksEvery(step, low, high));
  const fitting = candidates.filter((ticks) => ticks.length >= count && ticks.length <= count + 2);
  return (fitting.length > 0 ? fitting : candidates).reduce((best, ticks) =>
    spanOf(ticks) < spanOf(best) || (spanOf(ticks) === spanOf(best) && ticks.length < best.length) ? ticks : best,
  );
}

/** Maps a value from `domain` onto `range`; a domain of a single value maps to the middle of the range. */
export function linearScale(domain: [number, number], range: [number, number]): (value: number) => number {
  const [d0, d1] = domain;
  const [r0, r1] = range;
  if (d0 === d1) return () => (r0 + r1) / 2;
  return (value) => r0 + ((value - d0) / (d1 - d0)) * (r1 - r0);
}

/** The smallest and largest value; [0, 0] when there are none. */
export function extent(values: number[]): [number, number] {
  if (values.length === 0) return [0, 0];
  return [Math.min(...values), Math.max(...values)];
}

/** The index of the value closest to `target` (the first one on a tie), or -1 when there are none. */
export function nearestIndex(values: number[], target: number): number {
  let best = -1;
  values.forEach((value, index) => {
    if (best === -1 || Math.abs(value - target) < Math.abs(values[best] - target)) best = index;
  });
  return best;
}

/** An SVG path through points already in pixels. */
export function linePath(points: ChartPoint[]): string {
  return points.map((point, index) => `${index === 0 ? "M" : "L"}${point.x},${point.y}`).join("");
}
