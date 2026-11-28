/**
 * @file
 *
 * The confirmation step before an in-folder or entire-vault run writes anything.
 *
 * The preview message is adapted from the `PreviewModal` of `Embed Link Converter`
 * (https://github.com/yanqingwang/obsidian-embed-link-converter), used under the MIT License:
 *
 * Copyright (c) 2026 rosswang
 *
 * The full license text is in `THIRD-PARTY-NOTICES.md` at the root of this repository.
 */

import type { PluginNoticeComponent } from '@mnaoumov/obsidian-lib/components/plugin-notice-component';
import type {
  App,
  TFile,
  TFolder
} from 'obsidian';

import { getMarkdownFiles } from '@mnaoumov/obsidian-lib/file-system';
import { appendCodeBlock } from '@mnaoumov/obsidian-lib/html-element';
import { confirm } from '@mnaoumov/obsidian-lib/modals/confirm';

import type {
  BulkRunPlan,
  PlanBulkRunTransformParams
} from './bulk-run-plan.ts';
import type { LineChange } from './line-diff.ts';

import { planBulkRun } from './bulk-run-plan.ts';
import { BULK_RUN_PREVIEW_CSS_CLASS } from './bulk-run-preview-css-class.ts';

/**
 * The most notes the preview lists. A larger run is summarized past this many.
 */
export const MAX_PREVIEWED_NOTES = 300;

/**
 * The most changes the preview lists for one note.
 */
export const MAX_PREVIEWED_CHANGES_PER_NOTE = 20;

/**
 * Parameters for {@link buildBulkRunPreviewMessage}.
 */
export interface BuildBulkRunPreviewMessageParams {
  /**
   * Whether the run is committed to git, so the `Undo a bulk operation...` command can revert it.
   */
  readonly isCommitted: boolean;

  readonly plan: BulkRunPlan;
}

/**
 * Parameters for {@link previewBulkRun}.
 */
export interface PreviewBulkRunParams {
  readonly abortSignal: AbortSignal;
  readonly app: App;

  /**
   * The run's name, as its command names it, for example `Convert links`.
   */
  readonly commandName: string;

  readonly folder: TFolder;

  /**
   * See {@link BuildBulkRunPreviewMessageParams.isCommitted}.
   */
  readonly isCommitted: boolean;

  /**
   * Whether to preview the run at all: the `Should preview bulk conversions` setting.
   */
  readonly isPreviewEnabled: boolean;

  /**
   * The notes the run would create, which {@link PreviewBulkRunParams.transform} fills.
   */
  readonly plannedNotePaths: ReadonlyMap<string, string>;

  readonly pluginNoticeComponent: PluginNoticeComponent;

  /**
   * The dry run of one note. See `PlanBulkRunParams.transform`.
   */
  readonly transform: (params: PlanBulkRunTransformParams) => Promise<string>;
}

/**
 * Builds the preview of a bulk run: a summary, the notes it would create, and each note it would rewrite with
 * the lines before and after.
 *
 * It shows the real text before and after rather than a count, because the failure to avoid is a vault-wide
 * rewrite approved without noticing it rewrites the wrong thing, and the only way to notice that in advance is
 * to see it.
 *
 * @param params - See {@link BuildBulkRunPreviewMessageParams}.
 * @returns The message for the confirmation modal.
 */
export function buildBulkRunPreviewMessage(params: BuildBulkRunPreviewMessageParams): DocumentFragment {
  const { plan } = params;
  const changeCount = plan.notes.reduce((sum, note) => sum + note.changes.length, 0);

  return createFragment((f) => {
    f.createEl('p', {
      cls: 'summary',
      text: `${pluralize(plan.notes.length, 'note')} to rewrite, ${pluralize(changeCount, 'change')}.`
    });

    if (plan.unchangedNoteCount > 0) {
      f.createEl('p', {
        cls: 'muted',
        text: `${pluralize(plan.unchangedNoteCount, 'note')} already as the run would leave them, and will not be touched.`
      });
    }

    if (plan.plannedNotePaths.length > 0) {
      const createdNotes = f.createEl('details', { cls: 'created-notes' });
      createdNotes.createEl('summary', { text: `${pluralize(plan.plannedNotePaths.length, 'note')} to create` });
      for (const path of plan.plannedNotePaths) {
        createdNotes.createDiv({ cls: 'path', text: path });
      }
    }

    const undoNote = f.createEl('p', { cls: params.isCommitted ? 'muted' : 'warning' });
    if (params.isCommitted) {
      undoNote.appendText('The run is committed to git, and the ');
      appendCodeBlock(undoNote, 'Undo a bulk operation...');
      undoNote.appendText(' command reverts it.');
    } else {
      undoNote.appendText('Nothing undoes the run but Obsidian\'s file recovery, or a backup of the vault.');
    }

    const list = f.createDiv({ cls: 'notes' });
    const shownNotes = plan.notes.slice(0, MAX_PREVIEWED_NOTES);
    for (const note of shownNotes) {
      renderNote(list, note.file.path, note.changes);
    }

    if (plan.notes.length > shownNotes.length) {
      list.createEl('p', {
        cls: 'muted',
        text: `... and ${pluralize(plan.notes.length - shownNotes.length, 'more note')}, not listed here.`
      });
    }
  });
}

/**
 * Plans a bulk run, shows what it would change, and asks whether to go on.
 *
 * With the preview off it asks nothing and answers every note in the folder, which is the run as it was before
 * the preview existed.
 *
 * @param params - See {@link PreviewBulkRunParams}.
 * @returns The notes to run on: the ones the preview showed changes for, once confirmed. `null` when the user
 * cancelled, or when there is nothing to change.
 */
export async function previewBulkRun(params: PreviewBulkRunParams): Promise<null | readonly TFile[]> {
  const { app, folder } = params;
  const notes = getMarkdownFiles({ app, isRecursive: true, pathOrFolder: folder });

  if (!params.isPreviewEnabled) {
    return notes;
  }

  const scope = folder.isRoot() ? 'entire vault' : `folder "${folder.path}"`;
  const plan = await planBulkRun({
    abortSignal: params.abortSignal,
    app,
    notes,
    plannedNotePaths: params.plannedNotePaths,
    pluginNoticeComponent: params.pluginNoticeComponent,
    progressBarTitle: `Previewing ${params.commandName.toLowerCase()} in ${scope}...`,
    transform: params.transform
  });

  if (plan.notes.length === 0) {
    params.pluginNoticeComponent.showNotice(`${params.commandName} in ${scope}: nothing to change.`);
    return null;
  }

  const shouldRun = await confirm({
    app,
    cssClasses: [BULK_RUN_PREVIEW_CSS_CLASS],
    message: buildBulkRunPreviewMessage({ isCommitted: params.isCommitted, plan }),
    okButtonText: `${params.commandName} in ${pluralize(plan.notes.length, 'note')}`,
    title: createFragment((f) => {
      f.appendText('Preview: ');
      appendCodeBlock(f, params.commandName);
      f.appendText(` in ${scope}`);
    })
  });

  return shouldRun ? plan.notes.map((note) => note.file) : null;
}

function pluralize(count: number, noun: string): string {
  return `${String(count)} ${noun}${count === 1 ? '' : 's'}`;
}

function renderNote(parent: HTMLElement, path: string, changes: readonly LineChange[]): void {
  const details = parent.createEl('details', { cls: 'note' });
  const summary = details.createEl('summary');
  summary.createSpan({ cls: 'path', text: path });
  summary.createSpan({ cls: 'count', text: String(changes.length) });

  const shownChanges = changes.slice(0, MAX_PREVIEWED_CHANGES_PER_NOTE);
  for (const change of shownChanges) {
    const row = details.createDiv({ cls: 'change' });
    row.createSpan({ cls: 'line-number', text: `${String(change.lineNumber)}:` });
    row.createSpan({ cls: 'before', text: change.before });
    row.createSpan({ cls: 'arrow', text: '→' });
    row.createSpan({ cls: 'after', text: change.after });
  }

  if (changes.length > shownChanges.length) {
    details.createEl('p', {
      cls: 'muted',
      text: `... and ${pluralize(changes.length - shownChanges.length, 'more change')} in this note.`
    });
  }
}
