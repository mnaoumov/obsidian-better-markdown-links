import type { AbortSignalComponent } from '@mnaoumov/obsidian-lib/components/abort-signal-component';
import type { PluginNoticeComponent } from '@mnaoumov/obsidian-lib/components/plugin-notice-component';
import type { ResourceLockComponent } from '@mnaoumov/obsidian-lib/resource-lock';
import type {
  App,
  Reference,
  TFile,
  TFolder
} from 'obsidian';

import { castTo } from '@mnaoumov/typescript-lib/object-utils';
import { strictProxy } from '@mnaoumov/typescript-test-toolkit/strict-proxy';
import { Platform } from 'obsidian';
import {
  beforeEach,
  describe,
  expect,
  it,
  vi
} from 'vitest';

import type { PluginSettingsComponent } from '../settings/plugin-settings-component.ts';
import type { PluginSettings } from '../settings/plugin-settings.ts';

vi.mock('@mnaoumov/typescript-lib/abort-controller', () => ({
  abortSignalAny: vi.fn()
}));

vi.mock('@mnaoumov/obsidian-lib/file-system', () => ({
  getMarkdownFiles: vi.fn()
}));

vi.mock('@mnaoumov/obsidian-lib/link', () => ({
  editReferences: vi.fn(),
  editReferencesInContent: vi.fn(),
  extractReferenceFile: vi.fn(),
  generateMarkdownLink: vi.fn(),
  hasEmbedSyntax: vi.fn()
}));

vi.mock('./link-target-exclusion.ts', () => ({
  getLinkTargetExclusionPredicate: vi.fn()
}));

vi.mock('@mnaoumov/obsidian-lib/loop', () => ({
  loop: vi.fn()
}));

vi.mock('@mnaoumov/obsidian-lib/modals/confirm', () => ({
  confirm: vi.fn()
}));

vi.mock('../preview/bulk-run-preview.ts', () => ({
  previewBulkRun: vi.fn()
}));

// eslint-disable-next-line import-x/first, import-x/imports-first -- vi.mock must precede imports.
import { getMarkdownFiles } from '@mnaoumov/obsidian-lib/file-system';
// eslint-disable-next-line import-x/first, import-x/imports-first -- vi.mock must precede imports.
import {
  editReferences,
  editReferencesInContent,
  extractReferenceFile,
  generateMarkdownLink,
  hasEmbedSyntax
} from '@mnaoumov/obsidian-lib/link';
// eslint-disable-next-line import-x/first, import-x/imports-first -- vi.mock must precede imports.
import { loop } from '@mnaoumov/obsidian-lib/loop';
// eslint-disable-next-line import-x/first, import-x/imports-first -- vi.mock must precede imports.
import { confirm } from '@mnaoumov/obsidian-lib/modals/confirm';
// eslint-disable-next-line import-x/first, import-x/imports-first -- vi.mock must precede imports.
import { abortSignalAny } from '@mnaoumov/typescript-lib/abort-controller';

// eslint-disable-next-line import-x/first, import-x/imports-first -- vi.mock must precede imports.
import { previewBulkRun } from '../preview/bulk-run-preview.ts';
// eslint-disable-next-line import-x/first, import-x/imports-first -- vi.mock must precede imports.
import { EmbedDemoter } from './embed-demoter.ts';
// eslint-disable-next-line import-x/first, import-x/imports-first -- vi.mock must precede imports.
import { getLinkTargetExclusionPredicate } from './link-target-exclusion.ts';

const GENERATED_LINK = '[Diagram](<Materials/Diagram.png>)';

interface CreateDemoterOptions {
  readonly shouldAppendFileNameWhenDemotingEmbeds?: boolean;
  readonly shouldCommitBulkOperations?: boolean;
}

interface CreateDemoterResult {
  readonly abortSignal: AbortSignal;
  readonly app: App;
  readonly demoter: EmbedDemoter;
  readonly isPathIgnored: ReturnType<typeof vi.fn>;
  readonly pluginNoticeComponent: PluginNoticeComponent;
  readonly resourceLockComponent: ResourceLockComponent;
}

function createDemoter(options: CreateDemoterOptions = {}): CreateDemoterResult {
  const abortSignal = new AbortController().signal;
  const abortSignalComponent = strictProxy<AbortSignalComponent>({ abortSignal });
  const app = strictProxy<App>({});
  const isPathIgnored = vi.fn<(path: string) => boolean>().mockReturnValue(false);
  const settings = strictProxy<PluginSettings>({
    isPathIgnored,
    shouldAppendFileNameWhenDemotingEmbeds: options.shouldAppendFileNameWhenDemotingEmbeds ?? false,
    shouldCommitBulkOperations: options.shouldCommitBulkOperations ?? false,
    shouldConvertFrontmatterWikilinksToMarkdown: false,
    shouldPreviewBulkConversions: true
  });
  const pluginSettingsComponent = strictProxy<PluginSettingsComponent>({ settings });
  const pluginNoticeComponent = strictProxy<PluginNoticeComponent>({});
  const resourceLockComponent = strictProxy<ResourceLockComponent>({});

  const demoter = new EmbedDemoter({
    abortSignalComponent,
    app,
    pluginNoticeComponent,
    pluginSettingsComponent,
    resourceLockComponent
  });

  return {
    abortSignal,
    app,
    demoter,
    isPathIgnored,
    pluginNoticeComponent,
    resourceLockComponent
  };
}

function createFile(path: string, name = path): TFile {
  return strictProxy<TFile>({ name, path });
}

function createLink(original: string, displayText?: string): Reference {
  return castTo<Reference>({ displayText, link: 'Materials/Diagram.png', original });
}

/**
 * Runs the converter callback the demoter handed to `editReferences` against one link, the way `editReferences`
 * itself would.
 */
async function runLinkConverter(link: Reference): Promise<null | string> {
  const editLinksParams = vi.mocked(editReferences).mock.calls[0]?.[0];
  return await editLinksParams?.referenceConverter(link) ?? null;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(abortSignalAny).mockImplementation((...signals) => signals[0] ?? new AbortController().signal);
  vi.mocked(editReferences).mockResolvedValue(undefined);
  vi.mocked(loop).mockResolvedValue(undefined);
  vi.mocked(getMarkdownFiles).mockReturnValue([]);
  vi.mocked(hasEmbedSyntax).mockReturnValue(true);
  vi.mocked(generateMarkdownLink).mockReturnValue(GENERATED_LINK);
  vi.mocked(getLinkTargetExclusionPredicate).mockReturnValue(null);
});

describe('EmbedDemoter', () => {
  describe('demoteEmbedsInFile', () => {
    it('should throw when the combined abort signal is already aborted', async () => {
      const context = createDemoter();
      const controller = new AbortController();
      controller.abort();
      vi.mocked(abortSignalAny).mockReturnValue(controller.signal);

      await expect(context.demoter.demoteEmbedsInFile({ file: createFile('note.md') })).rejects.toThrow();
      expect(vi.mocked(editReferences)).not.toHaveBeenCalled();
    });

    // An embed whose target `excludeLinkTargetPaths` matches stays an embed (issue #45).
    it('should hand the link target exclusion predicate to editReferences', async () => {
      const context = createDemoter();
      const shouldSkipReference = vi.fn<(reference: Reference) => boolean>();
      vi.mocked(getLinkTargetExclusionPredicate).mockReturnValue(shouldSkipReference);
      const file = createFile('note.md');

      await context.demoter.demoteEmbedsInFile({ file });

      expect(vi.mocked(getLinkTargetExclusionPredicate)).toHaveBeenCalledExactlyOnceWith({
        app: context.app,
        settings: expect.anything() as unknown,
        sourceFile: file
      });
      expect(vi.mocked(editReferences).mock.calls[0]?.[0].shouldSkipReference).toBe(shouldSkipReference);
    });
    it('should edit the links of a non-ignored file', async () => {
      const context = createDemoter();
      const file = createFile('note.md');

      await context.demoter.demoteEmbedsInFile({ file });

      expect(vi.mocked(editReferences)).toHaveBeenCalledOnce();
      const editLinksParams = vi.mocked(editReferences).mock.calls[0]?.[0];
      expect(editLinksParams?.abortSignal).toBe(context.abortSignal);
      expect(editLinksParams?.app).toBe(context.app);
      expect(editLinksParams?.pathOrFile).toBe(file);
      expect(editLinksParams?.pluginNoticeComponent).toBe(context.pluginNoticeComponent);
      expect(editLinksParams?.resourceLockComponent).toBe(context.resourceLockComponent);
      // Demoting an embed inside a heading would change the heading's text and break links to it.
      expect(editLinksParams?.shouldSkipReferencesInHeadings).toBe(true);
    });

    it('should pass no range when none is given, so the whole file is demoted', async () => {
      const context = createDemoter();

      await context.demoter.demoteEmbedsInFile({ file: createFile('note.md') });

      // `editReferences` gates on `offsetRange !== undefined`, so an explicitly `undefined` range and an absent
      // one are the same whole-file case. `normalizeOptionalProperties` is a compile-time cast that keeps
      // `exactOptionalPropertyTypes` happy; it does not strip the key, and does not need to.
      expect(vi.mocked(editReferences).mock.calls[0]?.[0]?.offsetRange).toBeUndefined();
    });

    it('should hand the offset range straight to editReferences, which is what confines a demotion to a selection', async () => {
      const context = createDemoter();
      const offsetRange = { endOffset: 42, startOffset: 10 };

      await context.demoter.demoteEmbedsInFile({ file: createFile('note.md'), offsetRange });

      expect(vi.mocked(editReferences).mock.calls[0]?.[0]?.offsetRange).toBe(offsetRange);
    });

    it('should skip an ignored file when not prompting', async () => {
      const context = createDemoter();
      context.isPathIgnored.mockReturnValue(true);

      await context.demoter.demoteEmbedsInFile({ file: createFile('ignored.md') });

      expect(vi.mocked(confirm)).not.toHaveBeenCalled();
      expect(vi.mocked(editReferences)).not.toHaveBeenCalled();
    });

    it('should skip an ignored file when prompting and the user declines', async () => {
      const context = createDemoter();
      context.isPathIgnored.mockReturnValue(true);
      vi.mocked(confirm).mockResolvedValue(false);

      await context.demoter.demoteEmbedsInFile({
        file: createFile('ignored.md'),
        shouldPromptForExcludedFile: true
      });

      expect(vi.mocked(confirm)).toHaveBeenCalledOnce();
      expect(vi.mocked(editReferences)).not.toHaveBeenCalled();
    });

    it('should demote an ignored file when prompting and the user confirms', async () => {
      const context = createDemoter();
      context.isPathIgnored.mockReturnValue(true);
      vi.mocked(confirm).mockResolvedValue(true);

      await context.demoter.demoteEmbedsInFile({
        file: createFile('ignored.md'),
        shouldPromptForExcludedFile: true
      });

      expect(vi.mocked(editReferences)).toHaveBeenCalledOnce();
    });

    describe('the link converter it hands to editReferences', () => {
      it('should leave a link that is not an embed alone', async () => {
        const context = createDemoter();
        vi.mocked(hasEmbedSyntax).mockReturnValue(false);
        await context.demoter.demoteEmbedsInFile({ file: createFile('note.md') });

        const result = await runLinkConverter(createLink('[[Materials/Diagram.png]]'));

        expect(result).toBeNull();
        expect(vi.mocked(generateMarkdownLink)).not.toHaveBeenCalled();
      });

      it('should leave an embed whose target cannot be extracted alone', async () => {
        const context = createDemoter();
        vi.mocked(extractReferenceFile).mockReturnValue(null);
        await context.demoter.demoteEmbedsInFile({ file: createFile('note.md') });

        const result = await runLinkConverter(createLink('![[missing.png]]'));

        expect(result).toBeNull();
        expect(vi.mocked(generateMarkdownLink)).not.toHaveBeenCalled();
      });

      it('should generate a non-embed link that preserves the original style and alias', async () => {
        const context = createDemoter();
        const file = createFile('note.md');
        const targetFile = createFile('Materials/Diagram.png', 'Diagram.png');
        vi.mocked(extractReferenceFile).mockReturnValue(targetFile);
        await context.demoter.demoteEmbedsInFile({ file });

        const result = await runLinkConverter(createLink('![Diagram](<Materials/Diagram.png>)', 'Diagram'));

        expect(result).toBe(GENERATED_LINK);
        expect(vi.mocked(generateMarkdownLink)).toHaveBeenCalledExactlyOnceWith({
          alias: 'Diagram',
          app: context.app,
          isEmbed: false,
          originalLink: '![Diagram](<Materials/Diagram.png>)',
          sourcePathOrFile: file,
          targetPathOrFile: targetFile
        });
      });

      it('should pass an empty alias when the embed has no display text', async () => {
        const context = createDemoter();
        vi.mocked(extractReferenceFile).mockReturnValue(createFile('Materials/Diagram.png', 'Diagram.png'));
        await context.demoter.demoteEmbedsInFile({ file: createFile('note.md') });

        await runLinkConverter(createLink('![[Materials/Diagram.png]]'));

        expect(vi.mocked(generateMarkdownLink).mock.calls[0]?.[0].alias).toBe('');
      });

      it('should append the target file name as a sub-bullet when the setting is enabled', async () => {
        const context = createDemoter({ shouldAppendFileNameWhenDemotingEmbeds: true });
        vi.mocked(extractReferenceFile).mockReturnValue(createFile('Materials/Diagram.png', 'Diagram.png'));
        await context.demoter.demoteEmbedsInFile({ file: createFile('note.md') });

        const result = await runLinkConverter(createLink('![[Materials/Diagram.png]]'));

        expect(result).toBe(`${GENERATED_LINK}\n  - Diagram.png`);
      });
    });
  });

  describe('demoteEmbedsInFolder', () => {
    it('should loop over markdown files with the entire-vault progress title for the root folder', async () => {
      const context = createDemoter();
      const folder = strictProxy<TFolder>({ path: '/' });

      await context.demoter.demoteEmbedsInFolder({ folder });

      const loopParams = vi.mocked(loop).mock.calls[0]?.[0];
      expect(loopParams?.progressBarTitle).toBe('Demoting embeds to links in entire vault...');
      expect(vi.mocked(getMarkdownFiles)).toHaveBeenCalledWith({
        app: context.app,
        isRecursive: true,
        pathOrFolder: folder
      });
    });

    it('should use the folder-specific progress title for a non-root folder', async () => {
      const context = createDemoter();
      const folder = strictProxy<TFolder>({ path: 'sub/folder' });

      await context.demoter.demoteEmbedsInFolder({ folder });

      const loopParams = vi.mocked(loop).mock.calls[0]?.[0];
      expect(loopParams?.progressBarTitle).toBe('Demoting embeds to links in folder "sub/folder" ...');
    });

    it('should build a notice message and demote each looped file', async () => {
      const context = createDemoter();
      const folder = strictProxy<TFolder>({ path: 'sub' });
      const file = createFile('sub/note.md');
      vi.mocked(loop).mockImplementation(async (params) => {
        params.buildNoticeMessage({ item: file, iterationString: '1/1' });
        await params.processItem(file);
      });

      await context.demoter.demoteEmbedsInFolder({ folder });

      expect(vi.mocked(editReferences)).toHaveBeenCalledOnce();
      expect(vi.mocked(editReferences).mock.calls[0]?.[0].pathOrFile).toBe(file);
    });
    it('should demote only the notes a preview narrowed the run to', async () => {
      const context = createDemoter();
      const file = createFile('sub/planned.md');

      await context.demoter.demoteEmbedsInFolder({ folder: strictProxy<TFolder>({ path: 'sub' }), notes: [file] });

      expect(vi.mocked(loop).mock.calls[0]?.[0].items).toEqual([file]);
      expect(vi.mocked(getMarkdownFiles)).not.toHaveBeenCalled();
    });
  });

  describe('demoteEmbedsInContent', () => {
    it('should leave an excluded note unchanged, as the folder run skips it', async () => {
      const context = createDemoter();
      context.isPathIgnored.mockReturnValue(true);

      expect(await context.demoter.demoteEmbedsInContent({ content: 'body', file: createFile('excluded.md') })).toBe('body');
      expect(vi.mocked(editReferencesInContent)).not.toHaveBeenCalled();
    });

    it('should run the real run\'s pass over the content', async () => {
      const context = createDemoter();
      const file = createFile('note.md');
      vi.mocked(editReferencesInContent).mockResolvedValue('demoted');

      expect(await context.demoter.demoteEmbedsInContent({ content: 'body', file })).toBe('demoted');
      expect(vi.mocked(editReferencesInContent)).toHaveBeenCalledWith(expect.objectContaining({
        app: context.app,
        content: 'body',
        shouldSkipReferencesInHeadings: true
      }));
    });
  });

  describe('previewDemotionInFolder', () => {
    it('should preview the run through the dry run', async () => {
      const context = createDemoter({ shouldCommitBulkOperations: true });
      const folder = strictProxy<TFolder>({ path: 'sub' });
      const file = createFile('sub/note.md');
      vi.mocked(previewBulkRun).mockResolvedValue([file]);
      vi.mocked(editReferencesInContent).mockResolvedValue('demoted');

      expect(await context.demoter.previewDemotionInFolder({ folder })).toEqual([file]);

      const params = vi.mocked(previewBulkRun).mock.calls[0]?.[0];
      expect(params).toMatchObject({
        app: context.app,
        commandName: 'Demote embeds',
        folder,
        isCommitted: Platform.isDesktop,
        isPreviewEnabled: true
      });
      expect(await params?.transform({ content: 'body', file })).toBe('demoted');
    });
  });
});
