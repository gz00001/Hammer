/** Round axis values (steps of 1, 2 or 5 times a power of ten) covering min..max. */
export function niceTicks(min: number, max: number, target: number): number[] {
  if (min === max) {
    const pad = Math.abs(min) * 0.1 || 1;
    min -= pad;
    max += pad;
  }
  const raw = (max - min) / target;
  const power = 10 ** Math.floor(Math.log10(raw));
  const fraction = raw / power;
  const step = (fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 5 ? 5 : 10) * power;
  const decimals = Math.max(0, -Math.floor(Math.log10(step)));
  const first = Math.floor(min / step);
  const last = Math.ceil(max / step);
  const ticks: number[] = [];
  for (let i = first; i <= last; i++) ticks.push(Number((i * step).toFixed(decimals)));
  return ticks;
}

const DAY_STEPS = [1, 2, 7, 14, 28, 56, 91, 182, 365];

/** Day numbers to label along the time axis, at most `maxTicks` of them. */
export function dateTicks(firstDay: number, lastDay: number, maxTicks: number): number[] {
  const span = lastDay - firstDay;
  const step = DAY_STEPS.find((s) => Math.floor(span / s) + 1 <= maxTicks) ?? 365;
  const ticks: number[] = [];
  for (let day = firstDay; day <= lastDay; day += step) ticks.push(day);
  return ticks;
}
