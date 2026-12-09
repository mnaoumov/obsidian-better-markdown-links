import type { App } from 'obsidian';

import { configureCommunityPlugin } from '@mnaoumov/obsidian-lib/community-plugins';
import { Notice } from 'obsidian';

const PLUGIN_ID = 'better-markdown-links';
const MESSY_FOLDER_PATH = 'Materials/03 Convert links';
const MESSY_NOTE_PATH = `${MESSY_FOLDER_PATH}/Messy links.md`;
const EMBEDDED_FOLDER_PATH = 'Materials/04 Demote embeds';
const EMBEDDED_NOTE_PATH = `${EMBEDDED_FOLDER_PATH}/Embedded links.md`;
const UNRESOLVED_FOLDER_PATH = 'Materials/03 Convert links';
const UNRESOLVED_NOTE_PATH = `${UNRESOLVED_FOLDER_PATH}/Unresolved links.md`;
const ALIASED_NOTE_PATH = `${UNRESOLVED_FOLDER_PATH}/Aliased note.md`;
// Two notes answering to ONE alias, which is what makes `[[The Contested One]]` ambiguous.
const FIRST_CONTESTED_NOTE_PATH = `${UNRESOLVED_FOLDER_PATH}/First contested note.md`;
const SECOND_CONTESTED_NOTE_PATH = `${UNRESOLVED_FOLDER_PATH}/Second contested note.md`;
const WIKILINK_NOTE_PATH = `${MESSY_FOLDER_PATH}/Wikilinks.md`;
const PATH_STYLE_NOTE_PATH = `${MESSY_FOLDER_PATH}/Non-relative paths.md`;
const EXCLUDED_TARGET_NOTE_PATH = `${MESSY_FOLDER_PATH}/Excluded targets.md`;
const EXCLUDED_TARGET_BASE_PATH = `${MESSY_FOLDER_PATH}/Reading list.base`;

interface DemoSettingsPatch {
  readonly excludeLinkTargetPaths?: string[];
  readonly linkConversionMode?: string;
  readonly linkPathStyleMode?: string;
  readonly linkStyleMode?: string;
  readonly shouldAppendFileNameWhenDemotingEmbeds?: boolean;
  readonly shouldCreateMissingNotes?: boolean;
  readonly shouldNormalizeFileLinks?: boolean;
  readonly shouldResolveLinksStrictly?: boolean;
  readonly shouldResolveLinksViaAliases?: boolean;
  readonly shouldResolveUniqueNamesWhenStrict?: boolean;
  readonly shouldUseAngleBrackets?: boolean;
  readonly shouldUseGitHubHeadingAnchors?: boolean;
  readonly shouldUseLeadingDotForRelativePaths?: boolean;
  readonly shouldUseLeadingSlashForAbsolutePaths?: boolean;
  readonly titleProperty?: string;
}

// Deliberately written the way Obsidian and older notes write them: percent-encoded spaces, no angle
// brackets, no leading `./`, and a percent-encoded `file://` URL.
// The convert command's whole job is to turn these into the readable forms the other notes describe.
// The backslash half of `file://` normalization is shown in the note's own prose rather than here: an
// encoded Windows separator glues the drive letter onto the next path segment, and the spellchecker
// reads the result as a misspelt word.
const MESSY_CONTENT = [
  '# Messy links',
  '',
  'Links written the way they look before conversion. Run **Better Markdown Links: Convert links in',
  'current file** on this note and watch each one snap into the readable form.',
  '',
  '- Percent-encoded spaces: [Note with spaces](../01%20Angle%20bracket%20links/A%20folder%20with%20spaces/Note%20with%20spaces.md)',
  '- No leading dot on a relative path: [Simple note](../02%20Relative%20links/Targets/Simple%20note.md)',
  '- A deeper one: [Deep note](../02%20Relative%20links/Targets/Nested%20folder/Deep%20note.md)',
  '- A percent-encoded file URL: [todo](file:///C:/notes/todo%20list.md)',
  ''
].join('\n');

/**
 * Applies a settings patch, live, through the plugin's own settings component. Re-open the messy note
 * and convert again to see the difference.
 *
 * Manual equivalent: change the same option in
 * **Settings -> Community plugins -> `Better Markdown Links`**.
 */
export async function changeSettings(app: App, patch: DemoSettingsPatch): Promise<void> {
  await configureCommunityPlugin({ app, pluginId: PLUGIN_ID, settings: patch });
  new Notice('Applied. Reset the messy note and convert again to compare.');
}

/**
 * Runs the convert command on the active note.
 *
 * Manual equivalent: `Better Markdown Links: Convert links in current file` in the Command Palette.
 */
export function convertLinksInCurrentFile(app: App): void {
  app.commands.executeCommandById(`${PLUGIN_ID}:convert-links-in-current-file`);
}

/**
 * Runs the convert command on the active note's folder, which shows the preview of the run first while the
 * **Should preview bulk conversions** setting is on.
 *
 * Manual equivalent: `Better Markdown Links: Convert links in current folder` in the Command Palette.
 */
export function convertLinksInCurrentFolder(app: App): void {
  app.commands.executeCommandById(`${PLUGIN_ID}:convert-links-in-current-folder`);
}

/**
 * Creates (or restores) a note full of unconverted links and opens it.
 *
 * The walkthrough used to say "add a messy link by hand", which meant knowing what a messy link looks
 * like before you had seen the plugin fix one.
 *
 * Manual equivalent: create a note and paste in some percent-encoded, dot-less markdown links.
 */
export async function openMessyNote(app: App): Promise<void> {
  await openDemoNote(app, MESSY_FOLDER_PATH, MESSY_NOTE_PATH, MESSY_CONTENT);
  new Notice('Messy links note ready. Now convert it.');
}

/**
 * Writes (or rewrites) one demo note and opens it, creating its folder if needed. Every "create a note
 * to try this against" button goes through here, so pressing one twice restores the note rather than
 * accumulating edits.
 */
async function openDemoNote(app: App, folderPath: string, notePath: string, content: string): Promise<void> {
  if (!app.vault.getFolderByPath(folderPath)) {
    await app.vault.createFolder(folderPath);
  }

  const existing = app.vault.getFileByPath(notePath);
  if (existing) {
    await app.vault.modify(existing, content);
  } else {
    await app.vault.create(notePath, content);
  }

  const note = app.vault.getFileByPath(notePath);
  if (note) {
    await app.workspace.getLeaf(false).openFile(note);
  }
}

// A note whose every link is an embed - one attachment-style embed of a real note, one with an alias,
// one plain. Demoting turns each `![...]` into `[...]`, leaving the target and the alias untouched.
const EMBEDDED_CONTENT = [
  '# Embedded links',
  '',
  'Every link below is an embed. Run **Better Markdown Links: Demote embeds to links in current file**',
  'and watch each `!` disappear while the target and the alias stay put.',
  '',
  '- A plain embed: ![](<../01 Angle bracket links/A folder with spaces/Note with spaces.md>)',
  '- An embed with an alias: ![The simple one](<../02 Relative links/Targets/Simple note.md>)',
  '- A wikilink embed: ![[../02 Relative links/Targets/Nested folder/Deep note.md]]',
  ''
].join('\n');

// The note `[[The Simple One]]` is meant to find. Its file name is nothing like the link text - only its
// `aliases` frontmatter connects the two, which is exactly what the alias lookup is for.
const ALIASED_CONTENT = [
  '---',
  'aliases:',
  '  - The Simple One',
  '---',
  '',
  '# Aliased note',
  '',
  'This note answers to `The Simple One`, but its file name says otherwise.',
  ''
].join('\n');

// The two notes that BOTH answer to `The Contested One`. A name two notes carry has no right answer, so
// the plugin declines to pick one - the third link in the note below stays exactly as it is.
const FIRST_CONTESTED_CONTENT = [
  '---',
  'aliases:',
  '  - The Contested One',
  '---',
  '',
  '# First contested note',
  '',
  'This note answers to `The Contested One`. So does its sibling, which is the whole point.',
  ''
].join('\n');

const SECOND_CONTESTED_CONTENT = [
  '---',
  'aliases:',
  '  - The Contested One',
  '---',
  '',
  '# Second contested note',
  '',
  'This note answers to `The Contested One` too, so neither of us can be the answer.',
  ''
].join('\n');

// A note whose wikilinks Obsidian cannot resolve: the first names an ALIAS rather than a file name, the
// second names a note that does not exist at all, and the third names an alias that TWO notes answer to.
// Converting with the two resolution settings on turns the first into a link to the aliased note, creates
// a note for the second, and deliberately leaves the third alone.
const UNRESOLVED_CONTENT = [
  '# Unresolved links',
  '',
  'None of the wikilinks below resolves as written. Convert this note with **Should resolve links via',
  'aliases** and **Should create missing notes** enabled and watch the first two find a real target -',
  'and the third stay put, because two notes answer to its name and neither is the right one.',
  '',
  '- Named by its alias, not its file name: [[The Simple One]]',
  '- A note that does not exist yet: [[A brand new note]]',
  '- Named by an alias TWO notes carry: [[The Contested One]]',
  ''
].join('\n');

/**
 * Runs the demote command on the active note.
 *
 * Manual equivalent: `Better Markdown Links: Demote embeds to links in current file` in the Command
 * Palette.
 */
export function demoteEmbedsInCurrentFile(app: App): void {
  app.commands.executeCommandById(`${PLUGIN_ID}:demote-embeds-to-links-in-current-file`);
}

/**
 * Creates (or restores) a note whose links are all embeds and opens it.
 *
 * Manual equivalent: create a note and write some `![...]` embeds in it.
 */
export async function openEmbeddedNote(app: App): Promise<void> {
  await openDemoNote(app, EMBEDDED_FOLDER_PATH, EMBEDDED_NOTE_PATH, EMBEDDED_CONTENT);
  new Notice('Embedded links note ready. Now demote them.');
}

/**
 * Creates (or restores) a note whose wikilinks do not resolve, plus the aliased note one of them is
 * meant to find and the two rival notes that make a third one ambiguous, and opens the unresolved note.
 *
 * Manual equivalent: write `[[Some Alias]]` pointing at a note whose `aliases` frontmatter carries that
 * alias, `[[A brand new note]]` pointing at nothing, and `[[Another Alias]]` pointing at a name TWO
 * notes carry.
 */
export async function openUnresolvedNote(app: App): Promise<void> {
  await openDemoNote(app, UNRESOLVED_FOLDER_PATH, ALIASED_NOTE_PATH, ALIASED_CONTENT);
  await openDemoNote(app, UNRESOLVED_FOLDER_PATH, FIRST_CONTESTED_NOTE_PATH, FIRST_CONTESTED_CONTENT);
  await openDemoNote(app, UNRESOLVED_FOLDER_PATH, SECOND_CONTESTED_NOTE_PATH, SECOND_CONTESTED_CONTENT);
  await openDemoNote(app, UNRESOLVED_FOLDER_PATH, UNRESOLVED_NOTE_PATH, UNRESOLVED_CONTENT);
  new Notice('Unresolved links note ready. Now convert it.');
}

// A note of plain wikilinks. Nothing here is malformed - with Obsidian's `Use [[Wikilinks]]` setting on,
// this is what Obsidian itself writes, and what a plain convert run leaves untouched. It is the note the
// Force-Markdown surfaces exist for.
// The `related` property is a wikilink on purpose: Bases reads a property as a link value only in that
// form, so forcing the Markdown style must leave it alone while `shouldConvertFrontmatterWikilinksToMarkdown`
// is off.
const WIKILINK_CONTENT = [
  '---',
  'related: "[[../02 Relative links/Targets/Simple note]]"',
  '---',
  '# Wikilinks',
  '',
  'Every link below is a wikilink. A plain **Convert links** run leaves them alone while Obsidian\'s',
  '`Use [[Wikilinks]]` setting is on; forcing the Markdown style rewrites them.',
  '',
  'The `related` property stays a wikilink either way, because Obsidian treats a property as a link only',
  'in that form.',
  '',
  '- A link: [[../01 Angle bracket links/A folder with spaces/Note with spaces]]',
  '- A link with an alias: [[../02 Relative links/Targets/Simple note|The simple one]]',
  '- An embed: ![[../02 Relative links/Targets/Nested folder/Deep note]]',
  ''
].join('\n');

/**
 * Runs the force-Markdown convert command on the active note.
 *
 * Manual equivalent: `Better Markdown Links: Convert links to Markdown in current file` in the Command
 * Palette.
 */
export function convertLinksToMarkdownInCurrentFile(app: App): void {
  app.commands.executeCommandById(`${PLUGIN_ID}:convert-links-to-markdown-in-current-file`);
}

/**
 * Creates (or restores) a note of plain wikilinks and opens it.
 *
 * Manual equivalent: create a note and write some `[[wikilinks]]` in it.
 */
export async function openWikilinkNote(app: App): Promise<void> {
  await openDemoNote(app, MESSY_FOLDER_PATH, WIKILINK_NOTE_PATH, WIKILINK_CONTENT);
  new Notice('Wikilinks note ready. Now force the Markdown style.');
}

// A note whose links name their targets any way BUT relatively - by bare file name, and from the vault
// root. Nothing here is malformed: with Obsidian's own `New link format` setting at its default, this is
// what Obsidian itself writes. It is the note the force-relative surfaces exist for.
const PATH_STYLE_CONTENT = [
  '# Non-relative paths',
  '',
  'Every link below names its target without a relative path. Forcing the relative style rewrites each',
  'one into the dot-prefixed form [02 Relative links](<../../02 Relative links.md>) describes.',
  '',
  '- By bare file name: [Deep note](<Deep note.md>)',
  '- By bare file name again: [Simple note](<Simple note.md>)',
  '- From the vault root: [Note with spaces](</Materials/01 Angle bracket links/A folder with spaces/Note with spaces.md>)',
  ''
].join('\n');

/**
 * Runs the force-relative convert command on the active note.
 *
 * Manual equivalent: `Better Markdown Links: Convert link paths to relative in current file` in the
 * Command Palette.
 */
export function convertLinkPathsToRelativeInCurrentFile(app: App): void {
  app.commands.executeCommandById(`${PLUGIN_ID}:convert-link-paths-to-relative-in-current-file`);
}

/**
 * Creates (or restores) a note whose link paths are anything but relative, and opens it.
 *
 * Manual equivalent: create a note and write some links that name their target by file name alone.
 */
export async function openPathStyleNote(app: App): Promise<void> {
  await openDemoNote(app, MESSY_FOLDER_PATH, PATH_STYLE_NOTE_PATH, PATH_STYLE_CONTENT);
  new Notice('Non-relative paths note ready. Now force the relative style.');
}

// A note with one embed of a `.base` file and two ordinary links. With `*.base` in `excludeLinkTargetPaths`,
// converting to Markdown rewrites the two links and leaves the embed exactly as it is - the form a publisher
// that only reads `![[file.base]]` needs.
const EXCLUDED_TARGET_CONTENT = [
  '# Excluded targets',
  '',
  'The embed below points at a `.base` file. Exclude `*.base` by target and force the Markdown style:',
  'the two links are rewritten, and the embed stays a wikilink embed.',
  '',
  '![[Reading list.base]]',
  '',
  '- A link: [[../02 Relative links/Targets/Simple note]]',
  '- Another link: [[../02 Relative links/Targets/Nested folder/Deep note]]',
  ''
].join('\n');

// The smallest `.base` file Obsidian opens: one table view, no filters.
const EXCLUDED_TARGET_BASE_CONTENT = [
  'views:',
  '  - type: table',
  '    name: Table',
  ''
].join('\n');

/**
 * Creates (or restores) a note embedding a `.base` file, with the `.base` file beside it, and opens it.
 *
 * Manual equivalent: create a base, embed it with `![[...base]]` in a note, and add a few wikilinks.
 */
export async function openExcludedTargetNote(app: App): Promise<void> {
  await openDemoNote(app, MESSY_FOLDER_PATH, EXCLUDED_TARGET_NOTE_PATH, EXCLUDED_TARGET_CONTENT);
  // Created after the note is open and never opened itself, so the note stays in front.
  if (!app.vault.getFileByPath(EXCLUDED_TARGET_BASE_PATH)) {
    await app.vault.create(EXCLUDED_TARGET_BASE_PATH, EXCLUDED_TARGET_BASE_CONTENT);
  }
  new Notice('Excluded targets note ready. Now exclude *.base and force the Markdown style.');
}

const ANGLE_BRACKET_FOLDER_PATH = 'Materials/01 Angle bracket links';
const ANGLE_BRACKET_NOTE_PATH = `${ANGLE_BRACKET_FOLDER_PATH}/Fresh links.md`;
const RELATIVE_FOLDER_PATH = 'Materials/02 Relative links';
const RELATIVE_NOTE_PATH = `${RELATIVE_FOLDER_PATH}/Fresh links.md`;
const NOTE_WITH_SPACES_PATH = 'Materials/01 Angle bracket links/A folder with spaces/Note with spaces.md';
const SIMPLE_NOTE_PATH = 'Materials/02 Relative links/Targets/Simple note.md';
const DEEP_NOTE_PATH = 'Materials/02 Relative links/Targets/Nested folder/Deep note.md';

interface GeneratedLink {
  readonly destination: string;
  readonly isAngleBracketed: boolean;
  readonly markdown: string;
}

interface LinkPathStylePatch {
  readonly linkPathStyleMode: 'AbsolutePathInVault' | 'RelativePathToTheSource';
  readonly shouldUseLeadingDotForRelativePaths?: boolean;
  readonly shouldUseLeadingSlashForAbsolutePaths?: boolean;
  readonly titleProperty?: string;
}

/**
 * Writes a note of links to the angle-bracket demo's targets, each generated the way Obsidian generates a
 * link you type, and opens it. Fails loudly when a link is not in the form the setting promises, or does
 * not lead back to its target.
 *
 * The demo vault follows Obsidian's own `Use [[Wikilinks]]` setting, which is on by default, and a fresh
 * wikilink has no angle brackets to show. So this switches **Link style** to Markdown first.
 *
 * Manual equivalent: set **Link style** to **Markdown** and toggle **Should use angle brackets** in
 * **Settings -> Community plugins -> `Better Markdown Links`**, then type a link with `[[` in any note.
 */
export async function writeAngleBracketLinks(app: App, shouldUseAngleBrackets: boolean): Promise<void> {
  await configureCommunityPlugin({ app, pluginId: PLUGIN_ID, settings: { linkStyleMode: 'Markdown', shouldUseAngleBrackets } });
  const links = await writeGeneratedLinksNote(app, ANGLE_BRACKET_FOLDER_PATH, ANGLE_BRACKET_NOTE_PATH, [
    NOTE_WITH_SPACES_PATH,
    SIMPLE_NOTE_PATH
  ]);

  for (const link of links) {
    if (shouldUseAngleBrackets && (!link.isAngleBracketed || !link.destination.includes(' '))) {
      throw new Error(`Expected an angle-bracket link with its spaces kept, got ${link.markdown}`);
    }

    if (!shouldUseAngleBrackets && (link.isAngleBracketed || !link.destination.includes('%20'))) {
      throw new Error(`Expected a percent-encoded link, got ${link.markdown}`);
    }
  }

  new Notice(shouldUseAngleBrackets ? 'Fresh links written with angle brackets.' : 'Fresh links written percent-encoded.');
}

/**
 * Writes a note of links to the relative-links demo's targets under a forced link path style, each
 * generated the way Obsidian generates a link you type, and opens it. Fails loudly when the leading `./`
 * or `/` is there when its setting says it should not be, or missing when it should, or when a link
 * does not lead back to its target.
 *
 * Switches **Link style** to Markdown as well, for the same reason as
 * {@link writeAngleBracketLinks}.
 *
 * Manual equivalent: set **Link style** to **Markdown**, pick the **Link path style**, and toggle
 * **Should use leading dot for relative paths** or **Should use leading slash for absolute paths** in
 * **Settings -> Community plugins -> `Better Markdown Links`**, then type a link with `[[` in any note.
 */
export async function writeLinksWithPathStyle(app: App, patch: LinkPathStylePatch): Promise<void> {
  await configureCommunityPlugin({ app, pluginId: PLUGIN_ID, settings: { ...patch, linkStyleMode: 'Markdown' } });
  const links = await writeGeneratedLinksNote(app, RELATIVE_FOLDER_PATH, RELATIVE_NOTE_PATH, [
    DEEP_NOTE_PATH,
    SIMPLE_NOTE_PATH,
    NOTE_WITH_SPACES_PATH
  ]);

  const isRelative = patch.linkPathStyleMode === 'RelativePathToTheSource';
  const expectedPrefix = isRelative ? './' : '/';
  const shouldHavePrefix = isRelative ? patch.shouldUseLeadingDotForRelativePaths ?? true : patch.shouldUseLeadingSlashForAbsolutePaths ?? true;

  for (const link of links) {
    // A relative path that climbs out of the note's folder already says it is relative, so it never takes
    // the dot: `../x.md`, not `./../x.md`.
    if (isRelative && link.destination.startsWith('../')) {
      continue;
    }

    if (link.destination.startsWith(expectedPrefix) !== shouldHavePrefix) {
      throw new Error(`Expected ${link.markdown} ${shouldHavePrefix ? 'to start' : 'not to start'} with ${expectedPrefix}`);
    }
  }

  new Notice('Fresh links written. Compare their paths with the ones above.');
}

const FRESH_LINKS_HEADING = '# Fresh links';

/**
 * Writes one note holding a freshly generated link to each target, and opens it. Every link is checked to
 * lead back to its own target, read the way a Markdown editor reads it: a leading `/` from the vault root,
 * anything else from the note's own folder, and Obsidian's shortest form by name as a last resort.
 */
async function writeGeneratedLinksNote(
  app: App,
  folderPath: string,
  notePath: string,
  targetPaths: readonly string[]
): Promise<GeneratedLink[]> {
  await openDemoNote(app, folderPath, notePath, `${FRESH_LINKS_HEADING}\n`);

  const links: GeneratedLink[] = [];
  for (const targetPath of targetPaths) {
    const target = app.vault.getFileByPath(targetPath);
    if (!target) {
      throw new Error(`The demo target ${targetPath} is missing`);
    }

    const markdown = app.fileManager.generateMarkdownLink(target, notePath);
    const match = /\]\((?<destination><[^>]*>|[^)]*)\)$/.exec(markdown);
    if (!match?.groups) {
      throw new Error(`Expected a Markdown link, got ${markdown}`);
    }

    const rawDestination = match.groups['destination'] ?? '';
    const isAngleBracketed = rawDestination.startsWith('<');
    const destination = isAngleBracketed ? rawDestination.slice(1, -1) : rawDestination;
    const decodedPath = decodeURI(destination);
    const resolvedPath = decodedPath.startsWith('/') ? decodedPath.slice(1) : joinVaultPath(folderPath, decodedPath);
    if (resolvedPath !== targetPath && app.metadataCache.getFirstLinkpathDest(decodedPath, notePath)?.path !== targetPath) {
      throw new Error(`${markdown} does not lead back to ${targetPath}`);
    }

    links.push({ destination, isAngleBracketed, markdown });
  }

  await openDemoNote(app, folderPath, notePath, [FRESH_LINKS_HEADING, '', ...links.map((link) => `- ${link.markdown}`), ''].join('\n'));
  return links;
}

const HEADING_ANCHOR_FOLDER_PATH = 'Materials/06 GitHub heading anchors';
const HEADING_ANCHOR_NOTE_PATH = `${HEADING_ANCHOR_FOLDER_PATH}/Fresh heading links.md`;
const GUIDE_PATH = `${HEADING_ANCHOR_FOLDER_PATH}/Guide.md`;

// Each heading of the guide, as Obsidian names it in a link, beside the anchor GitHub gives it.
const GUIDE_HEADINGS = [
  { anchor: '#guide', subpath: '#Guide' },
  { anchor: '#installation', subpath: '#Installation' },
  { anchor: '#options', subpath: '#Installation#Options' },
  { anchor: '#upgrading', subpath: '#Upgrading' },
  { anchor: '#options-1', subpath: '#Upgrading#Options' }
] as const;

/**
 * Writes a note holding a link to each heading of the guide, each generated the way Obsidian generates a
 * link you type, and opens it. Fails loudly when a link does not end in its heading's GitHub anchor.
 *
 * Switches **Link style** to Markdown as well, for the same reason as {@link writeAngleBracketLinks}.
 *
 * Manual equivalent: set **Link style** to **Markdown** and turn on **Should use GitHub heading anchors**
 * in **Settings -> Community plugins -> `Better Markdown Links`**, then type `[[Guide#` in any note.
 */
export async function writeHeadingAnchorLinks(app: App): Promise<void> {
  await configureCommunityPlugin({ app, pluginId: PLUGIN_ID, settings: { linkStyleMode: 'Markdown', shouldUseGitHubHeadingAnchors: true } });
  const guide = app.vault.getFileByPath(GUIDE_PATH);
  if (!guide) {
    throw new Error(`The demo target ${GUIDE_PATH} is missing`);
  }

  const links = GUIDE_HEADINGS.map(({ anchor, subpath }) => {
    const markdown = app.fileManager.generateMarkdownLink(guide, HEADING_ANCHOR_NOTE_PATH, subpath);
    if (!markdown.replace(/>?\)$/, '').endsWith(anchor)) {
      throw new Error(`Expected ${markdown} to end in the GitHub anchor ${anchor}`);
    }

    return markdown;
  });

  await openDemoNote(app, HEADING_ANCHOR_FOLDER_PATH, HEADING_ANCHOR_NOTE_PATH, ['# Fresh heading links', '', ...links.map((link) => `- ${link}`), ''].join('\n'));
  new Notice('Fresh heading links written as GitHub anchors. Click one to follow it.');
}

function joinVaultPath(folderPath: string, relativePath: string): string {
  const parts = folderPath.split('/');
  for (const part of relativePath.split('/')) {
    if (part === '..') {
      parts.pop();
    } else if (part !== '.') {
      parts.push(part);
    }
  }

  return parts.join('/');
}

const LINK_TITLES_FOLDER_PATH = 'Materials/07 Link titles';
const LINK_TITLES_NOTE_PATH = `${LINK_TITLES_FOLDER_PATH}/Fresh titled links.md`;

// Each titled note of the page, beside the title its new link must show.
const TITLED_NOTES = [
  { path: `${LINK_TITLES_FOLDER_PATH}/Release notes 2026-12.md`, title: 'What changed in December' },
  { path: `${LINK_TITLES_FOLDER_PATH}/Recipes/Recipes.md`, title: 'Family recipes' }
] as const;

/**
 * Writes a note holding a fresh link to each titled note of the page, each generated the way Obsidian
 * generates a link you type or drop, and opens it. Fails loudly when a link does not show its note's title.
 *
 * Sets **Title property** to `title` first, in case an earlier experiment changed it.
 *
 * Manual equivalent: set **Title property** to `title` in
 * **Settings -> Community plugins -> `Better Markdown Links`**, then type `[[Release notes` in any note.
 */
export async function writeTitledLinks(app: App): Promise<void> {
  await configureCommunityPlugin({ app, pluginId: PLUGIN_ID, settings: { titleProperty: 'title' } });
  const links = TITLED_NOTES.map(({ path, title }) => {
    const target = app.vault.getFileByPath(path);
    if (!target) {
      throw new Error(`The demo target ${path} is missing`);
    }

    const link = app.fileManager.generateMarkdownLink(target, LINK_TITLES_NOTE_PATH);
    if (!link.includes(title)) {
      throw new Error(`Expected ${link} to show the title ${title}`);
    }

    return link;
  });

  await openDemoNote(app, LINK_TITLES_FOLDER_PATH, LINK_TITLES_NOTE_PATH, ['# Fresh titled links', '', ...links.map((link) => `- ${link}`), ''].join('\n'));
  new Notice('Fresh links written. Each one shows its note\'s title, not its file name.');
}
