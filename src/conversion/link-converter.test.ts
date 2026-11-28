import type { AbortSignalComponent } from '@mnaoumov/obsidian-lib/components/abort-signal-component';
import type { PluginNoticeComponent } from '@mnaoumov/obsidian-lib/components/plugin-notice-component';
import type {
  LinkPathStyle,
  LinkStyle
} from '@mnaoumov/obsidian-lib/link';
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
  // `LinkPathStyle` and `LinkStyle` are real value imports in the converter now, so the mock has to carry
  // them.
  LinkPathStyle: {
    AbsolutePathInVault: 'AbsolutePathInVault',
    ObsidianSettingsDefault: 'ObsidianSettingsDefault',
    RelativePathToTheSource: 'RelativePathToTheSource',
    ShortestPathWhenPossible: 'ShortestPathWhenPossible'
  },
  LinkStyle: {
    Markdown: 'Markdown',
    ObsidianSettingsDefault: 'ObsidianSettingsDefault',
    PreserveExisting: 'PreserveExisting',
    Wikilink: 'Wikilink'
  },
  updateFileUrlLinksInContent: vi.fn(),
  updateFileUrlLinksInFile: vi.fn(),
  updateReferencesInContent: vi.fn(),
  updateReferencesInFile: vi.fn()
}));

vi.mock('../preview/bulk-run-preview.ts', () => ({
  previewBulkRun: vi.fn()
}));

vi.mock('../github-heading-anchors/github-heading-anchor-link.ts', () => ({
  toGitHubHeadingAnchorLink: vi.fn()
}));

vi.mock('./frontmatter-wikilink-style.ts', () => ({
  getLinkStyleForReference: vi.fn()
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

vi.mock('@mnaoumov/obsidian-lib/vault', () => ({
  readSafe: vi.fn()
}));

vi.mock('./unresolved-link-resolver.ts', () => ({
  resolveUnresolvedLinksInContent: vi.fn(),
  resolveUnresolvedLinksInFile: vi.fn()
}));

// eslint-disable-next-line import-x/first, import-x/imports-first -- vi.mock must precede imports.
import { getMarkdownFiles } from '@mnaoumov/obsidian-lib/file-system';
// eslint-disable-next-line import-x/first, import-x/imports-first -- vi.mock must precede imports.
import {
  editReferences,
  editReferencesInContent,
  extractReferenceFile,
  generateMarkdownLink,
  updateFileUrlLinksInContent,
  updateFileUrlLinksInFile,
  updateReferencesInContent,
  updateReferencesInFile
} from '@mnaoumov/obsidian-lib/link';
// eslint-disable-next-line import-x/first, import-x/imports-first -- vi.mock must precede imports.
import { loop } from '@mnaoumov/obsidian-lib/loop';
// eslint-disable-next-line import-x/first, import-x/imports-first -- vi.mock must precede imports.
import { confirm } from '@mnaoumov/obsidian-lib/modals/confirm';
// eslint-disable-next-line import-x/first, import-x/imports-first -- vi.mock must precede imports.
import { readSafe } from '@mnaoumov/obsidian-lib/vault';
// eslint-disable-next-line import-x/first, import-x/imports-first -- vi.mock must precede imports.
import { abortSignalAny } from '@mnaoumov/typescript-lib/abort-controller';

// eslint-disable-next-line import-x/first, import-x/imports-first -- vi.mock must precede imports.
import { toGitHubHeadingAnchorLink } from '../github-heading-anchors/github-heading-anchor-link.ts';
// eslint-disable-next-line import-x/first, import-x/imports-first -- vi.mock must precede imports.
import { previewBulkRun } from '../preview/bulk-run-preview.ts';
// eslint-disable-next-line import-x/first, import-x/imports-first -- vi.mock must precede imports.
import { getLinkStyleForReference } from './frontmatter-wikilink-style.ts';
// eslint-disable-next-line import-x/first, import-x/imports-first -- vi.mock must precede imports.
import { LinkConverter } from './link-converter.ts';
// eslint-disable-next-line import-x/first, import-x/imports-first -- vi.mock must precede imports.
import { getLinkTargetExclusionPredicate } from './link-target-exclusion.ts';
// eslint-disable-next-line import-x/first, import-x/imports-first -- vi.mock must precede imports.
import {
  resolveUnresolvedLinksInContent,
  resolveUnresolvedLinksInFile
} from './unresolved-link-resolver.ts';

const LINK_STYLE = castTo<LinkStyle>('ObsidianSettingsDefault');
const LINK_PATH_STYLE = castTo<LinkPathStyle>('ObsidianSettingsDefault');

interface CreateConverterOptions {
  readonly shouldCommitBulkOperations?: boolean;
  readonly shouldCreateMissingNotes?: boolean;
  readonly shouldNormalizeFileLinks?: boolean;
  readonly shouldPreviewBulkConversions?: boolean;
  readonly shouldResolveLinksViaAliases?: boolean;
  readonly shouldUseGitHubHeadingAnchors?: boolean;
}

interface CreateConverterResult {
  readonly abortSignal: AbortSignal;
  readonly app: App;
  readonly buildLinkPathStyleParams: ReturnType<typeof vi.fn>;
  readonly converter: LinkConverter;
  readonly getActiveFile: ReturnType<typeof vi.fn>;
  readonly getLinkPathStyle: ReturnType<typeof vi.fn>;
  readonly getLinkStyle: ReturnType<typeof vi.fn>;
  readonly isPathIgnored: ReturnType<typeof vi.fn>;
  readonly pluginNoticeComponent: PluginNoticeComponent;
  readonly resourceLockComponent: ResourceLockComponent;
}

function createConverter(options: CreateConverterOptions = {}): CreateConverterResult {
  const abortSignal = new AbortController().signal;
  const abortSignalComponent = strictProxy<AbortSignalComponent>({ abortSignal });
  const getActiveFile = vi.fn();
  const app = strictProxy<App>({
    workspace: {
      getActiveFile
    }
  });
  const isPathIgnored = vi.fn<(path: string) => boolean>().mockReturnValue(false);
  const getLinkStyle = vi.fn<() => LinkStyle>().mockReturnValue(LINK_STYLE);
  const getLinkPathStyle = vi.fn<() => LinkPathStyle>().mockReturnValue(LINK_PATH_STYLE);
  // The decoration half of this is `PluginSettings`' own business and is pinned in its own suite. What
  // matters here is WHICH style the converter hands it, and that whatever comes back is spread into the
  // call.
  const buildLinkPathStyleParams = vi.fn((linkPathStyle: LinkPathStyle) => ({ linkPathStyle }));
  const settings = strictProxy<PluginSettings>({
    buildLinkPathStyleParams,
    getLinkPathStyle,
    getLinkStyle,
    isPathIgnored,
    shouldCommitBulkOperations: options.shouldCommitBulkOperations ?? false,
    shouldConvertFrontmatterWikilinksToMarkdown: false,
    shouldCreateMissingNotes: options.shouldCreateMissingNotes ?? false,
    shouldNormalizeFileLinks: options.shouldNormalizeFileLinks ?? true,
    shouldPreviewBulkConversions: options.shouldPreviewBulkConversions ?? true,
    shouldResolveLinksViaAliases: options.shouldResolveLinksViaAliases ?? false,
    shouldUseAngleBrackets: true,
    shouldUseGitHubHeadingAnchors: options.shouldUseGitHubHeadingAnchors ?? false
  });
  const pluginSettingsComponent = strictProxy<PluginSettingsComponent>({ settings });
  const pluginNoticeComponent = strictProxy<PluginNoticeComponent>({});
  const resourceLockComponent = strictProxy<ResourceLockComponent>({});

  const converter = new LinkConverter({
    abortSignalComponent,
    app,
    pluginNoticeComponent,
    pluginSettingsComponent,
    resourceLockComponent
  });

  return {
    abortSignal,
    app,
    buildLinkPathStyleParams,
    converter,
    getActiveFile,
    getLinkPathStyle,
    getLinkStyle,
    isPathIgnored,
    pluginNoticeComponent,
    resourceLockComponent
  };
}

function createFile(path: string): TFile {
  return strictProxy<TFile>({ path });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(abortSignalAny).mockImplementation((...signals) => signals[0] ?? new AbortController().signal);
  vi.mocked(updateReferencesInFile).mockResolvedValue(undefined);
  vi.mocked(updateFileUrlLinksInFile).mockResolvedValue(undefined);
  vi.mocked(editReferences).mockResolvedValue(undefined);
  vi.mocked(loop).mockResolvedValue(undefined);
  vi.mocked(getMarkdownFiles).mockReturnValue([]);
  vi.mocked(resolveUnresolvedLinksInFile).mockResolvedValue(undefined);
  vi.mocked(getLinkTargetExclusionPredicate).mockReturnValue(null);
});

describe('LinkConverter', () => {
  describe('convertLinksInFile', () => {
    it('should throw when the combined abort signal is already aborted', async () => {
      const context = createConverter();
      const controller = new AbortController();
      controller.abort();
      vi.mocked(abortSignalAny).mockReturnValue(controller.signal);

      await expect(context.converter.convertLinksInFile({ file: createFile('note.md') })).rejects.toThrow();
      expect(vi.mocked(updateReferencesInFile)).not.toHaveBeenCalled();
    });

    it('should update links for a non-ignored file', async () => {
      const context = createConverter();
      const file = createFile('note.md');

      await context.converter.convertLinksInFile({ file });

      expect(context.getLinkStyle).toHaveBeenCalledOnce();
      expect(context.getLinkPathStyle).toHaveBeenCalledOnce();
      expect(vi.mocked(updateReferencesInFile)).toHaveBeenCalledExactlyOnceWith({
        abortSignal: context.abortSignal,
        app: context.app,
        linkPathStyle: LINK_PATH_STYLE,
        linkStyle: LINK_STYLE,
        linkStyleProvider: expect.any(Function) as unknown,
        newSourcePathOrFile: file,
        pluginNoticeComponent: context.pluginNoticeComponent,
        resourceLockComponent: context.resourceLockComponent,
        shouldSkipReference: null,
        shouldSkipReferencesInHeadings: true
      });
    });

    // The predicate is `getLinkTargetExclusionPredicate`'s, pinned in its own suite. What matters here is that
    // every pass gets the same one, so a link left alone by one pass is not rewritten by the next (issue #45).
    it('should hand the link target exclusion predicate to all three passes', async () => {
      const context = createConverter({ shouldNormalizeFileLinks: true, shouldResolveLinksViaAliases: true });
      const shouldSkipReference = vi.fn<(reference: Reference) => boolean>();
      vi.mocked(getLinkTargetExclusionPredicate).mockReturnValue(shouldSkipReference);
      const file = createFile('note.md');

      await context.converter.convertLinksInFile({ file, shouldResolveUnresolvedLinks: true });

      expect(vi.mocked(getLinkTargetExclusionPredicate)).toHaveBeenCalledExactlyOnceWith({
        app: context.app,
        settings: expect.anything() as unknown,
        sourceFile: file
      });
      expect(vi.mocked(resolveUnresolvedLinksInFile).mock.calls[0]?.[0].shouldSkipReference).toBe(shouldSkipReference);
      expect(vi.mocked(updateReferencesInFile).mock.calls[0]?.[0].shouldSkipReference).toBe(shouldSkipReference);
      expect(vi.mocked(updateFileUrlLinksInFile).mock.calls[0]?.[0].shouldSkipReference).toBe(shouldSkipReference);
    });

    // The per-reference decision is `getLinkStyleForReference`'s, pinned in its own suite. What matters here
    // is that the provider hands it the run's style and the setting, and returns what it answers.
    it('should decide the style per reference through getLinkStyleForReference', async () => {
      const context = createConverter();
      vi.mocked(getLinkStyleForReference).mockReturnValue(castTo<LinkStyle>('Wikilink'));
      const reference = { link: 'table.base', original: '[[table.base]]' };

      await context.converter.convertLinksInFile({
        file: createFile('note.md'),
        shouldForceMarkdownLinkStyle: true
      });

      const linkStyleProvider = vi.mocked(updateReferencesInFile).mock.calls[0]?.[0].linkStyleProvider;
      expect(linkStyleProvider?.(reference)).toBe('Wikilink');
      expect(vi.mocked(getLinkStyleForReference)).toHaveBeenCalledExactlyOnceWith({
        linkStyle: 'Markdown',
        reference,
        shouldConvertFrontmatterWikilinksToMarkdown: false
      });
    });

    it('should force the markdown style without consulting the setting when asked to', async () => {
      const context = createConverter();

      await context.converter.convertLinksInFile({
        file: createFile('note.md'),
        shouldForceMarkdownLinkStyle: true
      });

      expect(context.getLinkStyle).not.toHaveBeenCalled();
      expect(vi.mocked(updateReferencesInFile).mock.calls[0]?.[0].linkStyle).toBe('Markdown');
    });

    it('should force the relative path style without consulting the setting when asked to', async () => {
      const context = createConverter();

      await context.converter.convertLinksInFile({
        file: createFile('note.md'),
        shouldForceRelativeLinkPathStyle: true
      });

      expect(context.getLinkPathStyle).not.toHaveBeenCalled();
      expect(context.buildLinkPathStyleParams).toHaveBeenCalledExactlyOnceWith('RelativePathToTheSource');
      expect(vi.mocked(updateReferencesInFile).mock.calls[0]?.[0].linkPathStyle).toBe('RelativePathToTheSource');
    });

    // The two forced surfaces are independent: forcing the path style must not also force the link style.
    it('should leave the link style to the setting when only the path style is forced', async () => {
      const context = createConverter();

      await context.converter.convertLinksInFile({
        file: createFile('note.md'),
        shouldForceRelativeLinkPathStyle: true
      });

      expect(context.getLinkStyle).toHaveBeenCalledOnce();
      expect(vi.mocked(updateReferencesInFile).mock.calls[0]?.[0].linkStyle).toBe(LINK_STYLE);
    });

    // The decorations come from `buildLinkPathStyleParams`, so whatever it returns has to reach the call
    // rather than being dropped on the way.
    it('should spread the path params the settings build', async () => {
      const context = createConverter();
      context.buildLinkPathStyleParams.mockReturnValue({
        linkPathStyle: 'RelativePathToTheSource',
        shouldUseLeadingDotForRelativePaths: true,
        shouldUseLeadingSlashForAbsolutePaths: false
      });

      await context.converter.convertLinksInFile({ file: createFile('note.md') });

      expect(vi.mocked(updateReferencesInFile).mock.calls[0]?.[0]).toMatchObject({
        linkPathStyle: 'RelativePathToTheSource',
        shouldUseLeadingDotForRelativePaths: true,
        shouldUseLeadingSlashForAbsolutePaths: false
      });
    });

    it('should normalize file links after updating links when the setting is enabled', async () => {
      const context = createConverter({ shouldNormalizeFileLinks: true });
      const file = createFile('note.md');

      await context.converter.convertLinksInFile({ file });

      expect(vi.mocked(updateFileUrlLinksInFile)).toHaveBeenCalledExactlyOnceWith({
        abortSignal: context.abortSignal,
        app: context.app,
        pathOrFile: file,
        pluginNoticeComponent: context.pluginNoticeComponent,
        resourceLockComponent: context.resourceLockComponent,
        shouldSkipReference: null,
        shouldSkipReferencesInHeadings: true,
        shouldUseAngleBrackets: true
      });
    });

    it('should not normalize file links when the setting is disabled', async () => {
      const context = createConverter({ shouldNormalizeFileLinks: false });

      await context.converter.convertLinksInFile({ file: createFile('note.md') });

      expect(vi.mocked(updateReferencesInFile)).toHaveBeenCalledOnce();
      expect(vi.mocked(updateFileUrlLinksInFile)).not.toHaveBeenCalled();
    });

    it('should skip an ignored file when not prompting', async () => {
      const context = createConverter();
      context.isPathIgnored.mockReturnValue(true);

      await context.converter.convertLinksInFile({ file: createFile('ignored.md') });

      expect(vi.mocked(confirm)).not.toHaveBeenCalled();
      expect(vi.mocked(updateReferencesInFile)).not.toHaveBeenCalled();
    });

    it('should skip an ignored file when prompting and the user declines', async () => {
      const context = createConverter();
      context.isPathIgnored.mockReturnValue(true);
      vi.mocked(confirm).mockResolvedValue(false);

      await context.converter.convertLinksInFile({
        file: createFile('ignored.md'),
        shouldPromptForExcludedFile: true
      });

      expect(vi.mocked(confirm)).toHaveBeenCalledOnce();
      expect(vi.mocked(updateReferencesInFile)).not.toHaveBeenCalled();
    });

    it('should convert an ignored file when prompting and the user confirms', async () => {
      const context = createConverter();
      const file = createFile('ignored.md');
      context.isPathIgnored.mockReturnValue(true);
      vi.mocked(confirm).mockResolvedValue(true);

      await context.converter.convertLinksInFile({
        file,
        shouldPromptForExcludedFile: true
      });

      expect(vi.mocked(updateReferencesInFile)).toHaveBeenCalledOnce();
    });

    describe('selection range', () => {
      const OFFSET_RANGE = { endOffset: 40, startOffset: 10 };

      it('should read nothing and pass no range when none is given', async () => {
        const context = createConverter({ shouldResolveLinksViaAliases: true });

        await context.converter.convertLinksInFile({ file: createFile('note.md'), shouldResolveUnresolvedLinks: true });

        expect(vi.mocked(readSafe)).not.toHaveBeenCalled();
        expect(vi.mocked(resolveUnresolvedLinksInFile).mock.calls[0]?.[0].offsetRange).toBeUndefined();
        expect(vi.mocked(updateReferencesInFile).mock.calls[0]?.[0].offsetRange).toBeUndefined();
        expect(vi.mocked(updateFileUrlLinksInFile).mock.calls[0]?.[0].offsetRange).toBeUndefined();
      });

      it('should hand every pass the same range when no pass changes the length', async () => {
        const context = createConverter({ shouldResolveLinksViaAliases: true });
        vi.mocked(readSafe).mockResolvedValue('x'.repeat(100));

        await context.converter.convertLinksInFile({
          file: createFile('note.md'),
          offsetRange: OFFSET_RANGE,
          shouldResolveUnresolvedLinks: true
        });

        expect(vi.mocked(resolveUnresolvedLinksInFile).mock.calls[0]?.[0].offsetRange).toEqual(OFFSET_RANGE);
        expect(vi.mocked(updateReferencesInFile).mock.calls[0]?.[0].offsetRange).toEqual(OFFSET_RANGE);
        expect(vi.mocked(updateFileUrlLinksInFile).mock.calls[0]?.[0].offsetRange).toEqual(OFFSET_RANGE);
      });

      // Each pass rewrites only links inside the range, so the text before the start is untouched and the
      // end moves by exactly the change in length. Reusing the original range would let a lengthened link
      // fall out of the selection, or a shortened one pull the next, unselected, link in.
      it('should move the end, and only the end, by what each earlier pass changed the length by', async () => {
        const context = createConverter({ shouldResolveLinksViaAliases: true });
        const RESOLVE_GROWTH = 7;
        const UPDATE_SHRINK = 3;
        vi.mocked(readSafe)
          .mockResolvedValueOnce('x'.repeat(100))
          .mockResolvedValueOnce('x'.repeat(100 + RESOLVE_GROWTH))
          .mockResolvedValueOnce('x'.repeat(100 + RESOLVE_GROWTH - UPDATE_SHRINK));

        await context.converter.convertLinksInFile({
          file: createFile('note.md'),
          offsetRange: OFFSET_RANGE,
          shouldResolveUnresolvedLinks: true
        });

        expect(vi.mocked(resolveUnresolvedLinksInFile).mock.calls[0]?.[0].offsetRange).toEqual(OFFSET_RANGE);
        expect(vi.mocked(updateReferencesInFile).mock.calls[0]?.[0].offsetRange).toEqual({
          endOffset: OFFSET_RANGE.endOffset + RESOLVE_GROWTH,
          startOffset: OFFSET_RANGE.startOffset
        });
        expect(vi.mocked(updateFileUrlLinksInFile).mock.calls[0]?.[0].offsetRange).toEqual({
          endOffset: OFFSET_RANGE.endOffset + RESOLVE_GROWTH - UPDATE_SHRINK,
          startOffset: OFFSET_RANGE.startOffset
        });
      });

      it('should measure the length before the first pass reads the note, so the editor buffer is flushed first', async () => {
        const context = createConverter({ shouldNormalizeFileLinks: false });
        vi.mocked(readSafe).mockResolvedValue('x'.repeat(100));

        await context.converter.convertLinksInFile({ file: createFile('note.md'), offsetRange: OFFSET_RANGE });

        expect(vi.mocked(readSafe)).toHaveBeenCalledOnce();
        expect(vi.mocked(readSafe).mock.invocationCallOrder[0])
          .toBeLessThan(vi.mocked(updateReferencesInFile).mock.invocationCallOrder[0] ?? 0);
        expect(vi.mocked(updateReferencesInFile).mock.calls[0]?.[0].offsetRange).toEqual(OFFSET_RANGE);
      });

      it('should measure a note that vanished between passes as empty', async () => {
        const context = createConverter();
        vi.mocked(readSafe).mockResolvedValueOnce('x'.repeat(100)).mockResolvedValueOnce(null);

        await context.converter.convertLinksInFile({ file: createFile('note.md'), offsetRange: OFFSET_RANGE });

        // The end moves by -100 and would fall below the start; obsidian-lib rejects such a range at its entry
        // point, which is the loud failure wanted for a note deleted mid-conversion.
        expect(vi.mocked(updateFileUrlLinksInFile).mock.calls[0]?.[0].offsetRange?.endOffset).toBe(OFFSET_RANGE.endOffset - 100);
      });
    });

    describe('unresolved link resolution', () => {
      it('should not resolve unresolved links when the caller does not ask for it', async () => {
        const context = createConverter({ shouldCreateMissingNotes: true, shouldResolveLinksViaAliases: true });

        await context.converter.convertLinksInFile({ file: createFile('note.md') });

        expect(vi.mocked(resolveUnresolvedLinksInFile)).not.toHaveBeenCalled();
      });

      it('should not resolve unresolved links when both settings are disabled', async () => {
        const context = createConverter();

        await context.converter.convertLinksInFile({
          file: createFile('note.md'),
          shouldResolveUnresolvedLinks: true
        });

        expect(vi.mocked(resolveUnresolvedLinksInFile)).not.toHaveBeenCalled();
      });

      it('should resolve unresolved links before updating them when the alias setting is enabled', async () => {
        const context = createConverter({ shouldResolveLinksViaAliases: true });
        const file = createFile('note.md');

        await context.converter.convertLinksInFile({
          file,
          shouldResolveUnresolvedLinks: true
        });

        expect(vi.mocked(resolveUnresolvedLinksInFile)).toHaveBeenCalledExactlyOnceWith({
          abortSignal: context.abortSignal,
          app: context.app,
          file,
          pluginNoticeComponent: context.pluginNoticeComponent,
          resourceLockComponent: context.resourceLockComponent,
          shouldCreateMissingNotes: false,
          shouldResolveLinksViaAliases: true,
          shouldSkipReference: null
        });
        expect(vi.mocked(resolveUnresolvedLinksInFile).mock.invocationCallOrder[0])
          .toBeLessThan(vi.mocked(updateReferencesInFile).mock.invocationCallOrder[0] ?? 0);
      });

      it('should resolve unresolved links when only the create setting is enabled', async () => {
        const context = createConverter({ shouldCreateMissingNotes: true });

        await context.converter.convertLinksInFile({
          file: createFile('note.md'),
          shouldResolveUnresolvedLinks: true
        });

        expect(vi.mocked(resolveUnresolvedLinksInFile).mock.calls[0]?.[0]).toMatchObject({
          shouldCreateMissingNotes: true,
          shouldResolveLinksViaAliases: false
        });
      });

      it('should propagate the flag from the folder conversion to each file', async () => {
        const context = createConverter({ shouldResolveLinksViaAliases: true });
        const folder = strictProxy<TFolder>({ path: 'sub' });
        const file = createFile('sub/note.md');
        vi.mocked(loop).mockImplementation(async (params) => {
          await params.processItem(file);
        });

        await context.converter.convertLinksInFolder({
          folder,
          shouldResolveUnresolvedLinks: true
        });

        expect(vi.mocked(resolveUnresolvedLinksInFile)).toHaveBeenCalledOnce();
      });

      it('should not resolve unresolved links on a folder conversion that does not ask for it', async () => {
        const context = createConverter({ shouldResolveLinksViaAliases: true });
        const folder = strictProxy<TFolder>({ path: 'sub' });
        const file = createFile('sub/note.md');
        vi.mocked(loop).mockImplementation(async (params) => {
          await params.processItem(file);
        });

        await context.converter.convertLinksInFolder({ folder });

        expect(vi.mocked(resolveUnresolvedLinksInFile)).not.toHaveBeenCalled();
      });
    });

    describe('GitHub heading anchors', () => {
      it('should not run the anchor pass while the setting is off', async () => {
        const context = createConverter();

        await context.converter.convertLinksInFile({ file: createFile('note.md') });

        expect(vi.mocked(editReferences)).not.toHaveBeenCalled();
      });

      it('should rewrite heading subpaths as anchors after the style pass, skipping links in headings', async () => {
        const context = createConverter({ shouldUseGitHubHeadingAnchors: true });
        const file = createFile('note.md');
        const targetFile = createFile('target.md');
        vi.mocked(extractReferenceFile).mockReturnValue(targetFile);
        vi.mocked(toGitHubHeadingAnchorLink).mockImplementation(({ linkText }) => linkText === '[x](<target.md#My Heading>)' ? '[x](<target.md#my-heading>)' : linkText);

        await context.converter.convertLinksInFile({ file });

        const params = vi.mocked(editReferences).mock.calls[0]?.[0];
        expect(params).toMatchObject({
          app: context.app,
          pathOrFile: file,
          shouldSkipReference: null,
          shouldSkipReferencesInHeadings: true
        });
        expect(vi.mocked(updateReferencesInFile).mock.invocationCallOrder[0])
          .toBeLessThan(vi.mocked(editReferences).mock.invocationCallOrder[0] ?? 0);

        const changedReference = strictProxy<Reference>({ link: 'target.md#My Heading', original: '[x](<target.md#My Heading>)' });
        const unchangedReference = strictProxy<Reference>({ link: 'target.md', original: '[x](target.md)' });
        expect(params?.referenceConverter(changedReference)).toBe('[x](<target.md#my-heading>)');
        expect(params?.referenceConverter(unchangedReference)).toBeNull();
        expect(vi.mocked(toGitHubHeadingAnchorLink)).toHaveBeenCalledWith({
          app: context.app,
          linkText: '[x](<target.md#My Heading>)',
          targetFile
        });
        expect(vi.mocked(extractReferenceFile)).toHaveBeenCalledWith({
          app: context.app,
          reference: changedReference,
          sourcePathOrFile: file
        });
      });
    });
  });

  describe('convertLinksInFolder', () => {
    it('should loop over markdown files with the entire-vault progress title for the root folder', async () => {
      const context = createConverter();
      const folder = strictProxy<TFolder>({ path: '/' });
      const file = createFile('note.md');
      vi.mocked(getMarkdownFiles).mockReturnValue([file]);

      await context.converter.convertLinksInFolder({ folder });

      const loopParams = vi.mocked(loop).mock.calls[0]?.[0];
      expect(loopParams?.progressBarTitle).toBe('Converting links in entire vault...');
      expect(vi.mocked(getMarkdownFiles)).toHaveBeenCalledWith({
        app: context.app,
        isRecursive: true,
        pathOrFolder: folder
      });
    });

    it('should use the folder-specific progress title for a non-root folder', async () => {
      const context = createConverter();
      const folder = strictProxy<TFolder>({ path: 'sub/folder' });

      await context.converter.convertLinksInFolder({ folder });

      const loopParams = vi.mocked(loop).mock.calls[0]?.[0];
      expect(loopParams?.progressBarTitle).toBe('Converting links in folder "sub/folder" ...');
    });

    it('should say what it is doing and force the style on every file when converting to Markdown', async () => {
      const context = createConverter();
      const folder = strictProxy<TFolder>({ path: '/' });
      const file = createFile('note.md');
      vi.mocked(loop).mockImplementation(async (params) => {
        params.buildNoticeMessage({ item: file, iterationString: '1/1' });
        await params.processItem(file);
      });

      await context.converter.convertLinksInFolder({
        folder,
        shouldForceMarkdownLinkStyle: true
      });

      const loopParams = vi.mocked(loop).mock.calls[0]?.[0];
      expect(loopParams?.progressBarTitle).toBe('Converting links to Markdown in entire vault...');
      expect(loopParams?.buildNoticeMessage({ item: file, iterationString: '1/1' }))
        .toBe('Converting links to Markdown in note 1/1 - note.md');
      expect(vi.mocked(updateReferencesInFile).mock.calls[0]?.[0].linkStyle).toBe('Markdown');
    });

    it('should say what it is doing and force the path style on every file when converting to relative', async () => {
      const context = createConverter();
      const folder = strictProxy<TFolder>({ path: '/' });
      const file = createFile('note.md');
      vi.mocked(loop).mockImplementation(async (params) => {
        params.buildNoticeMessage({ item: file, iterationString: '1/1' });
        await params.processItem(file);
      });

      await context.converter.convertLinksInFolder({
        folder,
        shouldForceRelativeLinkPathStyle: true
      });

      const loopParams = vi.mocked(loop).mock.calls[0]?.[0];
      expect(loopParams?.progressBarTitle).toBe('Converting link paths to relative in entire vault...');
      expect(loopParams?.buildNoticeMessage({ item: file, iterationString: '1/1' }))
        .toBe('Converting link paths to relative in note 1/1 - note.md');
      expect(vi.mocked(updateReferencesInFile).mock.calls[0]?.[0].linkPathStyle).toBe('RelativePathToTheSource');
    });

    it('should build a notice message and convert each looped file', async () => {
      const context = createConverter();
      const folder = strictProxy<TFolder>({ path: 'sub' });
      const file = createFile('sub/note.md');
      vi.mocked(loop).mockImplementation(async (params) => {
        params.buildNoticeMessage({ item: file, iterationString: '1/1' });
        await params.processItem(file);
      });

      await context.converter.convertLinksInFolder({ folder });

      expect(vi.mocked(updateReferencesInFile)).toHaveBeenCalledOnce();
      expect(vi.mocked(updateReferencesInFile).mock.calls[0]?.[0].newSourcePathOrFile).toBe(file);
    });
    it('should convert only the notes a preview narrowed the run to', async () => {
      const context = createConverter();
      const folder = strictProxy<TFolder>({ path: 'sub' });
      const file = createFile('sub/planned.md');

      await context.converter.convertLinksInFolder({ folder, notes: [file] });

      expect(vi.mocked(loop).mock.calls[0]?.[0].items).toEqual([file]);
      expect(vi.mocked(getMarkdownFiles)).not.toHaveBeenCalled();
    });
  });

  describe('convertLinksInContent', () => {
    beforeEach(() => {
      vi.mocked(resolveUnresolvedLinksInContent).mockImplementation(({ content }) => Promise.resolve(`${content}|resolved`));
      vi.mocked(updateReferencesInContent).mockImplementation(({ content }) => Promise.resolve(`${content}|styled`));
      vi.mocked(editReferencesInContent).mockImplementation(({ content }) => Promise.resolve(`${content}|anchored`));
      vi.mocked(updateFileUrlLinksInContent).mockImplementation(({ content }) => Promise.resolve(`${content}|file-urls`));
    });

    it('should leave an excluded note unchanged, as the folder run skips it', async () => {
      const context = createConverter();
      context.isPathIgnored.mockReturnValue(true);

      const content = await context.converter.convertLinksInContent({
        content: 'body',
        file: createFile('excluded.md'),
        plannedNotePaths: new Map()
      });

      expect(content).toBe('body');
      expect(vi.mocked(updateReferencesInContent)).not.toHaveBeenCalled();
    });

    it('should run every pass of the real run, in its order, over the previous pass\'s output', async () => {
      const context = createConverter({ shouldCreateMissingNotes: true, shouldUseGitHubHeadingAnchors: true });
      const file = createFile('note.md');
      const plannedNotePaths = new Map<string, string>();

      const content = await context.converter.convertLinksInContent({
        content: 'body',
        file,
        plannedNotePaths,
        shouldResolveUnresolvedLinks: true
      });

      expect(content).toBe('body|resolved|styled|anchored|file-urls');
      expect(vi.mocked(resolveUnresolvedLinksInContent)).toHaveBeenCalledWith(expect.objectContaining({
        content: 'body',
        file,
        plannedNotePaths,
        shouldCreateMissingNotes: true,
        shouldResolveLinksViaAliases: false
      }));
      expect(vi.mocked(updateReferencesInContent)).toHaveBeenCalledWith(expect.objectContaining({
        content: 'body|resolved',
        linkPathStyle: LINK_PATH_STYLE,
        linkStyle: LINK_STYLE,
        newSourcePathOrFile: file,
        shouldSkipReferencesInHeadings: true
      }));
      expect(vi.mocked(editReferencesInContent)).toHaveBeenCalledWith(expect.objectContaining({ content: 'body|resolved|styled' }));
      expect(vi.mocked(updateFileUrlLinksInContent)).toHaveBeenCalledWith(expect.objectContaining({
        content: 'body|resolved|styled|anchored',
        shouldUseAngleBrackets: true
      }));
    });

    it('should skip the passes the settings and the command switch off', async () => {
      const context = createConverter({ shouldCreateMissingNotes: true, shouldNormalizeFileLinks: false });

      const content = await context.converter.convertLinksInContent({
        content: 'body',
        file: createFile('note.md'),
        plannedNotePaths: new Map()
      });

      expect(content).toBe('body|styled');
      expect(vi.mocked(resolveUnresolvedLinksInContent)).not.toHaveBeenCalled();
      expect(vi.mocked(editReferencesInContent)).not.toHaveBeenCalled();
      expect(vi.mocked(updateFileUrlLinksInContent)).not.toHaveBeenCalled();
    });

    it('should write a link to a planned note in the run\'s final style', async () => {
      const context = createConverter({ shouldCreateMissingNotes: true });
      const file = createFile('note.md');
      const link = strictProxy<Reference>({ displayText: 'Missing', original: '[[Missing]]' });
      vi.mocked(generateMarkdownLink).mockReturnValue('[Missing](<Missing.md>)');
      vi.mocked(getLinkStyleForReference).mockReturnValueOnce(castTo<LinkStyle>('Markdown')).mockReturnValueOnce(null);

      await context.converter.convertLinksInContent({
        content: 'body',
        file,
        plannedNotePaths: new Map(),
        shouldForceMarkdownLinkStyle: true,
        shouldResolveUnresolvedLinks: true
      });

      const generatePlannedNoteLink = vi.mocked(resolveUnresolvedLinksInContent).mock.calls[0]?.[0].generatePlannedNoteLink;
      expect(generatePlannedNoteLink?.({ link, notePath: 'Missing.md' })).toBe('[Missing](<Missing.md>)');
      expect(vi.mocked(generateMarkdownLink)).toHaveBeenLastCalledWith({
        alias: 'Missing',
        app: context.app,
        isNonExistingFileAllowed: true,
        linkPathStyle: LINK_PATH_STYLE,
        linkStyle: 'Markdown',
        originalLink: '[[Missing]]',
        sourcePathOrFile: file,
        targetPathOrFile: 'Missing.md'
      });

      const linkWithoutDisplayText = castTo<Reference>({ displayText: undefined, original: '[[Missing]]' });
      generatePlannedNoteLink?.({ link: linkWithoutDisplayText, notePath: 'Missing.md' });
      expect(vi.mocked(generateMarkdownLink).mock.lastCall?.[0].linkStyle).toBeUndefined();
      expect(vi.mocked(generateMarkdownLink).mock.lastCall?.[0].alias).toBe('');
    });
  });

  describe('previewConversionInFolder', () => {
    it('should preview the run with the command\'s flags, through the dry run', async () => {
      const context = createConverter({ shouldCommitBulkOperations: true, shouldNormalizeFileLinks: false, shouldPreviewBulkConversions: false });
      const folder = strictProxy<TFolder>({ path: 'sub' });
      const file = createFile('sub/note.md');
      const notes = [file];
      vi.mocked(previewBulkRun).mockResolvedValue(notes);
      vi.mocked(updateReferencesInContent).mockResolvedValue('converted');

      const result = await context.converter.previewConversionInFolder({
        commandName: 'Convert links to Markdown',
        folder,
        shouldForceMarkdownLinkStyle: true
      });

      expect(result).toBe(notes);
      const params = vi.mocked(previewBulkRun).mock.calls[0]?.[0];
      expect(params).toMatchObject({
        app: context.app,
        commandName: 'Convert links to Markdown',
        folder,
        isCommitted: Platform.isDesktop,
        isPreviewEnabled: false,
        pluginNoticeComponent: context.pluginNoticeComponent
      });
      expect(await params?.transform({ content: 'body', file })).toBe('converted');
      expect(vi.mocked(updateReferencesInContent)).toHaveBeenCalledWith(expect.objectContaining({ content: 'body', linkStyle: 'Markdown' }));
    });

    it('should not call the run committed when commits are off', async () => {
      const context = createConverter();
      vi.mocked(previewBulkRun).mockResolvedValue(null);

      expect(await context.converter.previewConversionInFolder({ commandName: 'Convert links', folder: strictProxy<TFolder>({ path: 'sub' }) })).toBeNull();
      expect(vi.mocked(previewBulkRun).mock.calls[0]?.[0].isCommitted).toBe(false);
    });
  });
});
