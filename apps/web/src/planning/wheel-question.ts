import type { Assessment } from '@kompass/contracts/planning';

type Ratings = Pick<
  Assessment['entries'][number],
  'importance' | 'satisfaction' | 'target'
>;

export function wheelQuestion(
  { importance, satisfaction, target }: Ratings,
  prior?: number | null,
) {
  if (satisfaction === null) return null;
  if (importance !== null && importance >= 8 && satisfaction <= 5)
    return 'attention';
  if (target !== null && target - satisfaction >= 3) return 'gap';
  if (prior != null && satisfaction > prior) return 'progress';
  return null;
}
