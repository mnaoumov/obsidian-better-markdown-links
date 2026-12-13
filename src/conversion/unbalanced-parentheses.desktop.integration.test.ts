/**
 * @file
 *
 * Integration suite for issue #49: converting a link to a file whose name holds an UNBALANCED parenthesis
 * (`x (a.md`, `x b).md`) must keep it a link. Without angle brackets, CommonMark lets a destination hold
 * parentheses only when they balance, so such a link is written with a backslash escape (`x%20\(a.md`).
 * The conversion used to drop that escape, which left one link out of the metadata cache altogether and
 * cut the other short at its `)`. It drives a real Obsidian instance with the reporter's settings
 * (Markdown links, relative link format, no angle brackets, the leading dot, conversion on every
 * modification), modifies the note through the vault, and asserts on what Obsidian itself makes of the
 * result:
 * - the escapes survive the conversion, and the link that lacked the leading dot gains it,
 * - Obsidian's own parser still sees both links, and each resolves to its note.
 *
 * It is named `*.desktop.integration.test.ts` so it runs only in the desktop integration project.
 */

import type {
  SettingTab,
  TFile
} from 'obsidian';

import { evalInObsidian } from 'obsidian-integration-testing';
import { getTemporaryVault } from 'obsidian-integration-testing/vitest-global-setup-plugin';
import {
  describe,
  expect,
  it
} from 'vitest';

import type { PluginSettings } from '../settings/plugin-settings.ts';

import { LinkConversionMode } from '../settings/link-conversion-mode.ts';

/**
 * One link as Obsidian's metadata cache parsed it, with the path of the file it resolves to.
 */
interface ScenarioLink {
  readonly link: string;
  readonly resolvedPath: null | string;
}

/**
 * What the scenario observed after the conversion settled.
 */
interface ScenarioResult {
  readonly content: string;
  readonly links: readonly ScenarioLink[];
}

/**
 * The (otherwise protected) settings component exposed for the test, letting it change settings the
 * same way the plugin's own settings UI does.
 */
interface TestableSettingsComponent {
  readonly editAndSave: (settingsEditor: (settings: PluginSettings) => Promise<void> | void) => Promise<void>;
}

/**
 * The plugin's settings tab, exposing its settings component.
 */
interface TestableSettingsTab extends SettingTab {
  readonly pluginSettingsComponent: TestableSettingsComponent;
}

const PLUGIN_ID = 'better-markdown-links';
const FOLDER_PATH = 'unbalanced-parentheses';
const SOURCE_PATH = `${FOLDER_PATH}/links.md`;
const OPEN_PARENTHESIS_NOTE_PATH = `${FOLDER_PATH}/note (a.md`;
const CLOSE_PARENTHESIS_NOTE_PATH = `${FOLDER_PATH}/note b).md`;

// The reporter's links: B2 already in the plugin's form, A2 still without the leading dot.
const UNCONVERTED_CONTENT = String.raw`- [B2](./note%20b\).md)
- [A2](note%20\(a.md)
`;

// A2 gains the leading dot once the conversion has run.
const CONVERTED_MARKER = '[A2](./';

describe('links to files with unbalanced parentheses (Desktop)', () => {
  it('should keep the parenthesis escapes when converting links', async () => {
    const result = await runScenario();

    expect(result.content).toContain(String.raw`- [B2](./note%20b\).md)`);
    expect(result.content).toContain(String.raw`- [A2](./note%20\(a.md)`);
    expect(result.links).toEqual([
      { link: './note b).md', resolvedPath: CLOSE_PARENTHESIS_NOTE_PATH },
      { link: './note (a.md', resolvedPath: OPEN_PARENTHESIS_NOTE_PATH }
    ]);
  });
});

/**
 * Applies the reporter's settings, creates the two target notes and the source note, appends a line to
 * the source note through the vault (a modification, which the mode converts on), waits for the
 * conversion and the metadata cache to settle, and returns the on-disk content with the links Obsidian
 * parsed from it.
 *
 * @returns What the scenario observed.
 */
async function runScenario(): Promise<ScenarioResult> {
  return evalInObsidian({
    async callback({
      app,
      closeParenthesisNotePath,
      convertedMarker,
      folderPath,
      lib: { useVaultConfig },
      mode,
      openParenthesisNotePath,
      pluginId,
      sourcePath,
      unconvertedContent
    }): Promise<ScenarioResult> {
      const SETTLE_TIMEOUT_IN_MILLISECONDS = 5000;
      const SETTLE_POLL_INTERVAL_IN_MILLISECONDS = 100;

      await useVaultConfig({ values: { newLinkFormat: 'relative', useMarkdownLinks: true } });

      const settingTab = app.setting.pluginTabs.find((tab) => tab.id === pluginId);
      if (!settingTab) {
        throw new Error(`Settings tab not found for plugin: ${pluginId}`);
      }

      await (settingTab as TestableSettingsTab).pluginSettingsComponent.editAndSave((settings) => {
        settings.linkConversionMode = mode;
        settings.shouldUseAngleBrackets = false;
        settings.shouldUseLeadingDotForRelativePaths = true;
      });

      const existingFolder = app.vault.getAbstractFileByPath(folderPath);
      if (existingFolder) {
        await app.fileManager.trashFile(existingFolder);
      }

      await app.vault.createFolder(folderPath);
      await app.vault.create(openParenthesisNotePath, '');
      await app.vault.create(closeParenthesisNotePath, '');
      const sourceFile = await app.vault.create(sourcePath, unconvertedContent);

      await app.vault.process(sourceFile, (content) => `${content}\nAppended line.\n`);

      const content = await waitForConvertedContent(sourceFile);
      const cache = await waitForCacheOf(content, sourceFile);

      return {
        content,
        links: (cache?.links ?? []).map((linkCache) => ({
          link: linkCache.link,
          resolvedPath: app.metadataCache.getFirstLinkpathDest(linkCache.link, sourcePath)?.path ?? null
        }))
      };

      // Returns as soon as the links are converted; otherwise returns the on-disk content after the timeout.
      async function waitForConvertedContent(file: TFile): Promise<string> {
        const start = performance.now();
        let fileContent = await app.vault.read(file);
        while (performance.now() - start < SETTLE_TIMEOUT_IN_MILLISECONDS) {
          fileContent = await app.vault.read(file);
          if (fileContent.includes(convertedMarker)) {
            return fileContent;
          }

          await sleep(SETTLE_POLL_INTERVAL_IN_MILLISECONDS);
        }

        return fileContent;
      }

      // Returns the metadata cache once it describes `fileContent`, so its links are the parse of the converted text.
      async function waitForCacheOf(fileContent: string, file: TFile): Promise<null | ReturnType<typeof app.metadataCache.getFileCache>> {
        const start = performance.now();
        while (performance.now() - start < SETTLE_TIMEOUT_IN_MILLISECONDS) {
          const fileCache = app.metadataCache.getFileCache(file);
          const lastSection = fileCache?.sections?.at(-1);
          if (lastSection?.position.end.offset === fileContent.trimEnd().length) {
            return fileCache;
          }

          await sleep(SETTLE_POLL_INTERVAL_IN_MILLISECONDS);
        }

        return app.metadataCache.getFileCache(file);
      }
    },
    input: {
      closeParenthesisNotePath: CLOSE_PARENTHESIS_NOTE_PATH,
      convertedMarker: CONVERTED_MARKER,
      folderPath: FOLDER_PATH,
      mode: LinkConversionMode.OnEveryModification,
      openParenthesisNotePath: OPEN_PARENTHESIS_NOTE_PATH,
      pluginId: PLUGIN_ID,
      sourcePath: SOURCE_PATH,
      unconvertedContent: UNCONVERTED_CONTENT
    },
    vaultPath: getTemporaryVault().path
  });
}
