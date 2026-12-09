import type {
  App as AppOriginal,
  Editor,
  EditorPosition,
  EditorTransaction,
  TFile as TFileOriginal
} from 'obsidian';

import { castTo } from '@mnaoumov/typescript-lib/object-utils';
import { strictProxy } from '@mnaoumov/typescript-test-toolkit/strict-proxy';
import { App } from 'obsidian-test-mocks/obsidian';
import {
  beforeEach,
  describe,
  expect,
  it,
  vi
} from 'vitest';

vi.mock('@mnaoumov/obsidian-lib/link', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@mnaoumov/obsidian-lib/link')>()),
  generateMarkdownLink: vi.fn()
}));

// eslint-disable-next-line import-x/first -- vi.mock must precede imports.
import {
  generateMarkdownLink,
  LinkPathStyle,
  LinkStyle
} from '@mnaoumov/obsidian-lib/link';

// eslint-disable-next-line import-x/first -- vi.mock must precede imports.
import type { PluginSettingsComponent } from '../settings/plugin-settings-component.ts';
// eslint-disable-next-line import-x/first -- vi.mock must precede imports.
import type { AutocompleteFrontmatterContext } from './link-suggestion-patch-component.ts';

// eslint-disable-next-line import-x/first -- vi.mock must precede imports.
import { PluginSettings } from '../settings/plugin-settings.ts';
// eslint-disable-next-line import-x/first -- vi.mock must precede imports.
import {
  getAutocompleteFrontmatterContext,
  getNewNotePath,
  LinkSuggestionPatchComponent,
  rewriteAutocompleteTransaction,
  rewritePropertyValueLink
} from './link-suggestion-patch-component.ts';

interface EditorSuggestHolder {
  // eslint-disable-next-line typescript-dev-toolkit/readonly-interface-members -- The fixture installs its suggester list after creating the app.
  editorSuggest: EditorSuggestStub;
}

interface EditorSuggestStub {
  readonly suggests: readonly object[];
}

/**
 * A stand-in for Obsidian's link suggester: its `selectSuggestion` inserts `text` with one `input.autocomplete`
 * transaction, as the real one does.
 */
interface FakeLinkSuggest {
  // eslint-disable-next-line typescript-dev-toolkit/readonly-interface-members -- A test clears the context after the patch is installed, as closing the suggester does.
  context: FakeSuggestContext | null;
  // eslint-disable-next-line typescript-dev-toolkit/readonly-interface-members -- The patch replaces it, and a test installs a spy before it does.
  selectSuggestion: (this: FakeLinkSuggest, value: unknown, event_: unknown) => void;
  readonly suggestManager: object;
}

interface FakeSuggestContext {
  readonly editor: Editor;
  readonly file: null | TFileOriginal;
}

const AUTOCOMPLETE = 'input.autocomplete';
const LINE = 3;
const LINK_START_CH = 2;

function at(ch: number): EditorPosition {
  return { ch, line: LINE };
}

function createApp(): AppOriginal {
  return App.createConfigured__({
    files: {
      'folder/source.md': '',
      'folder/target with space.md': '# Section one\n'
    }
  }).asOriginalType__();
}

/**
 * The read methods of an editor holding `content`, which the patch reads to tell a link in the frontmatter from one in
 * the body.
 *
 * @param content - The editor's content.
 * @returns The editor methods.
 */
function editorReading(content: string): Pick<Editor, 'getLine' | 'getValue' | 'posToOffset'> {
  const lines = content.split('\n');
  return {
    getLine: (line) => lines[line] ?? '',
    getValue: () => content,
    posToOffset: (pos) => lines.slice(0, pos.line).reduce((offset, line) => offset + line.length + 1, 0) + pos.ch
  };
}

/**
 * Note content whose line {@link LINE} holds a property value starting at {@link LINK_START_CH}, after `prefix`.
 *
 * @param prefix - The text before the link on that line.
 * @returns The content.
 */
function frontmatterContent(prefix: string): string {
  return `---\naliases: x\ntags: y\n${prefix}[[target]]\n---\nbody\n`;
}

function insertion(text: string, cursorCh: number, extraChanges: NonNullable<EditorTransaction['changes']> = []): EditorTransaction {
  return {
    changes: [{ from: at(LINK_START_CH), text, to: at(LINK_START_CH + 5) }, ...extraChanges],
    selection: { from: at(cursorCh), to: at(cursorCh) }
  };
}

function rewrite(
  app: AppOriginal,
  tx: EditorTransaction,
  shouldUseGitHubHeadingAnchors = false,
  frontmatter: AutocompleteFrontmatterContext | null = null
): EditorTransaction {
  return rewriteAutocompleteTransaction({ app, frontmatter, shouldUseGitHubHeadingAnchors, sourcePath: 'folder/source.md', tx });
}

const BODY_CONTENT = 'a\nb\nc\nd [[target]]\n';

describe('rewriteAutocompleteTransaction', () => {
  let app: AppOriginal;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(generateMarkdownLink).mockReturnValue('[target with space](<./target with space.md>)');
    app = createApp();
  });

  it('should replace a finished markdown link and move the cursor after the new one', () => {
    const text = '[target with space](target%20with%20space.md)';

    const result = rewrite(app, insertion(text, LINK_START_CH + text.length));

    expect(result).toEqual({
      changes: [{ from: at(LINK_START_CH), text: '[target with space](<./target with space.md>)', to: at(LINK_START_CH + 5) }],
      selection: { from: at(LINK_START_CH + 45), to: at(LINK_START_CH + 45) }
    });
    // Core's caption is the base name, which is no choice of the user's: it is dropped, so the library's default text
    // (the `titleProperty` value, a folder note's folder name, else the base name) applies.
    expect(vi.mocked(generateMarkdownLink)).toHaveBeenCalledExactlyOnceWith({
      app,
      isEmbed: false,
      sourcePathOrFile: 'folder/source.md',
      subpath: '',
      targetPathOrFile: app.vault.getFileByPath('folder/target with space.md')
    });
  });

  it('should keep a markdown caption that is not the base name', () => {
    const text = '[Custom caption](target%20with%20space.md)';

    rewrite(app, insertion(text, LINK_START_CH + text.length));

    expect(vi.mocked(generateMarkdownLink)).toHaveBeenCalledWith(expect.objectContaining({ alias: 'Custom caption' }));
  });

  it('should keep the heading caption of a markdown link with a subpath', () => {
    const text = '[Section one](target%20with%20space.md#Section%20one)';

    rewrite(app, insertion(text, LINK_START_CH + text.length));

    expect(vi.mocked(generateMarkdownLink)).toHaveBeenCalledWith(expect.objectContaining({ alias: 'Section one', subpath: '#Section one' }));
  });

  it('should pass the decoded heading subpath and no alias for a finished wikilink', () => {
    const text = '[[target with space#Section one]]';

    rewrite(app, insertion(text, LINK_START_CH + text.length));

    expect(vi.mocked(generateMarkdownLink)).toHaveBeenCalledExactlyOnceWith({
      app,
      isEmbed: false,
      sourcePathOrFile: 'folder/source.md',
      subpath: '#Section one',
      targetPathOrFile: app.vault.getFileByPath('folder/target with space.md')
    });
  });

  it('should resolve a link with an empty path to the source note', () => {
    const text = '[Section one](#Section%20one)';

    rewrite(app, insertion(text, LINK_START_CH + text.length));

    expect(vi.mocked(generateMarkdownLink)).toHaveBeenCalledWith(expect.objectContaining({
      subpath: '#Section one',
      targetPathOrFile: app.vault.getFileByPath('folder/source.md')
    }));
  });

  it('should keep the cursor in an empty caption the new link still has, and keep the other changes', () => {
    vi.mocked(generateMarkdownLink).mockReturnValue('[](<./target with space.md#^abc123>)');
    const blockIdChange = { from: at(LINE + 2), text: ' ^abc123' };

    const result = rewrite(app, insertion('[](target%20with%20space.md#^abc123)', LINK_START_CH + 1, [blockIdChange]));

    expect(result.changes).toEqual([
      { from: at(LINK_START_CH), text: '[](<./target with space.md#^abc123>)', to: at(LINK_START_CH + 5) },
      blockIdChange
    ]);
    expect(result.selection).toEqual({ from: at(LINK_START_CH + 1), to: at(LINK_START_CH + 1) });
  });

  it('should move the cursor after the link when the new link has a caption', () => {
    vi.mocked(generateMarkdownLink).mockReturnValue('[target with space](<./target with space.md>)');

    const result = rewrite(app, insertion('[](target%20with%20space.md)', LINK_START_CH + 1));

    expect(result.selection).toEqual({ from: at(LINK_START_CH + 45), to: at(LINK_START_CH + 45) });
  });

  it('should write a GitHub heading anchor when the setting is on', () => {
    vi.mocked(generateMarkdownLink).mockReturnValue('[Section one](<./target with space.md#Section one>)');
    vi.spyOn(app.metadataCache, 'getFileCache').mockReturnValue({
      headings: [{ heading: 'Section one', level: 1, position: { end: { col: 13, line: 0, offset: 13 }, start: { col: 0, line: 0, offset: 0 } } }]
    });
    const text = '[Section one](target%20with%20space.md#Section%20one)';

    const result = rewrite(app, insertion(text, LINK_START_CH + text.length), true);

    expect(result.changes?.[0]?.text).toBe('[Section one](<./target with space.md#section-one>)');
  });

  it.each(
    [
      ['a transaction with no changes', { selection: { from: at(0) } }],
      ['a transaction with no selection', { changes: [{ from: at(0), text: '[[target with space]]' }] }],
      ['a selection over text', { changes: [{ from: at(0), text: '[[target with space]]' }], selection: { from: at(0), to: at(5) } }],
      ['a selection over lines', { changes: [{ from: at(0), text: '[[target with space]]' }], selection: { from: at(21), to: { ch: 21, line: LINE + 1 } } }],
      ['text that is not a link', insertion('target with space', LINK_START_CH + 17)],
      ['text that is more than one link', insertion('x[[target with space]]', LINK_START_CH + 22)],
      ['an external link', insertion('[x](https://example.com)', LINK_START_CH + 24)],
      ['an embed', insertion('![[target with space]]', LINK_START_CH + 22)],
      ['an unfinished link with the cursor inside it', insertion('[[target with space#]]', LINK_START_CH + 20)],
      ['a captioned markdown link with the cursor in its caption', insertion('[x](target%20with%20space.md)', LINK_START_CH + 1)],
      ['a link to a missing note through a relative segment', insertion('[](../missing)', LINK_START_CH + 14)]
    ] satisfies [string, EditorTransaction][]
  )('should leave %s untouched', (_name, tx) => {
    expect(rewrite(app, tx)).toBe(tx);
    expect(vi.mocked(generateMarkdownLink)).not.toHaveBeenCalled();
  });

  it('should generate a link to a note that does not exist yet as the vault path core would create it at', () => {
    vi.mocked(generateMarkdownLink).mockReturnValue('[](<folder/missing note.md>)');
    vi.spyOn(app.fileManager, 'getNewFileParent').mockReturnValue(app.vault.getFolderByPath('folder') ?? app.vault.getRoot());
    const text = '[](missing%20note)';

    const result = rewrite(app, insertion(text, LINK_START_CH + text.length));

    expect(result.changes?.[0]?.text).toBe('[](<folder/missing note.md>)');
    expect(result.selection).toEqual({ from: at(LINK_START_CH + 28), to: at(LINK_START_CH + 28) });
    expect(vi.mocked(generateMarkdownLink)).toHaveBeenCalledExactlyOnceWith({
      alias: undefined,
      app,
      isEmbed: false,
      isNonExistingFileAllowed: true,
      linkPathStyle: LinkPathStyle.AbsolutePathInVault,
      sourcePathOrFile: 'folder/source.md',
      subpath: '',
      targetPathOrFile: 'folder/missing note.md'
    });
  });

  it('should not write a GitHub heading anchor for a note that does not exist yet', () => {
    vi.mocked(generateMarkdownLink).mockReturnValue('[[missing#Some heading]]');
    const text = '[[missing#Some heading]]';

    const result = rewrite(app, insertion(text, LINK_START_CH + text.length), true);

    expect(result.changes?.[0]?.text).toBe('[[missing#Some heading]]');
  });

  describe('in the frontmatter', () => {
    const plain: AutocompleteFrontmatterContext = { enclosingQuote: null, shouldConvertFrontmatterWikilinksToMarkdown: false };

    it.each([
      ['a wikilink', '[[target with space]]'],
      ['a markdown link, which core inserts with wikilinks off', '[target with space](target%20with%20space.md)']
    ])('should write %s as a wikilink, unquoted', (_name, text) => {
      vi.mocked(generateMarkdownLink).mockReturnValue('[[./target with space]]');

      const result = rewrite(app, insertion(text, LINK_START_CH + text.length), false, plain);

      expect(result.changes?.[0]?.text).toBe('[[./target with space]]');
      expect(result.selection).toEqual({ from: at(LINK_START_CH + 23), to: at(LINK_START_CH + 23) });
      expect(vi.mocked(generateMarkdownLink)).toHaveBeenCalledWith(expect.objectContaining({ linkStyle: LinkStyle.Wikilink }));
    });

    it.each([
      ['the base name core captions a note link with', '[target with space](target%20with%20space.md)', undefined],
      ['the heading core captions a heading link with', '[Section one](target%20with%20space.md#Section%20one)', undefined],
      ['the base name of a note that does not exist yet', '[missing](missing)', undefined],
      ['a caption the user typed', '[my caption](target%20with%20space.md)', 'my caption']
    ])('should pass %s as the wikilink alias only when it is not the default', (_name, text, expectedAlias) => {
      rewrite(app, insertion(text, LINK_START_CH + text.length), false, plain);

      expect(vi.mocked(generateMarkdownLink).mock.calls[0]?.[0].alias).toBe(expectedAlias);
    });

    it('should write a markdown link as a double-quoted YAML string when the setting converts frontmatter wikilinks', () => {
      const text = '[[target with space]]';

      const result = rewrite(app, insertion(text, LINK_START_CH + text.length), false, { ...plain, shouldConvertFrontmatterWikilinksToMarkdown: true });

      expect(result.changes?.[0]?.text).toBe('"[target with space](<./target with space.md>)"');
      expect(result.selection).toEqual({ from: at(LINK_START_CH + 47), to: at(LINK_START_CH + 47) });
      expect(vi.mocked(generateMarkdownLink)).toHaveBeenCalledWith(expect.not.objectContaining({ linkStyle: expect.anything() as unknown }));
    });

    it('should quote a markdown block link, keeping the cursor in its empty caption', () => {
      vi.mocked(generateMarkdownLink).mockReturnValue('[](<./target with space.md#^abc123>)');

      const result = rewrite(app, insertion('[](target%20with%20space.md#^abc123)', LINK_START_CH + 1), false, { ...plain, shouldConvertFrontmatterWikilinksToMarkdown: true });

      expect(result.changes?.[0]?.text).toBe('"[](<./target with space.md#^abc123>)"');
      expect(result.selection).toEqual({ from: at(LINK_START_CH + 2), to: at(LINK_START_CH + 2) });
    });

    it('should write a markdown link as is inside a quote the user typed', () => {
      const text = '[[target with space]]';

      const result = rewrite(app, insertion(text, LINK_START_CH + text.length), false, { enclosingQuote: '"', shouldConvertFrontmatterWikilinksToMarkdown: true });

      expect(result.changes?.[0]?.text).toBe('[target with space](<./target with space.md>)');
    });

    it.each(
      [
        ['a double quote inside double quotes', '"', '[say "hi"](<./hi.md>)'],
        ['a backslash inside double quotes', '"', '[a\\b](<./a.md>)'],
        ['a single quote inside single quotes', '\'', '[it\'s](<./its.md>)']
      ] satisfies [string, '"' | '\'', string][]
    )('should leave the link to core when it holds %s', (_name, enclosingQuote, generatedLink) => {
      vi.mocked(generateMarkdownLink).mockReturnValue(generatedLink);
      const tx = insertion('[[target with space]]', LINK_START_CH + 21);

      expect(rewrite(app, tx, false, { enclosingQuote, shouldConvertFrontmatterWikilinksToMarkdown: true })).toBe(tx);
    });
  });

  it('should accept a collapsed selection given by its start alone', () => {
    const text = '[[target with space]]';
    const tx: EditorTransaction = { changes: [{ from: at(LINK_START_CH), text }], selection: { from: at(LINK_START_CH + text.length) } };

    expect(rewrite(app, tx)).not.toBe(tx);
  });
});

describe('rewritePropertyValueLink', () => {
  let app: AppOriginal;

  function rewriteValue(value: string, shouldConvertFrontmatterWikilinksToMarkdown = false, shouldUseGitHubHeadingAnchors = false): string {
    return rewritePropertyValueLink({
      app,
      shouldConvertFrontmatterWikilinksToMarkdown,
      shouldUseGitHubHeadingAnchors,
      sourcePath: 'folder/source.md',
      value
    });
  }

  beforeEach(() => {
    vi.clearAllMocks();
    app = createApp();
  });

  it('should write the link as a wikilink in the configured path style', () => {
    vi.mocked(generateMarkdownLink).mockReturnValue('[[./target with space]]');

    expect(rewriteValue('[[target with space]]')).toBe('[[./target with space]]');
    expect(vi.mocked(generateMarkdownLink)).toHaveBeenCalledExactlyOnceWith({
      app,
      isEmbed: false,
      linkStyle: LinkStyle.Wikilink,
      sourcePathOrFile: 'folder/source.md',
      subpath: '',
      targetPathOrFile: app.vault.getFileByPath('folder/target with space.md')
    });
  });

  it('should write the link as an unquoted markdown link when the setting converts frontmatter wikilinks', () => {
    vi.mocked(generateMarkdownLink).mockReturnValue('[target with space](<./target with space.md>)');

    expect(rewriteValue('[[target with space]]', true)).toBe('[target with space](<./target with space.md>)');
    expect(vi.mocked(generateMarkdownLink)).toHaveBeenCalledWith(expect.not.objectContaining({ linkStyle: expect.anything() as unknown }));
  });

  it('should keep a caption the suggester inserted', () => {
    vi.mocked(generateMarkdownLink).mockReturnValue('[[./target with space|Alias]]');

    rewriteValue('[[target with space|Alias]]');

    expect(vi.mocked(generateMarkdownLink).mock.calls[0]?.[0].alias).toBe('Alias');
  });

  it('should write a GitHub heading anchor when the setting is on', () => {
    vi.mocked(generateMarkdownLink).mockReturnValue('[Section one](<./target with space.md#Section one>)');
    vi.spyOn(app.metadataCache, 'getFileCache').mockReturnValue({
      headings: [{ heading: 'Section one', level: 1, position: { end: { col: 13, line: 0, offset: 13 }, start: { col: 0, line: 0, offset: 0 } } }]
    });

    expect(rewriteValue('[[target with space#Section one]]', true, true)).toBe('[Section one](<./target with space.md#section-one>)');
  });

  it.each([
    ['text that is not a link', 'target with space'],
    ['text that is more than one link', 'x[[target with space]]'],
    ['an external link', '[x](https://example.com)'],
    ['an embed', '![[target with space]]'],
    ['a link to a missing note through a relative segment', '[[../missing]]']
  ])('should leave %s untouched', (_name, value) => {
    expect(rewriteValue(value)).toBe(value);
    expect(vi.mocked(generateMarkdownLink)).not.toHaveBeenCalled();
  });
});

describe('getAutocompleteFrontmatterContext', () => {
  function getContext(content: string, tx: EditorTransaction = insertion('[[target]]', LINK_START_CH + 10)): AutocompleteFrontmatterContext | null {
    return getAutocompleteFrontmatterContext({
      editor: castTo<Editor>(editorReading(content)),
      shouldConvertFrontmatterWikilinksToMarkdown: true,
      tx
    });
  }

  it('should answer null for a note with no frontmatter', () => {
    expect(getContext(BODY_CONTENT)).toBeNull();
  });

  it('should answer null for a transaction with no changes', () => {
    expect(getContext(frontmatterContent('a:'), { selection: { from: at(0) } })).toBeNull();
  });

  it('should answer null for a link after the frontmatter', () => {
    expect(getContext('---\na: b\n---\nd:[[target]]\n')).toBeNull();
  });

  it.each([
    ['a plain value', 'a:', null],
    ['a double-quoted value', 'a"', '"'],
    ['a single-quoted value', 'a\'', '\'']
  ])('should find %s', (_name, prefix, enclosingQuote) => {
    expect(getContext(frontmatterContent(prefix))).toEqual({ enclosingQuote, shouldConvertFrontmatterWikilinksToMarkdown: true });
  });
});

describe('getNewNotePath', () => {
  let app: AppOriginal;

  beforeEach(() => {
    app = createApp();
  });

  it.each([
    ['a name, into the new-note folder', 'missing', 'folder', 'folder/missing.md'],
    ['a name, into the vault root', 'missing', '', 'missing.md'],
    ['a name that already ends with .md', 'missing.MD', '', 'missing.MD'],
    ['a name with another extension', 'missing.png', '', 'missing.png.md'],
    ['a path with a folder, from the vault root', 'sub/missing', 'folder', 'sub/missing.md'],
    ['a name with surrounding spaces', ' missing ', '', 'missing.md']
  ])('should place %s', (_name, linkPath, parentPath, expected) => {
    vi.spyOn(app.fileManager, 'getNewFileParent').mockReturnValue(app.vault.getFolderByPath(parentPath) ?? app.vault.getRoot());

    expect(getNewNotePath(app, linkPath, 'folder/source.md')).toBe(expected);
  });

  it.each([
    ['an empty path', '  '],
    ['a leading dot segment', './missing'],
    ['a parent segment', 'a/../missing']
  ])('should answer null for %s', (_name, linkPath) => {
    expect(getNewNotePath(app, linkPath, 'folder/source.md')).toBeNull();
  });
});

describe('LinkSuggestionPatchComponent', () => {
  let app: AppOriginal;
  let linkSuggest: FakeLinkSuggest;
  let transaction: ReturnType<typeof vi.fn<(tx: EditorTransaction, origin?: string) => void>>;
  let editor: Editor;
  let insertedText: string;
  let insertedOrigin: string;

  function load(settings = new PluginSettings(), suggests: readonly object[] = [{}, linkSuggest]): LinkSuggestionPatchComponent {
    castTo<EditorSuggestHolder>(app.workspace).editorSuggest = { suggests };
    const component = new LinkSuggestionPatchComponent({
      app,
      pluginSettingsComponent: strictProxy<PluginSettingsComponent>({ settings })
    });
    component.load();
    return component;
  }

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(generateMarkdownLink).mockReturnValue('[[./target with space]]');
    app = createApp();
    insertedText = '[[target with space]]';
    insertedOrigin = AUTOCOMPLETE;
    transaction = vi.fn<(tx: EditorTransaction, origin?: string) => void>();
    editor = castTo<Editor>({ ...editorReading(BODY_CONTENT), transaction });
    linkSuggest = {
      context: { editor, file: app.vault.getFileByPath('folder/source.md') },
      selectSuggestion(): void {
        this.context?.editor.transaction(insertion(insertedText, LINK_START_CH + insertedText.length), insertedOrigin);
      },
      suggestManager: {}
    };
  });

  it('should rewrite the link the suggester inserts, from the source note', () => {
    load();

    linkSuggest.selectSuggestion(null, null);

    expect(transaction).toHaveBeenCalledExactlyOnceWith(insertion('[[./target with space]]', LINK_START_CH + 23), AUTOCOMPLETE);
    expect(vi.mocked(generateMarkdownLink)).toHaveBeenCalledWith(expect.objectContaining({ sourcePathOrFile: 'folder/source.md' }));
  });

  it('should keep a link the suggester inserts into the frontmatter a wikilink', () => {
    editor = castTo<Editor>({ ...editorReading(frontmatterContent('a:')), transaction });
    linkSuggest.context = { editor, file: app.vault.getFileByPath('folder/source.md') };
    load();

    linkSuggest.selectSuggestion(null, null);

    expect(transaction).toHaveBeenCalledExactlyOnceWith(insertion('[[./target with space]]', LINK_START_CH + 23), AUTOCOMPLETE);
    expect(vi.mocked(generateMarkdownLink)).toHaveBeenCalledWith(expect.objectContaining({ linkStyle: LinkStyle.Wikilink }));
  });

  it('should leave the editor unpatched once the suggestion is chosen', () => {
    load();

    linkSuggest.selectSuggestion(null, null);

    expect(editor.transaction).toBe(transaction);
  });

  it('should leave a transaction of another origin untouched', () => {
    insertedOrigin = 'input';
    load();

    linkSuggest.selectSuggestion(null, null);

    expect(transaction).toHaveBeenCalledExactlyOnceWith(insertion('[[target with space]]', LINK_START_CH + 21), 'input');
  });

  it('should rewrite from the active view\'s file when the context names no file, as in a canvas text card', () => {
    linkSuggest.context = { editor, file: null };
    const canvasFile = castTo<TFileOriginal>({ path: 'folder/board.canvas' });
    vi.spyOn(app.workspace, 'getActiveViewOfType').mockReturnValue(castTo({ file: canvasFile }));
    load();

    linkSuggest.selectSuggestion(null, null);

    expect(transaction).toHaveBeenCalledExactlyOnceWith(insertion('[[./target with space]]', LINK_START_CH + 23), AUTOCOMPLETE);
    expect(vi.mocked(generateMarkdownLink)).toHaveBeenCalledWith(expect.objectContaining({ sourcePathOrFile: 'folder/board.canvas' }));
  });

  it('should only call through when neither the context nor the active view names a file', () => {
    linkSuggest.context = { editor, file: null };
    vi.spyOn(app.workspace, 'getActiveViewOfType').mockReturnValue(null);
    load();

    linkSuggest.selectSuggestion(null, null);

    expect(transaction).toHaveBeenCalledExactlyOnceWith(insertion('[[target with space]]', LINK_START_CH + 21), AUTOCOMPLETE);
    expect(vi.mocked(generateMarkdownLink)).not.toHaveBeenCalled();
  });

  it('should only call through when the suggester has no context', () => {
    const selectSuggestion = vi.fn();
    linkSuggest.selectSuggestion = selectSuggestion;
    load();
    linkSuggest.context = null;

    linkSuggest.selectSuggestion('value', 'evt');

    expect(selectSuggestion).toHaveBeenCalledExactlyOnceWith('value', 'evt');
  });

  it('should patch nothing when no suggester is the link suggester', () => {
    const original = linkSuggest.selectSuggestion;

    load(new PluginSettings(), [{}]);

    expect(linkSuggest.selectSuggestion).toBe(original);
  });

  it('should restore the suggester on unload', () => {
    const original = linkSuggest.selectSuggestion;
    const component = load();

    component.unload();

    expect(linkSuggest.selectSuggestion).toBe(original);
  });
});
