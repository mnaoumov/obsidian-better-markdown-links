import type { PluginNoticeComponent } from '@mnaoumov/obsidian-lib/components/plugin-notice-component';
import type {
  App,
  TFile
} from 'obsidian';

import { loop } from '@mnaoumov/obsidian-lib/loop';
import { readSafe } from '@mnaoumov/obsidian-lib/vault';

import type { LineChange } from './line-diff.ts';

import { diffLines } from './line-diff.ts';

/**
 * What one in-folder or entire-vault run would do, computed without writing anything.
 *
 * Planning is a pass of its own, separate from writing, and runs the same passes the run does, so the preview
 * shows what the run writes rather than a re-derived guess at it.
 */
export interface BulkRunPlan {
  /**
   * The notes the run would rewrite, in vault order, each with what it would change.
   */
  readonly notes: readonly PlannedNoteChanges[];

  /**
   * The notes the run would create, in the order it would create them.
   */
  readonly plannedNotePaths: readonly string[];

  /**
   * How many notes were read and need no change.
   */
  readonly unchangedNoteCount: number;
}

/**
 * Parameters for {@link planBulkRun}.
 */
export interface PlanBulkRunParams {
  readonly abortSignal: AbortSignal;
  readonly app: App;

  /**
   * The notes the run would visit.
   */
  readonly notes: readonly TFile[];

  /**
   * The notes the run would create, keyed by the normalized link name that planned them. Filled by
   * {@link PlanBulkRunParams.transform} and read once every note is planned.
   */
  readonly plannedNotePaths: ReadonlyMap<string, string>;

  readonly pluginNoticeComponent: PluginNoticeComponent;

  /**
   * The progress bar's title while the notes are read.
   */
  readonly progressBarTitle: string;

  /**
   * The dry run of one note: its content as the run would leave it.
   */
  readonly transform: (params: PlanBulkRunTransformParams) => Promise<string>;
}

/**
 * Parameters for {@link PlanBulkRunParams.transform}.
 */
export interface PlanBulkRunTransformParams {
  readonly content: string;
  readonly file: TFile;
}

/**
 * One note a run would rewrite.
 */
export interface PlannedNoteChanges {
  /**
   * The stretches of lines the run would rewrite, in note order.
   */
  readonly changes: readonly LineChange[];

  readonly file: TFile;
}

/**
 * Runs the dry run of a bulk run over every note it would visit, and collects what it would change.
 *
 * A note that cannot be read, or whose dry run fails, is left out of the plan, so the run that follows a
 * confirmation does not visit it either.
 *
 * @param params - See {@link PlanBulkRunParams}.
 * @returns The plan.
 */
export async function planBulkRun(params: PlanBulkRunParams): Promise<BulkRunPlan> {
  const { abortSignal, app, transform } = params;
  const notes: PlannedNoteChanges[] = [];
  let unchangedNoteCount = 0;

  await loop({
    abortSignal,
    buildNoticeMessage: ({ item, iterationString }) => `Previewing note ${iterationString} - ${item.path}`,
    items: [...params.notes],
    pluginNoticeComponent: params.pluginNoticeComponent,
    processItem: async (file) => {
      const content = await readSafe(app, file);
      if (content === null) {
        return;
      }

      const changes = diffLines(content, await transform({ content, file }));
      if (changes.length === 0) {
        unchangedNoteCount++;
        return;
      }

      notes.push({ changes, file });
    },
    progressBarTitle: params.progressBarTitle,
    shouldContinueOnError: true,
    shouldShowProgressBar: true
  });

  abortSignal.throwIfAborted();

  return {
    notes,
    plannedNotePaths: [...params.plannedNotePaths.values()],
    unchangedNoteCount
  };
}
