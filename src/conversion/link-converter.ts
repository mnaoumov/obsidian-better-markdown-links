import type { AbortSignalComponent } from '@mnaoumov/obsidian-lib/components/abort-signal-component';
import type { PluginNoticeComponent } from '@mnaoumov/obsidian-lib/components/plugin-notice-component';
import type {
  EditReferencesParams,
  GenerateMarkdownLinkParams,
  UpdateFileUrlLinksInFileParams,
  UpdateReferencesInFileParams
} from '@mnaoumov/obsidian-lib/link';
import type { OffsetRange } from '@mnaoumov/obsidian-lib/reference';
import type { ResourceLockComponent } from '@mnaoumov/obsidian-lib/resource-lock';
import type {
  App,
  Reference,
  TFile,
  TFolder
} from 'obsidian';

import { getMarkdownFiles } from '@mnaoumov/obsidian-lib/file-system';
import {
  editReferences,
  editReferencesInContent,
  extractReferenceFile,
  generateMarkdownLink,
  LinkPathStyle,
  LinkStyle,
  updateFileUrlLinksInContent,
  updateFileUrlLinksInFile,
  updateReferencesInContent,
  updateReferencesInFile
} from '@mnaoumov/obsidian-lib/link';
import { loop } from '@mnaoumov/obsidian-lib/loop';
import { confirm } from '@mnaoumov/obsidian-lib/modals/confirm';
import { readSafe } from '@mnaoumov/obsidian-lib/vault';
import { abortSignalAny } from '@mnaoumov/typescript-lib/abort-controller';
import { normalizeOptionalProperties } from '@mnaoumov/typescript-lib/object-utils';
import { Platform } from 'obsidian';

import type { PluginSettingsComponent } from '../settings/plugin-settings-component.ts';
import type { LinkPathStyleParams } from '../settings/plugin-settings.ts';
import type { ResolveUnresolvedLinksInFileParams } from './unresolved-link-resolver.ts';

import { toGitHubHeadingAnchorLink } from '../github-heading-anchors/github-heading-anchor-link.ts';
import { previewBulkRun } from '../preview/bulk-run-preview.ts';
import { getLinkStyleForReference } from './frontmatter-wikilink-style.ts';
import { getLinkTargetExclusionPredicate } from './link-target-exclusion.ts';
import {
  resolveUnresolvedLinksInContent,
  resolveUnresolvedLinksInFile
} from './unresolved-link-resolver.ts';

interface FileUrlLinksPassOptions {
  readonly app: App;
  readonly shouldSkipReference: ReferencePredicate;
  readonly shouldSkipReferencesInHeadings: true;
  readonly shouldUseAngleBrackets: boolean;
}

interface GetConversionSubjectParams {
  readonly shouldForceMarkdownLinkStyle: boolean;
  readonly shouldForceRelativeLinkPathStyle: boolean;
}

interface GitHubHeadingAnchorsPassOptions {
  readonly app: App;
  readonly referenceConverter: (reference: Reference) => null | string;
  readonly shouldSkipReference: ReferencePredicate;
  readonly shouldSkipReferencesInHeadings: true;
}

interface LinkConversionPasses {
  readonly fileUrlLinks: FileUrlLinksPassOptions | null;
  readonly gitHubHeadingAnchors: GitHubHeadingAnchorsPassOptions | null;
  readonly linkPathStyleParams: LinkPathStyleParams;
  readonly linkStyle: LinkStylePassOptions;
}

interface LinkConverterBuildPassesParams {
  readonly file: TFile;
  readonly shouldForceMarkdownLinkStyle?: boolean;
  readonly shouldForceRelativeLinkPathStyle?: boolean;
  readonly shouldSkipReference: ReferencePredicate;
}

interface LinkConverterConstructorParams {
  readonly abortSignalComponent: AbortSignalComponent;
  readonly app: App;
  readonly pluginNoticeComponent: PluginNoticeComponent;
  readonly pluginSettingsComponent: PluginSettingsComponent;
  readonly resourceLockComponent: ResourceLockComponent;
}

interface LinkConverterConvertLinksInContentParams {
  readonly abortSignal?: AbortSignal;

  /**
   * The note's content, as the real run would read it.
   */
  readonly content: string;

  readonly file: TFile;

  /**
   * The notes the run would create, shared across every note of one preview. See
   * `ResolveUnresolvedLinksInContentParams.plannedNotePaths`.
   */
  readonly plannedNotePaths: Map<string, string>;

  /**
   * See {@link LinkConverterConvertLinksInFileParams.shouldForceMarkdownLinkStyle}.
   *
   * @default `false`
   */
  readonly shouldForceMarkdownLinkStyle?: boolean;

  /**
   * See {@link LinkConverterConvertLinksInFileParams.shouldForceRelativeLinkPathStyle}.
   *
   * @default `false`
   */
  readonly shouldForceRelativeLinkPathStyle?: boolean;

  /**
   * See {@link LinkConverterConvertLinksInFileParams.shouldResolveUnresolvedLinks}.
   *
   * @default `false`
   */
  readonly shouldResolveUnresolvedLinks?: boolean;
}

interface LinkConverterConvertLinksInFileParams {
  readonly abortSignal?: AbortSignal;
  readonly file: TFile;

  /**
   * A character range within the file's content to confine the conversion to.
   *
   * Set by the `in selection` commands, which pass the editor selection. Containment is total: a link only
   * partly covered by the range is left alone, because rewriting part of a link corrupts it. A range also
   * excludes every reference with no position in the file's content — frontmatter links and every canvas
   * reference — so it is only ever meaningful for the body of a note.
   *
   * The range describes the content as it is BEFORE the conversion. The conversion runs up to three passes
   * over the file and each can change the length of the links it rewrites, so the range is carried from one
   * pass to the next by {@link shiftOffsetRangeEnd} rather than reused verbatim.
   *
   * @default `undefined`, meaning the whole file.
   */
  readonly offsetRange?: OffsetRange;

  /**
   * Whether to write markdown links regardless of the `Link style` setting.
   *
   * Set by the `Convert links to Markdown` commands, which exist so a vault that normally preserves its
   * existing style can still force markdown for one run.
   *
   * @default `false`
   */
  readonly shouldForceMarkdownLinkStyle?: boolean;

  /**
   * Whether to write paths relative to the note regardless of the `Link path style` setting.
   *
   * Set by the `Convert link paths to relative` commands, which exist so a vault that normally follows
   * Obsidian's own `New link format` setting can still force relative paths for one run.
   *
   * @default `false`
   */
  readonly shouldForceRelativeLinkPathStyle?: boolean;

  readonly shouldPromptForExcludedFile?: boolean;

  /**
   * Whether to first repoint wikilinks that Obsidian cannot resolve, per the
   * `Should resolve links via aliases` / `Should create missing notes` settings.
   *
   * Set by the explicit convert commands only. The automatic conversion paths must never enable it:
   * creating notes on every auto-save or every file modification would litter the vault.
   *
   * @default `false`
   */
  readonly shouldResolveUnresolvedLinks?: boolean;
}

interface LinkConverterConvertLinksInFolderParams {
  readonly abortSignal?: AbortSignal;
  readonly folder: TFolder;

  /**
   * The notes to convert, when a preview has already narrowed the run to the notes it changes.
   *
   * @default every note in {@link LinkConverterConvertLinksInFolderParams.folder}, recursively
   */
  readonly notes?: readonly TFile[];

  /**
   * See {@link LinkConverterConvertLinksInFileParams.shouldForceMarkdownLinkStyle}.
   *
   * @default `false`
   */
  readonly shouldForceMarkdownLinkStyle?: boolean;

  /**
   * See {@link LinkConverterConvertLinksInFileParams.shouldForceRelativeLinkPathStyle}.
   *
   * @default `false`
   */
  readonly shouldForceRelativeLinkPathStyle?: boolean;

  /**
   * See {@link LinkConverterConvertLinksInFileParams.shouldResolveUnresolvedLinks}.
   *
   * @default `false`
   */
  readonly shouldResolveUnresolvedLinks?: boolean;
}

interface LinkConverterPreviewConversionInFolderParams extends LinkConverterConvertLinksInFolderParams {
  /**
   * The command's name, for example `Convert links`, which the preview's title and button carry.
   */
  readonly commandName: string;
}

interface LinkStylePassOptions extends LinkPathStyleParams {
  readonly app: App;
  readonly linkStyle: LinkStyle;
  readonly linkStyleProvider: (reference: Reference) => LinkStyle | null;
  readonly newSourcePathOrFile: TFile;
  readonly shouldSkipReference: ReferencePredicate;
  readonly shouldSkipReferencesInHeadings: true;
  readonly titleProperty: '';
}

type ReferencePredicate = ((reference: Reference) => boolean) | null;

export class LinkConverter {
  private readonly abortSignalComponent: AbortSignalComponent;
  private readonly app: App;
  private readonly pluginNoticeComponent: PluginNoticeComponent;
  private readonly pluginSettingsComponent: PluginSettingsComponent;
  private readonly resourceLockComponent: ResourceLockComponent;

  public constructor(params: LinkConverterConstructorParams) {
    this.abortSignalComponent = params.abortSignalComponent;
    this.app = params.app;
    this.pluginNoticeComponent = params.pluginNoticeComponent;
    this.pluginSettingsComponent = params.pluginSettingsComponent;
    this.resourceLockComponent = params.resourceLockComponent;
  }

  /**
   * The dry run of {@link convertLinksInFile} for the bulk-run preview: the same passes, with the same options,
   * through `obsidian-lib`'s in-content twins, so nothing is written and no note is created.
   *
   * A note excluded by the include/exclude paths comes back unchanged, as the folder run skips it.
   *
   * @param params - See {@link LinkConverterConvertLinksInContentParams}.
   * @returns The note's content as the real run would leave it.
   */
  public async convertLinksInContent(params: LinkConverterConvertLinksInContentParams): Promise<string> {
    const abortSignal = abortSignalAny(this.abortSignalComponent.abortSignal, params.abortSignal);
    abortSignal.throwIfAborted();
    const settings = this.pluginSettingsComponent.settings;
    const { file } = params;

    if (settings.isPathIgnored(file.path)) {
      return params.content;
    }

    const shouldSkipReference = getLinkTargetExclusionPredicate({ app: this.app, settings, sourceFile: file });
    const passes = this.buildPasses({ ...params, shouldSkipReference });
    let content = params.content;

    if (params.shouldResolveUnresolvedLinks && (settings.shouldResolveLinksViaAliases || settings.shouldCreateMissingNotes)) {
      content = await resolveUnresolvedLinksInContent({
        abortSignal,
        app: this.app,
        content,
        file,
        generatePlannedNoteLink: ({ link, notePath }) =>
          generateMarkdownLink(normalizeOptionalProperties<GenerateMarkdownLinkParams>({
            alias: link.displayText ?? '',
            app: this.app,
            isNonExistingFileAllowed: true,
            linkStyle: passes.linkStyle.linkStyleProvider(link) ?? undefined,
            originalLink: link.original,
            sourcePathOrFile: file,
            targetPathOrFile: notePath,
            ...passes.linkPathStyleParams
          })),
        plannedNotePaths: params.plannedNotePaths,
        shouldCreateMissingNotes: settings.shouldCreateMissingNotes,
        shouldResolveLinksViaAliases: settings.shouldResolveLinksViaAliases,
        shouldSkipReference
      });
    }

    content = await updateReferencesInContent({
      abortSignal,
      ...passes.linkStyle,
      content
    });

    if (passes.gitHubHeadingAnchors) {
      content = await editReferencesInContent({
        abortSignal,
        ...passes.gitHubHeadingAnchors,
        content
      });
    }

    if (passes.fileUrlLinks) {
      content = await updateFileUrlLinksInContent({
        abortSignal,
        ...passes.fileUrlLinks,
        content
      });
    }

    return content;
  }

  public async convertLinksInFile(params: LinkConverterConvertLinksInFileParams): Promise<void> {
    const abortSignal = abortSignalAny(this.abortSignalComponent.abortSignal, params.abortSignal);
    abortSignal.throwIfAborted();
    const settings = this.pluginSettingsComponent.settings;

    if (settings.isPathIgnored(params.file.path)) {
      if (!params.shouldPromptForExcludedFile) {
        return;
      }

      const shouldConvert = await confirm({
        app: this.app,
        message: `Note '${params.file.path}' is excluded from the conversion in plugin settings. Do you want to convert it anyway?`
      });
      if (!shouldConvert) {
        return;
      }
    }

    const shouldSkipReference = getLinkTargetExclusionPredicate({ app: this.app, settings, sourceFile: params.file });
    let offsetRange = params.offsetRange;
    // `readSafe` saves a dirty editor before reading, so this is the length of the content the first pass
    // is about to read — the same content the editor selection was measured against.
    let contentLength = offsetRange ? await this.getContentLength(params.file) : 0;

    const carryOffsetRange = async (): Promise<void> => {
      if (!offsetRange) {
        return;
      }

      const newContentLength = await this.getContentLength(params.file);
      offsetRange = shiftOffsetRangeEnd(offsetRange, newContentLength - contentLength);
      contentLength = newContentLength;
    };

    if (params.shouldResolveUnresolvedLinks && (settings.shouldResolveLinksViaAliases || settings.shouldCreateMissingNotes)) {
      await resolveUnresolvedLinksInFile(normalizeOptionalProperties<ResolveUnresolvedLinksInFileParams>({
        abortSignal,
        app: this.app,
        file: params.file,
        offsetRange,
        pluginNoticeComponent: this.pluginNoticeComponent,
        resourceLockComponent: this.resourceLockComponent,
        shouldCreateMissingNotes: settings.shouldCreateMissingNotes,
        shouldResolveLinksViaAliases: settings.shouldResolveLinksViaAliases,
        shouldSkipReference
      }));
      await carryOffsetRange();
    }

    const passes = this.buildPasses({ ...params, shouldSkipReference });
    const fileOptions = {
      pluginNoticeComponent: this.pluginNoticeComponent,
      resourceLockComponent: this.resourceLockComponent
    };

    await updateReferencesInFile(normalizeOptionalProperties<UpdateReferencesInFileParams>({
      abortSignal,
      ...passes.linkStyle,
      ...fileOptions,
      offsetRange
    }));

    if (passes.gitHubHeadingAnchors) {
      await carryOffsetRange();
      await editReferences(normalizeOptionalProperties<EditReferencesParams>({
        abortSignal,
        ...passes.gitHubHeadingAnchors,
        ...fileOptions,
        offsetRange,
        pathOrFile: params.file
      }));
    }

    if (!passes.fileUrlLinks) {
      return;
    }

    await carryOffsetRange();
    await updateFileUrlLinksInFile(normalizeOptionalProperties<UpdateFileUrlLinksInFileParams>({
      abortSignal,
      ...passes.fileUrlLinks,
      ...fileOptions,
      offsetRange,
      pathOrFile: params.file
    }));
  }

  public async convertLinksInFolder(params: LinkConverterConvertLinksInFolderParams): Promise<void> {
    const abortSignal = abortSignalAny(this.abortSignalComponent.abortSignal, params.abortSignal);
    const shouldForceMarkdownLinkStyle = params.shouldForceMarkdownLinkStyle ?? false;
    const shouldForceRelativeLinkPathStyle = params.shouldForceRelativeLinkPathStyle ?? false;
    const what = getConversionSubject({
      shouldForceMarkdownLinkStyle,
      shouldForceRelativeLinkPathStyle
    });
    await loop({
      abortSignal,
      buildNoticeMessage: ({ item, iterationString }) => `Converting ${what} in note ${iterationString} - ${item.path}`,
      items: params.notes ? [...params.notes] : getMarkdownFiles({
        app: this.app,
        isRecursive: true,
        pathOrFolder: params.folder
      }),
      pluginNoticeComponent: this.pluginNoticeComponent,
      processItem: async (file) => {
        await this.convertLinksInFile({
          abortSignal,
          file,
          shouldForceMarkdownLinkStyle,
          shouldForceRelativeLinkPathStyle,
          shouldResolveUnresolvedLinks: params.shouldResolveUnresolvedLinks ?? false
        });
      },
      progressBarTitle: params.folder.path === '/'
        ? `Converting ${what} in entire vault...`
        : `Converting ${what} in folder "${params.folder.path}" ...`,
      shouldContinueOnError: true,
      shouldShowProgressBar: true
    });
  }

  /**
   * Previews a folder or entire-vault run and asks whether to go on, per the `Should preview bulk conversions`
   * setting. See `previewBulkRun`.
   *
   * @param params - See {@link LinkConverterPreviewConversionInFolderParams}.
   * @returns The notes to hand {@link convertLinksInFolder}, or `null` when the run is not to go ahead.
   */
  public async previewConversionInFolder(params: LinkConverterPreviewConversionInFolderParams): Promise<null | readonly TFile[]> {
    const settings = this.pluginSettingsComponent.settings;
    const plannedNotePaths = new Map<string, string>();
    return await previewBulkRun({
      abortSignal: abortSignalAny(this.abortSignalComponent.abortSignal, params.abortSignal),
      app: this.app,
      commandName: params.commandName,
      folder: params.folder,
      isCommitted: settings.shouldCommitBulkOperations && Platform.isDesktop,
      isPreviewEnabled: settings.shouldPreviewBulkConversions,
      plannedNotePaths,
      pluginNoticeComponent: this.pluginNoticeComponent,
      transform: async ({ content, file }): Promise<string> =>
        await this.convertLinksInContent(normalizeOptionalProperties<LinkConverterConvertLinksInContentParams>({
          abortSignal: params.abortSignal,
          content,
          file,
          plannedNotePaths,
          shouldForceMarkdownLinkStyle: params.shouldForceMarkdownLinkStyle,
          shouldForceRelativeLinkPathStyle: params.shouldForceRelativeLinkPathStyle,
          shouldResolveUnresolvedLinks: params.shouldResolveUnresolvedLinks
        }))
    });
  }

  /**
   * The options of each pass of one note's conversion, shared by the real run and its dry run so the preview
   * cannot disagree with what the run writes.
   *
   * @param params - See {@link LinkConverterBuildPassesParams}.
   * @returns The options, with `null` for a pass the settings switch off.
   */
  private buildPasses(params: LinkConverterBuildPassesParams): LinkConversionPasses {
    const settings = this.pluginSettingsComponent.settings;
    const { file, shouldSkipReference } = params;
    const linkStyle = params.shouldForceMarkdownLinkStyle ? LinkStyle.Markdown : settings.getLinkStyle();
    const linkPathStyleParams = settings.buildLinkPathStyleParams(
      params.shouldForceRelativeLinkPathStyle ? LinkPathStyle.RelativePathToTheSource : settings.getLinkPathStyle()
    );

    return {
      fileUrlLinks: settings.shouldNormalizeFileLinks
        ? {
          app: this.app,
          shouldSkipReference,
          shouldSkipReferencesInHeadings: true,
          shouldUseAngleBrackets: settings.shouldUseAngleBrackets
        }
        : null,
      gitHubHeadingAnchors: settings.shouldUseGitHubHeadingAnchors
        ? {
          app: this.app,
          referenceConverter: (reference): null | string => {
            const anchorLink = toGitHubHeadingAnchorLink({
              app: this.app,
              linkText: reference.original,
              targetFile: extractReferenceFile({ app: this.app, reference, sourcePathOrFile: file })
            });
            return anchorLink === reference.original ? null : anchorLink;
          },
          shouldSkipReference,
          shouldSkipReferencesInHeadings: true
        }
        : null,
      linkPathStyleParams,
      linkStyle: {
        app: this.app,
        linkStyle,
        linkStyleProvider: (reference): LinkStyle | null =>
          getLinkStyleForReference({
            linkStyle,
            reference,
            shouldConvertFrontmatterWikilinksToMarkdown: settings.shouldConvertFrontmatterWikilinksToMarkdown
          }),
        newSourcePathOrFile: file,
        // A link whose target `excludeLinkTargetPaths` matches is left as written (issue #45).
        shouldSkipReference,
        // A link inside a heading is part of the heading's text, so converting it would change the heading and
        // break every `#heading` link to it (issue #44). The automatic-conversion probe skips the same links.
        shouldSkipReferencesInHeadings: true,
        // An existing link keeps its text. Without an explicit `''`, the `titleProperty` default this plugin registers
        // for GENERATED links would give every alias-less wikilink to a titled note a `|title` on conversion.
        titleProperty: '',
        ...linkPathStyleParams
      }
    };
  }

  private async getContentLength(file: TFile): Promise<number> {
    const content = await readSafe(this.app, file);
    return content?.length ?? 0;
  }
}

/**
 * The noun the progress bar and the per-note notice use for one folder run.
 *
 * No command sets both flags, so the order below only decides what an unreachable combination would say.
 *
 * @param params - See {@link GetConversionSubjectParams}.
 * @returns The noun, ready to be interpolated after `Converting `.
 */
function getConversionSubject(params: GetConversionSubjectParams): string {
  if (params.shouldForceMarkdownLinkStyle) {
    return 'links to Markdown';
  }

  return params.shouldForceRelativeLinkPathStyle ? 'link paths to relative' : 'links';
}

/**
 * Carries a range across one pass that rewrote only references inside it.
 *
 * A range pass never touches text outside the range — a reference is rewritten only when the range holds it
 * whole — so everything before the start and after the end is unchanged afterwards. The start stays put and
 * the end moves by exactly the change in the content's length. Reusing the original range instead would let
 * a lengthened link push the selection's last link out of it, and a shortened one pull the next, unselected,
 * link in.
 *
 * @param offsetRange - The range as it was before the pass.
 * @param lengthDelta - The content's length after the pass minus its length before.
 * @returns The same stretch of text, measured against the content after the pass.
 */
function shiftOffsetRangeEnd(offsetRange: OffsetRange, lengthDelta: number): OffsetRange {
  return {
    endOffset: offsetRange.endOffset + lengthDelta,
    startOffset: offsetRange.startOffset
  };
}
