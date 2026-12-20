function scaled(value: string): bigint {
  const [whole, fraction = ''] = value.split('.');
  return BigInt(whole! + fraction.padEnd(3, '0'));
}
export function numericProgress(
  baseline: string,
  current: string,
  target: string,
): number | null {
  let denominator = scaled(target) - scaled(baseline),
    numerator = scaled(current) - scaled(baseline);
  if (denominator === 0n) return null;
  if (denominator < 0n) {
    denominator = -denominator;
    numerator = -numerator;
  }
  if (numerator <= 0n) return 0;
  if (numerator >= denominator) return 100;
  return Number((numerator * 1000n + denominator / 2n) / denominator) / 10;
}
export function localDate(instant: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(instant);
  const part = (type: string) => parts.find((p) => p.type === type)!.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}

export function milestoneProgress(
  rows: { status: string; archived: boolean }[],
) {
  const active = rows.filter((x) => !x.archived),
    eligible = active.filter((x) => x.status !== 'paused').length,
    completed = active.filter((x) => x.status === 'completed').length,
    paused = active.filter((x) => x.status === 'paused').length;
  return {
    completed,
    eligible,
    paused,
    percent: eligible ? Math.round((completed / eligible) * 1000) / 10 : null,
  };
}
export function isOverdue(
  row: { status: string; archived: boolean; targetDate: string },
  asOf: string,
) {
  return (
    !row.archived &&
    !['completed', 'paused'].includes(row.status) &&
    row.targetDate < asOf
  );
}
