import type { PluginNoticeComponent } from '@mnaoumov/obsidian-lib/components/plugin-notice-component';
import type {
  App,
  TFile,
  TFolder
} from 'obsidian';

import { strictProxy } from '@mnaoumov/typescript-test-toolkit/strict-proxy';
import {
  beforeEach,
  describe,
  expect,
  it,
  vi
} from 'vitest';

import type {
  BulkRunPlan,
  PlannedNoteChanges
} from './bulk-run-plan.ts';

vi.mock('@mnaoumov/obsidian-lib/file-system', () => ({
  getMarkdownFiles: vi.fn()
}));

vi.mock('@mnaoumov/obsidian-lib/modals/confirm', () => ({
  confirm: vi.fn()
}));

vi.mock('./bulk-run-plan.ts', () => ({
  planBulkRun: vi.fn()
}));

// eslint-disable-next-line import-x/first, import-x/imports-first -- vi.mock must precede imports.
import { getMarkdownFiles } from '@mnaoumov/obsidian-lib/file-system';
// eslint-disable-next-line import-x/first, import-x/imports-first -- vi.mock must precede imports.
import { confirm } from '@mnaoumov/obsidian-lib/modals/confirm';

// eslint-disable-next-line import-x/first, import-x/imports-first -- vi.mock must precede imports.
import { planBulkRun } from './bulk-run-plan.ts';
// eslint-disable-next-line import-x/first, import-x/imports-first -- vi.mock must precede imports.
import { BULK_RUN_PREVIEW_CSS_CLASS } from './bulk-run-preview-css-class.ts';
// eslint-disable-next-line import-x/first, import-x/imports-first -- vi.mock must precede imports.
import {
  buildBulkRunPreviewMessage,
  MAX_PREVIEWED_CHANGES_PER_NOTE,
  MAX_PREVIEWED_NOTES,
  previewBulkRun
} from './bulk-run-preview.ts';

const app = strictProxy<App>({});

function createFile(path: string): TFile {
  return strictProxy<TFile>({ path });
}

function createFolder(path: string): TFolder {
  return strictProxy<TFolder>({ isRoot: () => path === '/', path });
}

function createPlannedNote(path: string, changeCount = 1): PlannedNoteChanges {
  return {
    changes: Array.from({ length: changeCount }, (_, index) => ({ after: `[b${String(index)}](b.md)`, before: `[[b${String(index)}]]`, lineNumber: index + 1 })),
    file: createFile(path)
  };
}

function render(fragment: DocumentFragment): HTMLElement {
  const container = createDiv();
  container.append(fragment);
  return container;
}

describe('buildBulkRunPreviewMessage', () => {
  it('should summarize the run and list each note with its changes before and after', () => {
    const plan: BulkRunPlan = {
      notes: [createPlannedNote('a.md', 2)],
      plannedNotePaths: ['Inbox/new.md'],
      unchangedNoteCount: 3
    };

    const container = render(buildBulkRunPreviewMessage({ isCommitted: false, plan }));

    expect(container.querySelector(':scope .summary')?.textContent).toBe('1 note to rewrite, 2 changes.');
    expect(container.textContent).toContain('3 notes already as the run would leave them');
    expect(container.querySelector(':scope .created-notes summary')?.textContent).toBe('1 note to create');
    expect(container.querySelector(':scope .created-notes .path')?.textContent).toBe('Inbox/new.md');
    expect(container.querySelector(':scope .warning')?.textContent).toContain('Nothing undoes the run');
    expect(container.querySelector(':scope .note .path')?.textContent).toBe('a.md');
    expect(container.querySelector(':scope .note .count')?.textContent).toBe('2');
    const rows = [...container.querySelectorAll(':scope .change')].map((row) => row.textContent);
    expect(rows).toEqual(['1:[[b0]]→[b0](b.md)', '2:[[b1]]→[b1](b.md)']);
  });

  it('should say how to undo a committed run, and leave out what the plan has none of', () => {
    const plan: BulkRunPlan = { notes: [createPlannedNote('a.md')], plannedNotePaths: [], unchangedNoteCount: 0 };

    const container = render(buildBulkRunPreviewMessage({ isCommitted: true, plan }));

    expect(container.querySelector(':scope .warning')).toBeNull();
    expect(container.textContent).toContain('Undo a bulk operation...');
    expect(container.querySelector(':scope .created-notes')).toBeNull();
    expect(container.textContent).not.toContain('already as the run would leave them');
  });

  it('should cap the notes and the changes per note it lists', () => {
    const notes = Array.from({ length: MAX_PREVIEWED_NOTES + 2 }, (_, index) => createPlannedNote(`n${String(index)}.md`));
    notes[0] = createPlannedNote('many.md', MAX_PREVIEWED_CHANGES_PER_NOTE + 1);

    const container = render(buildBulkRunPreviewMessage({ isCommitted: false, plan: { notes, plannedNotePaths: [], unchangedNoteCount: 0 } }));

    expect(container.querySelectorAll(':scope .note')).toHaveLength(MAX_PREVIEWED_NOTES);
    expect(container.textContent).toContain('... and 2 more notes, not listed here.');
    expect(container.querySelector(':scope .note')?.querySelectorAll('.change')).toHaveLength(MAX_PREVIEWED_CHANGES_PER_NOTE);
    expect(container.textContent).toContain('... and 1 more change in this note.');
  });
});

describe('previewBulkRun', () => {
  const notes = [createFile('a.md'), createFile('b.md')];
  let showNotice: ReturnType<typeof vi.fn>;
  let pluginNoticeComponent: PluginNoticeComponent;

  function runPreview(folder: TFolder, isPreviewEnabled = true): Promise<null | readonly TFile[]> {
    return previewBulkRun({
      abortSignal: new AbortController().signal,
      app,
      commandName: 'Convert links',
      folder,
      isCommitted: false,
      isPreviewEnabled,
      plannedNotePaths: new Map(),
      pluginNoticeComponent,
      transform: vi.fn()
    });
  }

  beforeEach(() => {
    vi.clearAllMocks();
    showNotice = vi.fn();
    pluginNoticeComponent = strictProxy<PluginNoticeComponent>({ showNotice: showNotice as PluginNoticeComponent['showNotice'] });
    vi.mocked(getMarkdownFiles).mockReturnValue(notes);
  });

  it('should hand back every note in the folder, asking nothing, when the preview is off', async () => {
    const folder = createFolder('sub');

    expect(await runPreview(folder, false)).toBe(notes);
    expect(vi.mocked(getMarkdownFiles)).toHaveBeenCalledWith({ app, isRecursive: true, pathOrFolder: folder });
    expect(vi.mocked(planBulkRun)).not.toHaveBeenCalled();
    expect(vi.mocked(confirm)).not.toHaveBeenCalled();
  });

  it('should hand back the notes the plan changes once the user confirms', async () => {
    const plannedNote = createPlannedNote('a.md');
    vi.mocked(planBulkRun).mockResolvedValue({ notes: [plannedNote], plannedNotePaths: [], unchangedNoteCount: 1 });
    vi.mocked(confirm).mockResolvedValue(true);

    expect(await runPreview(createFolder('sub'))).toEqual([plannedNote.file]);
    expect(vi.mocked(planBulkRun)).toHaveBeenCalledWith(expect.objectContaining({
      notes,
      progressBarTitle: 'Previewing convert links in folder "sub"...'
    }));
    const confirmParams = vi.mocked(confirm).mock.calls[0]?.[0];
    expect(confirmParams).toMatchObject({ app, cssClasses: [BULK_RUN_PREVIEW_CSS_CLASS], okButtonText: 'Convert links in 1 note' });
    expect(render(confirmParams?.title as DocumentFragment).textContent).toBe('Preview: Convert links in folder "sub"');
  });

  it('should hand back nothing when the user cancels', async () => {
    vi.mocked(planBulkRun).mockResolvedValue({ notes: [createPlannedNote('a.md'), createPlannedNote('b.md')], plannedNotePaths: [], unchangedNoteCount: 0 });
    vi.mocked(confirm).mockResolvedValue(false);

    expect(await runPreview(createFolder('/'))).toBeNull();
    expect(vi.mocked(confirm).mock.calls[0]?.[0].okButtonText).toBe('Convert links in 2 notes');
  });

  it('should say there is nothing to change, and ask nothing, when the plan is empty', async () => {
    vi.mocked(planBulkRun).mockResolvedValue({ notes: [], plannedNotePaths: [], unchangedNoteCount: 2 });

    expect(await runPreview(createFolder('/'))).toBeNull();
    expect(showNotice).toHaveBeenCalledWith('Convert links in entire vault: nothing to change.');
    expect(vi.mocked(confirm)).not.toHaveBeenCalled();
  });
});
