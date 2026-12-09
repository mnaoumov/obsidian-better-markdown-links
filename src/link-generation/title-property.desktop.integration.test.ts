/**
 * @file
 *
 * Integration suite for the `titleProperty` setting: the property whose value becomes the default text of a NEW link
 * to a note. It drives a real Obsidian instance and asserts:
 * - a link Obsidian generates through `app.fileManager.generateMarkdownLink` carries the property's value, as a
 *   wikilink alias and as a markdown link's text, and an empty setting turns that off,
 * - converting a note leaves an existing alias-less wikilink to that note exactly as written, while another link in
 *   the same note is converted, which proves the conversion ran.
 *
 * It is named `*.desktop.integration.test.ts` so it runs only in the desktop integration project.
 */

import type {
  SettingTab,
  TFile
} from 'obsidian';

import { evalInObsidian } from 'obsidian-integration-testing';
import {
  describe,
  expect,
  it
} from 'vitest';

import type { PluginSettings } from '../settings/plugin-settings.ts';

import { LinkStyleMode } from '../settings/link-style-mode.ts';

interface GenerationResult {
  readonly markdownLink: string;
  readonly markdownLinkWithoutProperty: string;
  readonly wikilink: string;
  readonly wikilinkWithoutProperty: string;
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
const SOURCE_PATH = 'title-property-source.md';
const TARGET_PATH = 'title-property-target.md';
const OTHER_PATH = 'title property other.md';
const TITLE = 'The Target Title';

describe('the title property (Desktop)', () => {
  it('should give a generated link the title property value, and nothing once the setting is empty', async () => {
    const result = await evalInObsidian({
      async callback({ app, pluginId, sourcePath, targetPath, title }): Promise<GenerationResult> {
        const settingsComponent = getSettingsComponent();
        const targetFile = await createTitledTarget();
        const originalUseMarkdownLinks = app.vault.getConfig('useMarkdownLinks');

        try {
          await settingsComponent.editAndSave((settings) => {
            settings.titleProperty = 'title';
          });
          const wikilink = generate(false);
          const markdownLink = generate(true);

          await settingsComponent.editAndSave((settings) => {
            settings.titleProperty = '';
          });
          const wikilinkWithoutProperty = generate(false);
          const markdownLinkWithoutProperty = generate(true);

          return { markdownLink, markdownLinkWithoutProperty, wikilink, wikilinkWithoutProperty };
        } finally {
          app.vault.setConfig('useMarkdownLinks', originalUseMarkdownLinks);
          await settingsComponent.editAndSave((settings) => {
            settings.titleProperty = 'title';
          });
        }

        function generate(shouldUseMarkdownLinks: boolean): string {
          app.vault.setConfig('useMarkdownLinks', shouldUseMarkdownLinks);
          return app.fileManager.generateMarkdownLink(targetFile, sourcePath);
        }

        function getSettingsComponent(): TestableSettingsComponent {
          const settingTab = app.setting.pluginTabs.find((tab) => tab.id === pluginId);
          if (!settingTab) {
            throw new Error(`Settings tab not found for plugin: ${pluginId}`);
          }
          return (settingTab as TestableSettingsTab).pluginSettingsComponent;
        }

        async function createTitledTarget(): Promise<TFile> {
          const CACHE_WAIT_ATTEMPTS = 50;
          const CACHE_WAIT_INTERVAL_IN_MILLISECONDS = 100;
          const existing = app.vault.getAbstractFileByPath(targetPath);
          if (existing) {
            await app.fileManager.trashFile(existing);
          }
          const file = await app.vault.create(targetPath, `---\ntitle: ${title}\n---\n\nTarget\n`);
          for (let attempt = 0; attempt < CACHE_WAIT_ATTEMPTS; attempt++) {
            if (app.metadataCache.getFileCache(file)?.frontmatter?.['title'] === title) {
              return file;
            }
            await sleep(CACHE_WAIT_INTERVAL_IN_MILLISECONDS);
          }
          throw new Error(`The metadata cache never indexed the title of ${targetPath}`);
        }
      },
      input: { pluginId: PLUGIN_ID, sourcePath: SOURCE_PATH, targetPath: TARGET_PATH, title: TITLE }
    });

    // The path form (a leading slash or not) follows the vault's path settings; the text is what this suite is about.
    expect(result.wikilink).toMatch(new RegExp(`^\\[\\[(?:\\.?/)?title-property-target\\|${TITLE}\\]\\]$`));
    expect(result.markdownLink).toMatch(new RegExp(`^\\[${TITLE}\\]\\(`));
    expect(result.wikilinkWithoutProperty).toMatch(/^\[\[(?:\.?\/)?title-property-target\]\]$/);
    expect(result.markdownLinkWithoutProperty).toMatch(/^\[title-property-target\]\(/);
  });

  it('should leave an existing alias-less wikilink to a titled note as written when converting', async () => {
    const content = await evalInObsidian({
      async callback({ app, linkStyleMode, otherPath, pluginId, sourcePath, targetPath, title }): Promise<string> {
        const SETTLE_TIMEOUT_IN_MILLISECONDS = 5000;
        const SETTLE_POLL_INTERVAL_IN_MILLISECONDS = 100;
        const otherLink = `[Other](${encodeURI(otherPath)})`;
        const originalUseMarkdownLinks = app.vault.getConfig('useMarkdownLinks');
        app.vault.setConfig('useMarkdownLinks', false);

        const settingTab = app.setting.pluginTabs.find((tab) => tab.id === pluginId);
        if (!settingTab) {
          throw new Error(`Settings tab not found for plugin: ${pluginId}`);
        }
        await (settingTab as TestableSettingsTab).pluginSettingsComponent.editAndSave((settings) => {
          settings.linkStyleMode = linkStyleMode;
          settings.titleProperty = 'title';
        });

        for (const path of [sourcePath, targetPath, otherPath]) {
          const existing = app.vault.getAbstractFileByPath(path);
          if (existing) {
            await app.fileManager.trashFile(existing);
          }
        }
        await app.vault.create(targetPath, `---\ntitle: ${title}\n---\n\nTarget\n`);
        await app.vault.create(otherPath, 'Other\n');
        const sourceFile = await app.vault.create(sourcePath, `[[title-property-target]]\n\n${otherLink}\n`);

        try {
          await app.workspace.getLeaf(false).openFile(sourceFile);
          app.commands.executeCommandById(`${pluginId}:convert-links-in-current-file`);

          // The markdown link to the other note is converted to a wikilink, which proves the conversion ran.
          const deadline = Date.now() + SETTLE_TIMEOUT_IN_MILLISECONDS;
          while (Date.now() < deadline) {
            const current = await app.vault.read(sourceFile);
            if (!current.includes(otherLink)) {
              return current;
            }
            await sleep(SETTLE_POLL_INTERVAL_IN_MILLISECONDS);
          }
          throw new Error('The note was never converted');
        } finally {
          app.vault.setConfig('useMarkdownLinks', originalUseMarkdownLinks);
        }
      },
      input: {
        linkStyleMode: LinkStyleMode.ObsidianSettingsDefault,
        otherPath: OTHER_PATH,
        pluginId: PLUGIN_ID,
        sourcePath: SOURCE_PATH,
        targetPath: TARGET_PATH,
        title: TITLE
      }
    });

    // No `|The Target Title` caption: the path may follow the vault's path settings, the text must not change.
    expect(content.split('\n', 1)[0]).toMatch(/^\[\[(?:\.?\/)?title-property-target\]\]$/);
    // The other link's converted form follows the path settings the vault holds, so only its change, which the
    // callback already waited for, is relied on.
    expect(content).not.toContain('[Other](');
  });
});
