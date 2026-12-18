/**
 * A running clock such as `0:31.4`.
 * It rounds down, so the clock never shows a time that has not been reached yet.
 */
export function formatClock(seconds: number): string {
  const tenths = Math.floor(Math.max(0, seconds) * 10 + 1e-6);
  const minutes = Math.floor(tenths / 600);
  const rest = tenths - minutes * 600;
  const whole = Math.floor(rest / 10);
  return `${minutes}:${String(whole).padStart(2, '0')}.${rest % 10}`;
}

/**
 * Time left, such as `12.3`.
 * It rounds up, so it only shows `0.0` once the time has really run out.
 */
export function formatCountdown(seconds: number): string {
  const tenths = Math.ceil(Math.max(0, seconds) * 10 - 1e-6);
  return `${Math.floor(tenths / 10)}.${tenths % 10}`;
}

/** A final time to the hundredth, such as `44.25s` or `1:34.20`. */
export function formatResult(seconds: number): string {
  const hundredths = Math.round(Math.max(0, seconds) * 100);
  if (hundredths < 6000) {
    return `${(hundredths / 100).toFixed(2)}s`;
  }
  const minutes = Math.floor(hundredths / 6000);
  const rest = (hundredths - minutes * 6000) / 100;
  return `${minutes}:${rest.toFixed(2).padStart(5, '0')}`;
}

/** A limit such as `2:00` or `15s`. */
export function formatLimit(seconds: number): string {
  if (seconds < 60) {
    return `${seconds}s`;
  }
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds - minutes * 60).padStart(2, '0')}`;
}

/** An average time to the tenth, such as `43.1s` or `1:23.2`. */
export function formatTypical(seconds: number): string {
  const tenths = Math.round(Math.max(0, seconds) * 10);
  if (tenths < 600) {
    return `${(tenths / 10).toFixed(1)}s`;
  }
  const minutes = Math.floor(tenths / 600);
  return `${minutes}:${((tenths - minutes * 600) / 10).toFixed(1).padStart(4, '0')}`;
}

/** A whole number with thousands marked, such as `6,588`. */
export function formatCount(count: number): string {
  return count.toLocaleString('en-US');
}

/** A rank such as `1st`, `22nd`, `113th` or `3,412th`. */
export function ordinal(rank: number): string {
  const lastTwo = rank % 100;
  const last = rank % 10;
  let suffix = 'th';
  if (lastTwo < 11 || lastTwo > 13) {
    suffix = last === 1 ? 'st' : last === 2 ? 'nd' : last === 3 ? 'rd' : 'th';
  }
  return `${formatCount(rank)}${suffix}`;
}
