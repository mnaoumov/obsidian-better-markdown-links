import type { PluginNoticeComponent } from '@mnaoumov/obsidian-lib/components/plugin-notice-component';
import type {
  EditReferencesInContentParams,
  EditReferencesParams
} from '@mnaoumov/obsidian-lib/link';
import type { OffsetRange } from '@mnaoumov/obsidian-lib/reference';
import type { ResourceLockComponent } from '@mnaoumov/obsidian-lib/resource-lock';
import type {
  App,
  Reference,
  TFile
} from 'obsidian';

import {
  getFileOrNull,
  isMarkdownFile
} from '@mnaoumov/obsidian-lib/file-system';
import {
  editReferences,
  editReferencesInContent,
  generateMarkdownLink,
  hasWikilinkSyntax
} from '@mnaoumov/obsidian-lib/link';
import { normalizeLinkName } from '@mnaoumov/obsidian-lib/link-name';
import {
  createFolderSafe,
  getAvailablePath
} from '@mnaoumov/obsidian-lib/vault';
import { normalizeOptionalProperties } from '@mnaoumov/typescript-lib/object-utils';
import {
  dirname,
  join
} from '@mnaoumov/typescript-lib/path';
import {
  getLinkpath,
  parseFrontMatterAliases,
  Platform
} from 'obsidian';

/**
 * Parameters for {@link ResolveUnresolvedLinksInContentParams.generatePlannedNoteLink}.
 */
export interface GeneratePlannedNoteLinkParams {
  /**
   * The unresolved wikilink being pointed at the planned note.
   */
  readonly link: Reference;

  /**
   * The path the real run would create the note at.
   */
  readonly notePath: string;
}

/**
 * Parameters for {@link resolveUnresolvedLinksInContent}.
 */
export interface ResolveUnresolvedLinksInContentParams {
  readonly abortSignal: AbortSignal;
  readonly app: App;

  /**
   * The note's content, as the real run would read it.
   */
  readonly content: string;

  /**
   * The note holding the links, which the links resolve against.
   */
  readonly file: TFile;

  /**
   * Generates the link to write for a note that is only planned. The caller writes it in the run's FINAL form,
   * because the later passes of a dry run cannot resolve a note that does not exist and so leave that link as
   * this pass wrote it, where the real run converts the link to the note it has just created.
   */
  readonly generatePlannedNoteLink: (params: GeneratePlannedNoteLinkParams) => string;

  /**
   * See {@link ResolveUnresolvedLinksInFileParams.offsetRange}.
   */
  readonly offsetRange?: OffsetRange;

  /**
   * The notes planned so far in this run, keyed by the normalized link name that planned them. Filled by this
   * function and shared by the caller across every note of the run.
   */
  readonly plannedNotePaths: Map<string, string>;

  /**
   * See {@link ResolveUnresolvedLinksInFileParams.shouldCreateMissingNotes}.
   */
  readonly shouldCreateMissingNotes: boolean;

  /**
   * See {@link ResolveUnresolvedLinksInFileParams.shouldResolveLinksViaAliases}.
   */
  readonly shouldResolveLinksViaAliases: boolean;

  /**
   * See {@link ResolveUnresolvedLinksInFileParams.shouldSkipReference}.
   */
  readonly shouldSkipReference?: ((reference: Reference) => boolean) | null;
}

/**
 * Parameters for {@link resolveUnresolvedLinksInFile}.
 */
export interface ResolveUnresolvedLinksInFileParams {
  readonly abortSignal: AbortSignal;
  readonly app: App;
  readonly file: TFile;

  /**
   * A character range within the file's content to confine the pass to — the editor selection, for the
   * `in selection` commands. A wikilink only partly inside it is left alone.
   *
   * @default `undefined`, meaning the whole file.
   */
  readonly offsetRange?: OffsetRange;

  readonly pluginNoticeComponent: null | PluginNoticeComponent;
  readonly resourceLockComponent: null | ResourceLockComponent;

  /**
   * Whether a wikilink that still does not resolve after the alias lookup should have its note created.
   *
   * Never reached by a link the lookup found AMBIGUOUS — see {@link findNotesByAlias}.
   */
  readonly shouldCreateMissingNotes: boolean;

  /**
   * Whether a wikilink that Obsidian cannot resolve should be looked up against every note's
   * `aliases` frontmatter and basename.
   *
   * Only an UNAMBIGUOUS answer is written: a name several notes carry leaves the link alone.
   */
  readonly shouldResolveLinksViaAliases: boolean;

  /**
   * Leaves a reference alone — neither resolved nor created — when it answers `true`. The
   * `excludeLinkTargetPaths` predicate, so an excluded `[[missing.base]]` never has a note created for it.
   *
   * @default `undefined`, meaning no reference is skipped; `null` means the same.
   */
  readonly shouldSkipReference?: ((reference: Reference) => boolean) | null;
}

interface GenerateLinkToNoteParams {
  readonly app: App;
  readonly file: TFile;
  readonly link: Reference;
  readonly target: TFile;
}

/**
 * The reverse name lookup the `Advanced Metadata Cache` plugin's `Names` module grafts onto
 * `app.metadataCache.getLinkSuggestions` while it is on.
 *
 * Read off the CORE method rather than asked of the plugin, and duck-typed rather than declared as a
 * dependency — exactly as `@mnaoumov/obsidian-lib` reads `.safe` off `getBacklinksForFile`
 * (`getBacklinksForFileSafe`). That buys three things a declared dependency would cost: this plugin
 * builds against `obsidian` alone, a user who has never heard of that plugin loses nothing, and the
 * fast path appears the moment one is installed with no release here.
 *
 * A function PROPERTY rather than a method, which is what the graft actually is: an arrow closure
 * assigned onto the patched function, so reading it off and calling it unbound is correct.
 */
interface GetPathsByNameWrapper {
  /**
   * Finds every note that answers to a name — its basename, or one of its `aliases` — from an index
   * rather than a vault walk, waiting for the index to be built first. Takes the name in any casing
   * and spacing, and answers with the vault-relative paths carrying it, unranked and complete.
   */
  readonly getPathsByNameSafe: (name: string) => Promise<string[]>;
}

interface PlannedNotePaths {
  readonly generateLink: (link: Reference, notePath: string) => string;
  readonly paths: ReadonlyMap<string, string>;
}

interface UnresolvedLinkConverterParams {
  readonly app: App;
  readonly file: TFile;

  /**
   * Creates, or plans, the note a still-unresolved link names, and answers the link to write for it, or `null`
   * to leave the link alone.
   */
  readonly linkToMissingNote: (link: Reference, linkPath: string) => Promise<null | string>;

  /**
   * The dry run's planned notes, or `null` in the real run, where a created note resolves by itself.
   */
  readonly plannedNotePaths: null | PlannedNotePaths;

  readonly shouldCreateMissingNotes: boolean;
  readonly shouldResolveLinksViaAliases: boolean;
}

/**
 * The dry-run twin of {@link resolveUnresolvedLinksInFile}, for the bulk-run preview: the same decisions over
 * `content`, with nothing written and no note created.
 *
 * A note the real run would create is only PLANNED: its path is computed exactly as the real run computes it
 * and recorded in {@link ResolveUnresolvedLinksInContentParams.plannedNotePaths}, which the caller shares across
 * every note of the run. A later link to the same name then resolves to that planned note, as it would to the
 * created one in the real run, and no second note is planned for it.
 *
 * @param params - See {@link ResolveUnresolvedLinksInContentParams}.
 * @returns The content with every resolvable wikilink pointed at its note.
 */
export async function resolveUnresolvedLinksInContent(params: ResolveUnresolvedLinksInContentParams): Promise<string> {
  const { app, file, plannedNotePaths } = params;

  return await editReferencesInContent(normalizeOptionalProperties<EditReferencesInContentParams>({
    abortSignal: params.abortSignal,
    app,
    content: params.content,
    offsetRange: params.offsetRange,
    referenceConverter: buildUnresolvedLinkConverter({
      app,
      file,
      linkToMissingNote: (link, linkPath) => {
        const notePath = getNewNotePath(app, file, linkPath);
        if (!notePath) {
          return Promise.resolve(null);
        }

        plannedNotePaths.set(normalizeLinkName(linkPath), notePath);
        return Promise.resolve(params.generatePlannedNoteLink({ link, notePath }));
      },
      plannedNotePaths: {
        generateLink: (link, notePath) => params.generatePlannedNoteLink({ link, notePath }),
        paths: plannedNotePaths
      },
      shouldCreateMissingNotes: params.shouldCreateMissingNotes,
      shouldResolveLinksViaAliases: params.shouldResolveLinksViaAliases
    }),
    shouldSkipReference: params.shouldSkipReference,
    shouldSkipReferencesInHeadings: true
  }));
}

/**
 * Points wikilinks that Obsidian cannot resolve at a real note, so that the conversion to markdown links
 * that follows has something to write. Two strategies, each opt-in and applied in order:
 *
 * 1. Look the link text up against every note's `aliases` frontmatter and its basename, and point the
 *    link at the note when EXACTLY ONE answers to it. A markdown link cannot carry an alias the way
 *    `[[Some Alias]]` does, so without this step an alias-only wikilink converts into a link pointing
 *    at a note that does not exist. Answered from the `Advanced Metadata Cache` plugin's name index
 *    when that plugin is installed, and by a vault walk when it is not — see {@link findNotesByAlias}.
 * 2. Create the missing note, in the folder Obsidian's own *Default location for new notes* setting names.
 *
 * Only wikilinks are considered: resolving by alias is a wikilink idiom, and a markdown link that does not
 * resolve is far more likely to be a deliberate external or not-yet-written reference.
 *
 * The caller is responsible for only invoking this on an explicit user command — see
 * {@link LinkConverter.convertLinksInFile}, which never enables it on the automatic conversion paths.
 */
export async function resolveUnresolvedLinksInFile(params: ResolveUnresolvedLinksInFileParams): Promise<void> {
  const {
    abortSignal,
    app,
    file,
    offsetRange,
    pluginNoticeComponent,
    resourceLockComponent,
    shouldSkipReference
  } = params;

  abortSignal.throwIfAborted();

  // A wikilink inside a heading is part of the heading's text, so resolving it would change the heading and
  // break every `#heading` link to it (issue #44). Skipping it here also keeps a note from being created for it.

  // A range is applied BEFORE `linkConverter` runs, so a wikilink outside the selection never has a note
  // created for it either: the selection bounds the side effect, not only the rewrite.
  await editReferences(normalizeOptionalProperties<EditReferencesParams>({
    abortSignal,
    app,
    offsetRange,
    pathOrFile: file,
    pluginNoticeComponent,
    referenceConverter: buildUnresolvedLinkConverter({
      app,
      file,
      linkToMissingNote: async (link, linkPath) => {
        const notePath = getNewNotePath(app, file, linkPath);
        if (!notePath) {
          return null;
        }

        await createFolderSafe(app, dirname(notePath));
        const createdNote = await app.vault.create(notePath, '');
        return generateLinkToNote({ app, file, link, target: createdNote });
      },
      plannedNotePaths: null,
      shouldCreateMissingNotes: params.shouldCreateMissingNotes,
      shouldResolveLinksViaAliases: params.shouldResolveLinksViaAliases
    }),
    resourceLockComponent,
    shouldSkipReference,
    shouldSkipReferencesInHeadings: true
  }));
}

/**
 * The one decision both {@link resolveUnresolvedLinksInFile} and {@link resolveUnresolvedLinksInContent} make per
 * reference, so the preview cannot disagree with the run about which link is resolved, left alone or created.
 *
 * @param params - See {@link UnresolvedLinkConverterParams}.
 * @returns The `referenceConverter` to hand `editReferences` or `editReferencesInContent`.
 */
function buildUnresolvedLinkConverter(params: UnresolvedLinkConverterParams): (link: Reference) => Promise<null | string> {
  const { app, file, linkToMissingNote, plannedNotePaths, shouldCreateMissingNotes, shouldResolveLinksViaAliases } = params;

  return async (link) => {
    if (!hasWikilinkSyntax(link.original)) {
      return null;
    }

    const linkPath = getLinkpath(link.link);
    if (!linkPath || app.metadataCache.getFirstLinkpathDest(linkPath, file.path)) {
      return null;
    }

    // In the real run a note created for an earlier link already resolves above, so the dry run looks its
    // planned notes up at the same point, before the alias lookup.
    const plannedNotePath = plannedNotePaths?.paths.get(normalizeLinkName(linkPath));
    if (plannedNotePaths && plannedNotePath !== undefined) {
      return plannedNotePaths.generateLink(link, plannedNotePath);
    }

    const candidateNotes = shouldResolveLinksViaAliases ? await findNotesByAlias(app, linkPath) : [];

    // Several notes answer to this name, so there is no right answer to write and the link is left
    // exactly as it is - which preserves the unresolved marker Obsidian is deliberately showing.
    // Returning HERE rather than falling through as a miss is the load-bearing half: an ambiguous
    // name is not a missing one, and creating a third note that answers to it would be strictly
    // worse than the arbitrary pick this replaced.
    if (candidateNotes.length > 1) {
      return null;
    }

    const linkedNote = candidateNotes[0];
    if (linkedNote) {
      return generateLinkToNote({ app, file, link, target: linkedNote });
    }

    if (!shouldCreateMissingNotes) {
      return null;
    }

    return await linkToMissingNote(link, linkPath);
  };
}

/**
 * Looks a wikilink's text up against every note's `aliases` frontmatter and basename, and answers with
 * EVERY note that carries it rather than with one of them.
 *
 * The complete list is the point. A name two notes answer to has no right answer, and the caller
 * declines to write one; a lookup that returned a single note could not tell that case apart from a
 * name that is unique, which is exactly the defect this shape removes.
 *
 * Two implementations of one question. The index answers it in a map lookup and is used whenever it is
 * there; without it the vault is walked, which is what this plugin has always done and is
 * `O(vault)` per link — so converting a whole vault is `O(links x vault)`. **The walk no longer stops
 * at its first hit**, because proving a name unambiguous means seeing the whole vault; that costs the
 * walk its early exit on a match, and is the price of the two implementations answering the same
 * question rather than two subtly different ones. Anyone who minds the cost installs the index.
 *
 * The index's answer is taken as final rather than as a first attempt: it knows every name in the
 * vault, so "nothing carries this name" is an answer, and falling back to the walk on a miss would pay
 * the full cost on exactly the links that create a note.
 */
async function findNotesByAlias(app: App, linkPath: string): Promise<readonly TFile[]> {
  // eslint-disable-next-line @typescript-eslint/unbound-method -- `getLinkSuggestions` is never called here and never separated from its object: it is read as the function OBJECT the graft hangs off, and what is taken off it is an arrow closure.
  const { getPathsByNameSafe } = app.metadataCache.getLinkSuggestions as Partial<GetPathsByNameWrapper>;
  return getPathsByNameSafe
    ? findNotesByAliasInIndex(app, await getPathsByNameSafe(linkPath))
    : findNotesByAliasInVault(app, linkPath);
}

/**
 * Turns the index's answer into the notes it names.
 *
 * **Markdown only**, because the index is wider than this lookup: it walks `vault.getFiles()` filtered
 * by `metadataCache.isSupportedFile`, so a canvas could answer to a name where
 * {@link findNotesByAliasInVault}'s `getMarkdownFiles()` never would. Narrowing it here keeps the two
 * implementations answering the same question — and it now decides AMBIGUITY as well as resolution, so
 * a name carried by one note and one canvas is one candidate rather than two.
 *
 * A path no file answers to is dropped for the same reason: the index can name a path the vault has
 * since lost, and counting it would make a unique name look contested.
 */
function findNotesByAliasInIndex(app: App, paths: readonly string[]): readonly TFile[] {
  const notes: TFile[] = [];

  for (const path of paths) {
    if (!isMarkdownFile(path)) {
      continue;
    }

    const file = getFileOrNull({ app, pathOrFile: path });
    if (file) {
      notes.push(file);
    }
  }

  return notes;
}

/**
 * Walks the vault for the notes whose basename or `aliases` carry the name.
 *
 * Obsidian treats `[[some  alias]]` and `[[Some Alias]]` as naming the same note, so both sides are
 * compared through `@mnaoumov/obsidian-lib`' `normalizeLinkName`. The index applies the same two rules to its
 * own keys, which is what keeps this walk and {@link findNotesByAliasInIndex} answering alike: a
 * disagreement would make the same link resolve differently depending on whether that plugin is
 * installed. The fast path therefore hands the index the raw link text.
 */
function findNotesByAliasInVault(app: App, linkPath: string): readonly TFile[] {
  const normalizedLinkPath = normalizeLinkName(linkPath);
  const notes: TFile[] = [];

  for (const markdownFile of app.vault.getMarkdownFiles()) {
    const aliases = parseFrontMatterAliases(app.metadataCache.getFileCache(markdownFile)?.frontmatter) ?? [];
    aliases.push(markdownFile.basename);
    if (aliases.some((alias) => normalizeLinkName(alias) === normalizedLinkPath)) {
      notes.push(markdownFile);
    }
  }

  return notes;
}

function generateLinkToNote(params: GenerateLinkToNoteParams): string {
  return generateMarkdownLink({
    alias: params.link.displayText ?? '',
    app: params.app,
    originalLink: params.link.original,
    sourcePathOrFile: params.file,
    targetPathOrFile: params.target
  });
}

/**
 * The path a missing note named by `linkPath` is created at: in the folder Obsidian's own *Default location
 * for new notes* setting names for `sourceFile`, under a name free in the vault.
 *
 * @param app - The Obsidian app.
 * @param sourceFile - The note holding the link.
 * @param linkPath - The link's path.
 * @returns The path, or `null` when nothing of the link path is a legal file name.
 */
function getNewNotePath(app: App, sourceFile: TFile, linkPath: string): null | string {
  const safeLinkPath = toSafeNotePath(linkPath);
  if (!safeLinkPath) {
    return null;
  }

  const parentFolder = app.fileManager.getNewFileParent(sourceFile.path);
  return getAvailablePath(app, join(parentFolder.path, `${safeLinkPath}.md`));
}

/**
 * A wikilink's target is not necessarily a legal file name. Obsidian's own forbidden characters cannot
 * reach here (they terminate the link when parsed), but the platform's can, so they are stripped rather
 * than allowed to fail the whole conversion. Folder separators are deliberately preserved: `[[a/b]]`
 * names a note in a subfolder, and the real run creates that folder.
 */
function toSafeNotePath(linkPath: string): string {
  const platformForbiddenCharactersRegExp = Platform.isWin ? /[*"\\<>:|?]/g : /\\/g;
  return linkPath
    .replaceAll(platformForbiddenCharactersRegExp, '')
    .split('/')
    .map((segment) => segment.trim())
    .filter((segment) => segment !== '')
    .join('/');
}
