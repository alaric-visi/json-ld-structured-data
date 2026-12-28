/** More new lines than this is a wholesale change, such as loading the example. */
const HIGHLIGHT_LIMIT = 40;

/**
 * Indexes of the lines in `next` that were not in `previous`, ignoring trailing
 * commas. The unchanged start and end are set aside first, so that a line which
 * also appears elsewhere, such as a day of the week, is marked where it was added.
 */
export function newLines(previous: string, next: string): Set<number> {
  const split = (text: string) => text.split('\n').map((line) => line.replace(/,$/, ''));
  const before = split(previous);
  const after = split(next);

  let start = 0;
  while (start < before.length && start < after.length && before[start] === after[start]) start++;
  let end = 0;
  while (
    end < Math.min(before.length, after.length) - start &&
    before[before.length - 1 - end] === after[after.length - 1 - end]
  ) end++;

  const remaining = new Map<string, number>();
  for (const line of before.slice(start, before.length - end)) {
    remaining.set(line, (remaining.get(line) ?? 0) + 1);
  }
  const added = new Set<number>();
  for (let index = start; index < after.length - end; index++) {
    const count = remaining.get(after[index]) ?? 0;
    if (count > 0) remaining.set(after[index], count - 1);
    else added.add(index);
  }
  return added.size > HIGHLIGHT_LIMIT ? new Set() : added;
}
