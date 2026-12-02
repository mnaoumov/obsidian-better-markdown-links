/**
 * @file
 *
 * Integration suite for `shouldResolveLinksStrictly` against a real Obsidian. With it on, a link resolves only
 * relative to the note holding it or as an exact vault path, never to a same-named note in another folder:
 * - `getFirstLinkpathDest`, which every caller asking where a link leads goes through,
 * - the resolved and unresolved link tables backlinks and the graph read, rebuilt when the setting changes.
 *
 * With `shouldResolveUniqueNamesWhenStrict` on as well, a bare name one file in the vault has resolves too, goes
 * unresolved while a second file has that name, and is followed by a rename and rewritten by a conversion.
 *
 * With it off again, core's vault-wide name match comes back, so the patch stands aside entirely.
 *
 * It is named `*.desktop.integration.test.ts` so it runs only in the desktop integration project.
 */

import type {
  MarkdownView,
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
import { LinkStyleMode } from '../settings/link-style-mode.ts';

/**
 * What the scenario observed, one entry per setting state.
 */
interface ObservedResolution {
  readonly firstDestinations: Record<string, null | string>;
  readonly resolvedLinks: string[];
  readonly unresolvedLinks: string[];
}

interface ScenarioResult {
  readonly ambiguous: ObservedResolution;
  readonly convertedContent: string;
  readonly off: ObservedResolution;
  readonly offAgain: ObservedResolution;
  readonly on: ObservedResolution;
  readonly renamedContent: string;
  readonly unique: ObservedResolution;
}

/**
 * The (otherwise protected) settings component exposed for the test, letting it change settings the
 * same way the plugin's own settings UI does.
 */
interface TestableSettingsComponent {
  readonly editAndSave: (settingsEditor: (settings: PluginSettings) => Promise<void> | void) => Promise<void>;
  readonly settings: PluginSettings;
}

/**
 * The plugin's settings tab, exposing its settings component.
 */
interface TestableSettingsTab extends SettingTab {
  readonly pluginSettingsComponent: TestableSettingsComponent;
}

const PLUGIN_ID = 'better-markdown-links';

describe('strict relative link resolution (Desktop)', () => {
  it('should resolve only relative to the note or as a vault path while the setting is on', async () => {
    const result = await runScenario();

    expect(result.off).toEqual({
      firstDestinations: {
        'issues': 'strict-links/a/issues.md',
        'only-in-b': 'strict-links/b/only-in-b.md',
        'strict-links-root': 'strict-links-root.md'
      },
      resolvedLinks: ['strict-links-root.md', 'strict-links/a/issues.md', 'strict-links/b/only-in-b.md'],
      unresolvedLinks: []
    });

    expect(result.on).toEqual({
      firstDestinations: {
        'issues': 'strict-links/a/issues.md',
        'only-in-b': null,
        'strict-links-root': 'strict-links-root.md'
      },
      resolvedLinks: ['strict-links-root.md', 'strict-links/a/issues.md'],
      unresolvedLinks: ['only-in-b']
    });

    expect(result.offAgain).toEqual(result.off);

    expect(result.unique).toEqual(result.off);
    expect(result.ambiguous).toEqual(result.on);
    expect(result.renamedContent).toContain('renamed');
    expect(result.renamedContent).not.toContain('only-in-b');
    expect(result.convertedContent).toBe('[[./issues]]\n\n[[../b/renamed]]\n\n[[../../strict-links-root]]');
  });
});

/**
 * Builds the notes, then reads how the source note's links resolve with the setting off, on, and off again, and
 * then with unique names resolved too.
 *
 * @returns What each state resolved to.
 */
async function runScenario(): Promise<ScenarioResult> {
  return evalInObsidian({
    async callback({ app, linkConversionMode, linkStyleMode, obsidianModule, pluginId }): Promise<ScenarioResult> {
      const SETTLE_TIMEOUT_IN_MILLISECONDS = 5000;
      const SETTLE_POLL_INTERVAL_IN_MILLISECONDS = 100;
      const DUPLICATE_PATH = 'strict-links/c/only-in-b.md';
      const UNIQUE_PATH = 'strict-links/b/only-in-b.md';
      const RENAMED_PATH = 'strict-links/b/renamed.md';
      const SOURCE_PATH = 'strict-links/a/source.md';
      const LINK_PATHS = ['issues', 'only-in-b', 'strict-links-root'];
      const TARGET_FILES: Record<string, string> = {
        'strict-links-root.md': 'Root\n',
        'strict-links/a/issues.md': 'A issues\n',
        'strict-links/b/issues.md': 'B issues\n',
        'strict-links/b/only-in-b.md': 'Only in B\n'
      };
      const SOURCE_CONTENT = LINK_PATHS.map((linkPath) => `[[${linkPath}]]`).join('\n\n');

      const settingTab = app.setting.pluginTabs.find((tab) => tab.id === pluginId);
      if (!settingTab) {
        throw new Error(`Settings tab not found for plugin: ${pluginId}`);
      }

      const { pluginSettingsComponent } = settingTab as TestableSettingsTab;

      const { linkConversionMode: originalLinkConversionMode, linkStyleMode: originalLinkStyleMode } = pluginSettingsComponent.settings;
      const shouldAlwaysUpdateLinks = app.vault.getConfig('alwaysUpdateLinks');

      await setStrict(false);

      for (const path of [DUPLICATE_PATH, RENAMED_PATH]) {
        const existing = app.vault.getAbstractFileByPath(path);
        if (existing) {
          await app.fileManager.trashFile(existing);
        }
      }

      for (const folderPath of ['strict-links/a', 'strict-links/b', 'strict-links/c']) {
        if (!app.vault.getAbstractFileByPath(folderPath)) {
          await app.vault.createFolder(folderPath);
        }
      }

      // The source note last, so every link in it has its target in place when it is first resolved.
      for (const [path, content] of [...Object.entries(TARGET_FILES), [SOURCE_PATH, SOURCE_CONTENT]] as const) {
        const existing = app.vault.getAbstractFileByPath(path);
        if (existing) {
          await app.fileManager.trashFile(existing);
        }

        await app.vault.create(path, content);
      }

      try {
        const off = await observe(['strict-links-root.md', 'strict-links/a/issues.md', 'strict-links/b/only-in-b.md']);
        await setStrict(true);
        const on = await observe(['strict-links-root.md', 'strict-links/a/issues.md']);
        await setStrict(false);
        const offAgain = await observe(['strict-links-root.md', 'strict-links/a/issues.md', 'strict-links/b/only-in-b.md']);

        await setStrict(true, true);
        const unique = await observe(['strict-links-root.md', 'strict-links/a/issues.md', 'strict-links/b/only-in-b.md']);
        const duplicateFile = await app.vault.create(DUPLICATE_PATH, 'Duplicate\n');
        const ambiguous = await observe(['strict-links-root.md', 'strict-links/a/issues.md']);
        await app.fileManager.trashFile(duplicateFile);
        await observe(['strict-links-root.md', 'strict-links/a/issues.md', 'strict-links/b/only-in-b.md']);

        const renamedContent = await renameUniqueFile();
        const convertedContent = await convertBareNames();
        return { ambiguous, convertedContent, off, offAgain, on, renamedContent, unique };
      } finally {
        await setStrict(false);
        // The vault is shared with the other suites, which expect their own settings.
        await pluginSettingsComponent.editAndSave((settings) => {
          settings.linkConversionMode = originalLinkConversionMode;
          settings.linkStyleMode = originalLinkStyleMode;
        });
        app.vault.setConfig('alwaysUpdateLinks', shouldAlwaysUpdateLinks);
      }

      // Renames the target of the unique name, and returns what the note linking to it holds afterwards.
      async function renameUniqueFile(): Promise<string> {
        app.vault.setConfig('alwaysUpdateLinks', true);
        await app.fileManager.renameFile(getFile(UNIQUE_PATH), RENAMED_PATH);
        return await waitForSourceContent('renamed');
      }

      // Writes the links as bare names again, then converts their paths.
      async function convertBareNames(): Promise<string> {
        const sourceFile = getFile(SOURCE_PATH);
        await app.vault.modify(sourceFile, '[[issues]]\n\n[[renamed]]\n\n[[strict-links-root]]');
        await app.workspace.getLeaf(false).openFile(sourceFile);
        await waitUntil(() => getActiveView()?.file === sourceFile && getActiveView()?.editor.getValue() === '[[issues]]\n\n[[renamed]]\n\n[[strict-links-root]]');
        await observe(['strict-links-root.md', 'strict-links/a/issues.md', RENAMED_PATH]);

        app.commands.executeCommandById(`${pluginId}:convert-link-paths-to-relative-in-current-file`);
        return await waitForSourceContent('../../strict-links-root');
      }

      function getFile(path: string): TFile {
        const file = app.vault.getFileByPath(path);
        if (!file) {
          throw new Error(`File not found: ${path}`);
        }

        return file;
      }

      async function waitForSourceContent(text: string): Promise<string> {
        let content = '';
        await waitUntil(async () => {
          content = await app.vault.adapter.read(SOURCE_PATH);
          return content.includes(text);
        });
        return content;
      }

      function getActiveView(): MarkdownView | null {
        return app.workspace.getActiveViewOfType(obsidianModule.MarkdownView);
      }

      // Returns once the condition holds or the wait times out; the assertions on what was read tell which.
      async function waitUntil(checkCondition: () => boolean | Promise<boolean>): Promise<void> {
        const start = performance.now();
        while (performance.now() - start < SETTLE_TIMEOUT_IN_MILLISECONDS && !await checkCondition()) {
          await sleep(SETTLE_POLL_INTERVAL_IN_MILLISECONDS);
        }
      }

      async function setStrict(isStrict: boolean, shouldResolveUniqueNames = false): Promise<void> {
        await pluginSettingsComponent.editAndSave((settings) => {
          settings.linkConversionMode = linkConversionMode;
          settings.linkStyleMode = linkStyleMode;
          settings.shouldResolveLinksStrictly = isStrict;
          settings.shouldResolveUniqueNamesWhenStrict = shouldResolveUniqueNames;
          settings.shouldUseLeadingDotForRelativePaths = true;
        });
      }

      // Waits until the source note's resolved links are the expected ones, then reads everything once.
      async function observe(expectedResolvedLinks: string[]): Promise<ObservedResolution> {
        const start = performance.now();
        while (performance.now() - start < SETTLE_TIMEOUT_IN_MILLISECONDS) {
          if (JSON.stringify(readResolvedLinks()) === JSON.stringify(expectedResolvedLinks)) {
            break;
          }

          await sleep(SETTLE_POLL_INTERVAL_IN_MILLISECONDS);
        }

        const firstDestinations: Record<string, null | string> = {};
        for (const linkPath of LINK_PATHS) {
          firstDestinations[linkPath] = app.metadataCache.getFirstLinkpathDest(linkPath, SOURCE_PATH)?.path ?? null;
        }

        return {
          firstDestinations,
          resolvedLinks: readResolvedLinks(),
          unresolvedLinks: Object.keys(app.metadataCache.unresolvedLinks[SOURCE_PATH] ?? {}).sort()
        };
      }

      function readResolvedLinks(): string[] {
        return Object.keys(app.metadataCache.resolvedLinks[SOURCE_PATH] ?? {}).sort();
      }
    },
    input: {
      linkConversionMode: LinkConversionMode.OnExplicitCommand,
      linkStyleMode: LinkStyleMode.PreserveExisting,
      pluginId: PLUGIN_ID
    },
    vaultPath: getTemporaryVault().path
  });
}
