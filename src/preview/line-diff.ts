import { ensureNonNullable } from '@mnaoumov/typescript-lib/type-guards';

/**
 * One stretch of lines a run rewrites in a note: the lines as they are, and as the run leaves them.
 */
export interface LineChange {
  /**
   * The lines after the run, joined with `\n`. Empty when the run removes the lines.
   */
  readonly after: string;

  /**
   * The lines before the run, joined with `\n`. Empty when the run only adds lines.
   */
  readonly before: string;

  /**
   * The 1-based number of the first line of {@link before} in the note as it is; for a pure addition, the
   * number of the line the addition follows, plus one.
   */
  readonly lineNumber: number;
}

/**
 * Myers' diagonals at one step all share the step's parity, so a step visits every other diagonal.
 */
const DIAGONAL_STEP = 2;

interface LineEdit {
  readonly line: string;
  readonly type: LineEditType;
}

type LineEditType = 'delete' | 'equal' | 'insert';

interface PendingLineChange {
  readonly afterLines: string[];
  readonly beforeLines: string[];
  readonly lineNumber: number;
}

/**
 * The frontier of Myers' algorithm, one furthest-reaching `x` per diagonal `k`, indexed from `-max` to `max`.
 */
class Frontier {
  private readonly offset: number;
  private readonly xs: number[];

  public constructor(max: number, xs?: readonly number[]) {
    this.offset = max;
    this.xs = xs ? [...xs] : Array.from({ length: max + max + 1 }, () => 0);
  }

  public clone(): Frontier {
    return new Frontier(this.offset, this.xs);
  }

  public get(k: number): number {
    return ensureNonNullable(this.xs[this.offset + k]);
  }

  /**
   * Whether diagonal `k` at step `d` is best reached from diagonal `k + 1`, by a move down (an insertion),
   * rather than from `k - 1`, by a move right (a deletion).
   */
  public isDownMove(k: number, d: number): boolean {
    return k === -d || (k !== d && this.get(k - 1) < this.get(k + 1));
  }

  public set(k: number, x: number): void {
    this.xs[this.offset + k] = x;
  }
}

/**
 * Lists the stretches of lines that differ between two versions of a note.
 *
 * A link rewrite changes a line in place, so most changes are one line before and one after; a demotion that
 * appends the file name as a sub-bullet adds a line beside the one it rewrites, which is one stretch of one
 * line before and two after.
 *
 * Lines common to both ends are trimmed first, and the rest is diffed by Myers' `O((N + M) D)` algorithm,
 * whose cost grows with the number of differing lines rather than with the note's length, which a whole-vault
 * preview needs.
 *
 * @param before - The note as it is.
 * @param after - The note as the run leaves it.
 * @returns The differing stretches, in note order. Empty when the two are equal.
 */
export function diffLines(before: string, after: string): LineChange[] {
  if (before === after) {
    return [];
  }

  const beforeLines = before.split('\n');
  const afterLines = after.split('\n');

  let prefixLength = 0;
  while (
    prefixLength < beforeLines.length && prefixLength < afterLines.length && beforeLines[prefixLength] === afterLines[prefixLength]
  ) {
    prefixLength++;
  }

  let suffixLength = 0;
  while (
    suffixLength < beforeLines.length - prefixLength
    && suffixLength < afterLines.length - prefixLength
    && beforeLines[beforeLines.length - 1 - suffixLength] === afterLines[afterLines.length - 1 - suffixLength]
  ) {
    suffixLength++;
  }

  const edits = diffMiddle(
    beforeLines.slice(prefixLength, beforeLines.length - suffixLength),
    afterLines.slice(prefixLength, afterLines.length - suffixLength)
  );

  return groupEdits(edits, prefixLength + 1);
}

function backtrack(beforeLines: readonly string[], afterLines: readonly string[], trace: readonly Frontier[]): LineEdit[] {
  const edits: LineEdit[] = [];
  let x = beforeLines.length;
  let y = afterLines.length;

  for (let d = trace.length - 1; d >= 0; d--) {
    const frontier = ensureNonNullable(trace[d]);
    const k = x - y;
    const isDownMove = frontier.isDownMove(k, d);
    const previousK = isDownMove ? k + 1 : k - 1;
    const previousX = d === 0 ? 0 : frontier.get(previousK);
    const previousY = previousX - previousK;

    while (x > previousX && y > previousY) {
      edits.push({ line: ensureNonNullable(beforeLines[x - 1]), type: 'equal' });
      x--;
      y--;
    }

    if (d === 0) {
      break;
    }

    if (isDownMove) {
      edits.push({ line: ensureNonNullable(afterLines[y - 1]), type: 'insert' });
      y--;
    } else {
      edits.push({ line: ensureNonNullable(beforeLines[x - 1]), type: 'delete' });
      x--;
    }
  }

  return edits.reverse();
}

/**
 * Myers' greedy shortest edit script, with its trace kept so the script can be walked back.
 *
 * @param beforeLines - The lines as they are.
 * @param afterLines - The lines as the run leaves them.
 * @returns The edit script, in order.
 */
function diffMiddle(beforeLines: readonly string[], afterLines: readonly string[]): LineEdit[] {
  return backtrack(beforeLines, afterLines, findTrace(beforeLines, afterLines));
}

/**
 * Runs Myers' forward pass, keeping the frontier as it stood before each step.
 *
 * @param beforeLines - The lines as they are.
 * @param afterLines - The lines as the run leaves them.
 * @returns The frontier before each step, the last being the step that reached the end of both.
 */
function findTrace(beforeLines: readonly string[], afterLines: readonly string[]): Frontier[] {
  const n = beforeLines.length;
  const m = afterLines.length;
  const max = n + m;
  const frontier = new Frontier(max);
  const trace: Frontier[] = [];

  // `diffLines` hands over a non-empty middle, so the end is always reached, at the latest when `d` is `n + m`.
  let isDone = false;
  for (let d = 0; !isDone; d++) {
    trace.push(frontier.clone());
    for (let k = -d; k <= d && !isDone; k += DIAGONAL_STEP) {
      let x = frontier.isDownMove(k, d) ? frontier.get(k + 1) : frontier.get(k - 1) + 1;
      let y = x - k;
      while (x < n && y < m && beforeLines[x] === afterLines[y]) {
        x++;
        y++;
      }

      frontier.set(k, x);
      isDone = x >= n && y >= m;
    }
  }

  return trace;
}

function groupEdits(edits: readonly LineEdit[], firstLineNumber: number): LineChange[] {
  const changes: LineChange[] = [];
  let lineNumber = firstLineNumber;
  let pendingChange: null | PendingLineChange = null;

  function flushPendingChange(): void {
    if (!pendingChange) {
      return;
    }

    changes.push({
      after: pendingChange.afterLines.join('\n'),
      before: pendingChange.beforeLines.join('\n'),
      lineNumber: pendingChange.lineNumber
    });
    pendingChange = null;
  }

  for (const edit of edits) {
    if (edit.type === 'equal') {
      flushPendingChange();
      lineNumber++;
      continue;
    }

    pendingChange ??= { afterLines: [], beforeLines: [], lineNumber };
    if (edit.type === 'delete') {
      pendingChange.beforeLines.push(edit.line);
      lineNumber++;
    } else {
      pendingChange.afterLines.push(edit.line);
    }
  }

  flushPendingChange();
  return changes;
}
