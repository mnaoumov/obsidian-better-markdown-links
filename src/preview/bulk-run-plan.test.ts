import type { PluginNoticeComponent } from '@mnaoumov/obsidian-lib/components/plugin-notice-component';
import type {
  App,
  TFile
} from 'obsidian';

import { noopAsync } from '@mnaoumov/typescript-lib/function';
import { castTo } from '@mnaoumov/typescript-lib/object-utils';
import { strictProxy } from '@mnaoumov/typescript-test-toolkit/strict-proxy';
import {
  beforeEach,
  describe,
  expect,
  it,
  vi
} from 'vitest';

import type { PlanBulkRunTransformParams } from './bulk-run-plan.ts';

vi.mock('@mnaoumov/obsidian-lib/loop', () => ({
  loop: vi.fn()
}));

vi.mock('@mnaoumov/obsidian-lib/vault', () => ({
  readSafe: vi.fn()
}));

// eslint-disable-next-line import-x/first, import-x/imports-first -- vi.mock must precede imports.
import { loop } from '@mnaoumov/obsidian-lib/loop';
// eslint-disable-next-line import-x/first, import-x/imports-first -- vi.mock must precede imports.
import { readSafe } from '@mnaoumov/obsidian-lib/vault';

// eslint-disable-next-line import-x/first, import-x/imports-first -- vi.mock must precede imports.
import { planBulkRun } from './bulk-run-plan.ts';

const app = strictProxy<App>({});
const pluginNoticeComponent = strictProxy<PluginNoticeComponent>({});

function createFile(path: string): TFile {
  return strictProxy<TFile>({ path });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(loop).mockImplementation(async (params) => {
    for (const item of params.items) {
      params.buildNoticeMessage({ item, iterationString: '1/1' });
      await params.processItem(item);
    }
  });
});

describe('planBulkRun', () => {
  it('should collect the notes the dry run changes, count the rest, and list the planned notes', async () => {
    const changed = createFile('changed.md');
    const unchanged = createFile('unchanged.md');
    const unreadable = createFile('unreadable.md');
    const contents = new Map<TFile, null | string>([[changed, '[[a]]'], [unchanged, 'plain'], [unreadable, null]]);
    vi.mocked(readSafe).mockImplementation((_app, file) => Promise.resolve(contents.get(castTo<TFile>(file)) ?? null));
    const plannedNotePaths = new Map([['a', 'Inbox/a.md']]);
    const transform = vi.fn(({ content }: PlanBulkRunTransformParams) => Promise.resolve(content.replace('[[a]]', '[a](<Inbox/a.md>)')));

    const plan = await planBulkRun({
      abortSignal: new AbortController().signal,
      app,
      notes: [changed, unchanged, unreadable],
      plannedNotePaths,
      pluginNoticeComponent,
      progressBarTitle: 'Previewing...',
      transform
    });

    expect(plan).toEqual({
      notes: [{ changes: [{ after: '[a](<Inbox/a.md>)', before: '[[a]]', lineNumber: 1 }], file: changed }],
      plannedNotePaths: ['Inbox/a.md'],
      unchangedNoteCount: 1
    });
    expect(transform).toHaveBeenCalledTimes(2);
    const loopParams = vi.mocked(loop).mock.calls[0]?.[0];
    expect(loopParams).toMatchObject({ progressBarTitle: 'Previewing...', shouldContinueOnError: true, shouldShowProgressBar: true });
    expect(loopParams?.buildNoticeMessage({ item: changed, iterationString: '1/3' })).toBe('Previewing note 1/3 - changed.md');
  });

  it('should throw when the run is cancelled while planning', async () => {
    const abortController = new AbortController();
    vi.mocked(loop).mockImplementation(async () => {
      abortController.abort();
      await noopAsync();
    });

    await expect(planBulkRun({
      abortSignal: abortController.signal,
      app,
      notes: [],
      plannedNotePaths: new Map(),
      pluginNoticeComponent,
      progressBarTitle: 'Previewing...',
      transform: vi.fn()
    })).rejects.toThrow();
  });
});
