/**
 * @file
 *
 * Records the README's hero film: a note holding links the way Obsidian writes them, the
 * `Convert links in current file` command run from the palette, the links rewritten in place, and then a
 * new link picked from the `[[` autocomplete, which comes out in the same form.
 *
 * It writes PNG frames and a manifest into `demo-films/convert-links/` through `startFilm()`, and
 * `npm run capture:films` then encodes them into `images/films/` with `encode-demo-films`. The frames are
 * ignored by git; the GIF, the MP4 and the poster are committed.
 *
 * **The film ends on the frame it began with**, so the GIF does not jump when it repeats: the last step
 * puts the note's text back and shoots again. `encode-demo-films --loop=fail` refuses the film otherwise.
 *
 * **Every key is a trusted `pressKey`**: the film shows the palette and the autocomplete reacting to
 * typing, and assigning `input.value` would film a state the input pipeline never produced.
 *
 * Every frame is SOURCE mode, because the link spelling this plugin changes is invisible in reading view.
 *
 * Excluded from `npm run test:integration` by its file name, and routed by file to the
 * `capture-films:desktop` project in `scripts/vitest-config.ts`.
 */

import type { MarkdownView } from 'obsidian';

import { startFilm } from '@mnaoumov/obsidian-dev-toolkit/demo-films/film-recorder';
import { join } from 'node:path';
import process from 'node:process';
import {
  applyObsidianTheme,
  captureObsidianScreenshot,
  evalInObsidian,
  pollInObsidian,
  readPngDimensions
} from 'obsidian-integration-testing';
import { getTemporaryVault } from 'obsidian-integration-testing/vitest-global-setup-plugin';
import {
  beforeAll,
  describe,
  expect,
  it
} from 'vitest';

/**
 * The README film shape: 1200x720 CSS pixels, shown at width 600.
 */
const WIDTH_IN_PIXELS = 1200;
const HEIGHT_IN_PIXELS = 720;

const FILMS_DIRECTORY = join(process.cwd(), 'demo-films');
const FILM_NAME = 'convert-links';

const NOTE_PATH = 'Book/Reading list.md';

/**
 * Every link is written the way Obsidian itself writes it with relative Markdown links: percent-escaped
 * spaces, no leading `./`, and a wikilink. The last line is where the autocomplete link lands.
 */
const NOTE_CONTENT = '# Reading list\n\n'
  + '- [first chapter](Notes%20with%20spaces/first%20chapter.md)\n'
  + '- [second chapter](Second%20chapter.md)\n'
  + '- [[Second chapter|the one after that]]\n'
  + '\nNext: ';

const CONVERTED_MARKER = '(<./Notes with spaces/first chapter.md>)';
const AUTOCOMPLETE_LINK = '[Third chapter](<./Third chapter.md>)';

const PROMPT_SELECTOR = '.prompt';
const SELECTED_ROW_SELECTOR = '.suggestion-item.is-selected';
const EDITOR_SUGGEST_SELECTOR = '.suggestion-container';

/**
 * The button that turns down the companion-plugin suggestion. The label comes from the shared library's
 * own translations, so it is quoted here rather than constructed.
 */
const SUGGESTION_DECLINE_LABEL = 'Not now';

/**
 * The `aria-label` on the close button of a notice that requires an explicit close.
 */
const SUGGESTION_CLOSE_ARIA_LABEL = 'Close';

/**
 * A render settle: a poll can say the state behind a frame has arrived, never that its pixels have.
 */
const SETTLE_DELAY_IN_MILLISECONDS = 900;

const WAIT_TIMEOUT_IN_MILLISECONDS = 60_000;

beforeAll(async () => {
  const vault = getTemporaryVault();

  vault.populate({
    'Book/Notes with spaces/first chapter.md': '# First chapter\n',
    'Book/Second chapter.md': '# Second chapter\n',
    'Book/Third chapter.md': '# Third chapter\n',
    [NOTE_PATH]: NOTE_CONTENT
  });
  await vault.syncToDevice();

  await applyObsidianTheme({ theme: 'dark', vaultPath: vaultPath() });

  await pollInObsidian({
    poll({ app }): boolean {
      return app.vault.getFileByPath('Book/Third chapter.md') !== null;
    },
    start({ app }): void {
      // The note and the palette are the subject, so both sidebars give the frame to them.
      app.workspace.leftSplit.collapse();
      app.workspace.rightSplit.collapse();

      // The plugin follows the vault's link settings. Relative Markdown links are where the percent-escapes
      // and the missing `./` show, and they are what the converted links come out as.
      app.vault.setConfig('useMarkdownLinks', true);
      app.vault.setConfig('newLinkFormat', 'relative');
      app.vault.setConfig('showInlineTitle', false);
      app.updateInlineTitleDisplay();
    },
    timeoutInMilliseconds: WAIT_TIMEOUT_IN_MILLISECONDS,
    timeoutMessage: 'the staged vault never became readable',
    until: (isPresent: boolean): boolean => isPresent,
    vaultPath: vaultPath()
  });

  await declineCompanionPluginSuggestion();
});

describe('desktop demo film', () => {
  it('convert-links - convert a note, then add a link', async () => {
    await resetNote();
    const firstStatusBarText = await readStatusBarText();

    const film = await startFilm({ filmsFolder: FILMS_DIRECTORY, name: FILM_NAME, theme: 'dark' });

    await film.shot(await shoot(), { caption: 'Links as Obsidian writes them', hold: 2 });

    await openPalette();
    await typeKeys('convert links in cur');
    await waitForSelectedRow('Convert links in current file');
    await film.shot(await shoot(), { caption: 'Run Convert links in current file', hold: 1.2 });

    await pressEnterAndWaitForNote((value: string): boolean => value.includes(CONVERTED_MARKER));
    await film.shot(await shoot(), { caption: 'Readable paths, angle brackets, an explicit ./', hold: 2.2 });

    await focusEndOfNote();
    await typeKeys('[[thi');
    await waitForEditorSuggestion('Third chapter');
    await film.shot(await shoot(), { caption: 'Type [[ as usual', hold: 1.2 });

    await pressEnterAndWaitForNote((value: string): boolean => value.includes(AUTOCOMPLETE_LINK));
    await film.shot(await shoot(), { caption: 'New links come out the same way', hold: 2 });

    await resetNote();
    // The word count in the status bar is debounced, so it lags the text: wait until it is the first frame's.
    await waitForStatusBarText(firstStatusBarText);
    await film.shot(await shoot(), { caption: 'Links as Obsidian writes them', hold: 0.5 });

    const manifest = await film.finish();
    expect(manifest.frames).toHaveLength(6);
  });
});

/**
 * Dismisses the companion-plugin suggestion, so it is not in the frames: `Not now` records the decline,
 * and the close button takes the notice off screen.
 */
async function declineCompanionPluginSuggestion(): Promise<void> {
  await evalInObsidian({
    async callback({ closeLabel, declineLabel, lib: { clickElement, moveMouse, waitUntil } }) {
      const NOTICE_TIMEOUT_IN_MILLISECONDS = 10_000;

      await waitUntil({
        message: 'the suggestion notice to appear',
        predicate: () => Boolean(findNoticeButton(declineLabel, null)),
        timeoutInMilliseconds: NOTICE_TIMEOUT_IN_MILLISECONDS
      });

      const declineButton = findNoticeButton(declineLabel, null);
      if (declineButton) {
        await clickElement({ element: declineButton });
      }

      const closeButton = findNoticeButton(null, closeLabel);
      if (closeButton) {
        await clickElement({ element: closeButton });
      }

      await waitUntil({
        message: 'the suggestion notice to close',
        predicate: () => !findNoticeButton(declineLabel, null),
        timeoutInMilliseconds: NOTICE_TIMEOUT_IN_MILLISECONDS
      });

      // Park the pointer where it hovers nothing that paints.
      const EMPTY_AREA_HEIGHT_FRACTION = 0.9;
      await moveMouse({ x: Math.round(window.innerWidth / 2), y: Math.round(window.innerHeight * EMPTY_AREA_HEIGHT_FRACTION) });

      function findNoticeButton(text: null | string, ariaLabel: null | string): HTMLElement | null {
        const button = [...document.querySelectorAll('.notice button')].find((candidate) =>
          (text === null || candidate.textContent === text)
          && (ariaLabel === null || candidate.getAttribute('aria-label') === ariaLabel)
        );

        return button instanceof HTMLElement ? button : null;
      }
    },
    input: { closeLabel: SUGGESTION_CLOSE_ARIA_LABEL, declineLabel: SUGGESTION_DECLINE_LABEL },
    vaultPath: vaultPath()
  });
}

/**
 * Puts the caret at the end of the note, after `Next: `.
 */
async function focusEndOfNote(): Promise<void> {
  await evalInObsidian({
    callback({ app }): void {
      const editor = app.workspace.activeEditor?.editor;
      if (!editor) {
        throw new Error('The staged note has no editor.');
      }

      const lastLine = editor.lastLine();
      editor.setCursor({ ch: editor.getLine(lastLine).length, line: lastLine });
      editor.focus();
    },
    vaultPath: vaultPath()
  });
  await settle();
}

async function openPalette(): Promise<void> {
  await pollInObsidian({
    input: { promptSelector: PROMPT_SELECTOR },
    poll({ promptSelector }): boolean {
      return document.querySelector(promptSelector) !== null;
    },
    start({ app }): void {
      app.commands.executeCommandById('command-palette:open');
    },
    timeoutInMilliseconds: WAIT_TIMEOUT_IN_MILLISECONDS,
    timeoutMessage: 'the command palette never opened',
    until: (isOpen: boolean): boolean => isOpen,
    vaultPath: vaultPath()
  });
  await settle();
}

/**
 * Presses `Enter`, and waits until no palette or suggestion is open and the note's text passes the check.
 *
 * @param isExpected - Whether a given reading of the note is the one being waited for.
 */
async function pressEnterAndWaitForNote(isExpected: (value: string) => boolean): Promise<void> {
  await evalInObsidian({
    async callback({ lib: { pressKey } }): Promise<void> {
      await pressKey({ key: 'Enter' });
    },
    vaultPath: vaultPath()
  });

  await pollInObsidian({
    input: { editorSuggestSelector: EDITOR_SUGGEST_SELECTOR, promptSelector: PROMPT_SELECTOR },
    poll({ app, editorSuggestSelector, promptSelector }): string {
      return document.querySelector(promptSelector) || document.querySelector(editorSuggestSelector) ? '' : app.workspace.activeEditor?.editor?.getValue() ?? '';
    },
    timeoutInMilliseconds: WAIT_TIMEOUT_IN_MILLISECONDS,
    timeoutMessage: 'the note never showed the expected links',
    until: isExpected,
    vaultPath: vaultPath()
  });
  await settle();
}

/**
 * Reads the status bar's text once the word count has caught up with the note.
 *
 * @returns The status bar's text.
 */
async function readStatusBarText(): Promise<string> {
  const STATUS_BAR_SETTLE_DELAY_IN_MILLISECONDS = 3000;
  return await evalInObsidian({
    async callback({ statusBarSettleDelayInMilliseconds }): Promise<string> {
      await sleep(statusBarSettleDelayInMilliseconds);
      return document.querySelector('.status-bar')?.textContent ?? '';
    },
    input: { statusBarSettleDelayInMilliseconds: STATUS_BAR_SETTLE_DELAY_IN_MILLISECONDS },
    vaultPath: vaultPath()
  });
}

/**
 * Puts the staged note's text back on disk and opens it in a fresh tab in source mode.
 *
 * The text is written to the file rather than set in the editor, and the note is opened anew, because the
 * status bar's word count is computed when a note opens and lags an editor edit. A fresh tab, with the
 * others closed, also leaves no lit back arrow in the view header, so the last frame equals the first.
 */
async function resetNote(): Promise<void> {
  await pollInObsidian({
    input: { noteContent: NOTE_CONTENT, notePath: NOTE_PATH },
    poll({ app }): string {
      return app.workspace.activeEditor?.editor?.getValue() ?? '';
    },
    async start({ app, noteContent, notePath }): Promise<void> {
      const note = app.vault.getFileByPath(notePath);
      if (!note) {
        throw new Error('The staged note is missing.');
      }

      // Close the old tabs first: closing one saves its editor, which must not land after the write below.
      const oldLeaves = app.workspace.getLeavesOfType('markdown');
      const leaf = app.workspace.getLeaf('tab');
      for (const oldLeaf of oldLeaves) {
        // A markdown leaf's view is a `MarkdownView`, whose class the closure cannot import.
        await (oldLeaf.view as MarkdownView).save();
        oldLeaf.detach();
      }

      await app.vault.modify(note, noteContent);

      // `source: true` forces raw Markdown, which is where the link spelling is visible at all.
      await leaf.setViewState({
        active: true,
        state: { file: notePath, mode: 'source', source: true },
        type: 'markdown'
      });

      const editor = app.workspace.activeEditor?.editor;
      if (!editor) {
        throw new Error('The staged note has no editor.');
      }

      editor.setCursor({ ch: 0, line: 0 });
      editor.blur();
    },
    timeoutInMilliseconds: WAIT_TIMEOUT_IN_MILLISECONDS,
    timeoutMessage: 'the staged note never showed its text',
    until: (value: string): boolean => value === NOTE_CONTENT,
    vaultPath: vaultPath()
  });

  await settle();
}

async function settle(): Promise<void> {
  await evalInObsidian({
    async callback({ settleDelayInMilliseconds }): Promise<void> {
      await sleep(settleDelayInMilliseconds);
    },
    input: { settleDelayInMilliseconds: SETTLE_DELAY_IN_MILLISECONDS },
    vaultPath: vaultPath()
  });
}

async function shoot(): Promise<Uint8Array> {
  const bytes = await captureObsidianScreenshot({
    heightInPixels: HEIGHT_IN_PIXELS,
    vaultPath: vaultPath(),
    widthInPixels: WIDTH_IN_PIXELS
  });

  expect(readPngDimensions(bytes)).toStrictEqual({
    heightInPixels: HEIGHT_IN_PIXELS,
    widthInPixels: WIDTH_IN_PIXELS
  });

  return bytes;
}

/**
 * Presses the text into the focused field, one trusted key at a time.
 *
 * @param text - What to type.
 */
async function typeKeys(text: string): Promise<void> {
  await evalInObsidian({
    async callback({ lib: { pressKey }, text: keys }): Promise<void> {
      // Sequential on purpose: keystrokes are ordered, and pressing them in parallel would race the field.
      for (const character of keys) {
        await pressKey({ key: character });
      }
    },
    input: { text },
    vaultPath: vaultPath()
  });
}

function vaultPath(): string {
  return getTemporaryVault().path;
}

/**
 * Waits until the `[[` autocomplete highlights a row with the given text.
 *
 * @param expectedRow - The text the highlighted row must carry.
 */
async function waitForEditorSuggestion(expectedRow: string): Promise<void> {
  await pollInObsidian({
    input: { editorSuggestSelector: EDITOR_SUGGEST_SELECTOR, selectedRowSelector: SELECTED_ROW_SELECTOR },
    poll({ editorSuggestSelector, selectedRowSelector }): string {
      return document.querySelector(`${editorSuggestSelector} ${selectedRowSelector}`)?.textContent ?? '';
    },
    timeoutInMilliseconds: WAIT_TIMEOUT_IN_MILLISECONDS,
    timeoutMessage: `the autocomplete never highlighted ${expectedRow}`,
    until: (row: string): boolean => row.includes(expectedRow),
    vaultPath: vaultPath()
  });
  await settle();
}

/**
 * Waits until the palette highlights a row with the given text.
 *
 * @param expectedRow - The text the highlighted row must carry.
 */
async function waitForSelectedRow(expectedRow: string): Promise<void> {
  await pollInObsidian({
    input: { promptSelector: PROMPT_SELECTOR, selectedRowSelector: SELECTED_ROW_SELECTOR },
    poll({ promptSelector, selectedRowSelector }): string {
      return document.querySelector(`${promptSelector} ${selectedRowSelector}`)?.textContent ?? '';
    },
    timeoutInMilliseconds: WAIT_TIMEOUT_IN_MILLISECONDS,
    timeoutMessage: `the palette never highlighted ${expectedRow}`,
    until: (row: string): boolean => row.includes(expectedRow),
    vaultPath: vaultPath()
  });
  await settle();
}

/**
 * Waits until the status bar shows the given text.
 *
 * @param expectedText - The status bar text to wait for.
 */
async function waitForStatusBarText(expectedText: string): Promise<void> {
  await pollInObsidian({
    poll(): string {
      return document.querySelector('.status-bar')?.textContent ?? '';
    },
    timeoutInMilliseconds: WAIT_TIMEOUT_IN_MILLISECONDS,
    timeoutMessage: `the status bar never showed ${expectedText}`,
    until: (text: string): boolean => text === expectedText,
    vaultPath: vaultPath()
  });
  await settle();
}
