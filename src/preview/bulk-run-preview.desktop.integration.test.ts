/**
 * @file
 *
 * Integration suite for the bulk-run preview: `Convert links in current folder` shows what it would change before
 * it writes anything, writes nothing and creates no note when the preview is cancelled, and on confirmation writes
 * exactly the lines the preview showed.
 *
 * The modal's buttons are clicked with trusted input, through the harness's `clickElement`.
 *
 * It is named `*.desktop.integration.test.ts` because it clicks with the mouse; the preview itself is the same on
 * mobile, where the unit suite covers it.
 */

import type { SettingTab } from 'obsidian';

import { evalInObsidian } from 'obsidian-integration-testing';
import { getTemporaryVault } from 'obsidian-integration-testing/vitest-global-setup-plugin';
import {
  afterAll,
  describe,
  expect,
  it
} from 'vitest';

import type { PluginSettings } from '../settings/plugin-settings.ts';

import { LinkConversionMode } from '../settings/link-conversion-mode.ts';
import { BULK_RUN_PREVIEW_CSS_CLASS } from './bulk-run-preview-css-class.ts';

interface PreviewedChange {
  readonly after: string;
  readonly before: string;
}

/**
 * What one run of the scenario saw.
 */
interface PreviewScenarioResult {
  /**
   * Whether the note the run plans for the missing link existed once the run was over.
   */
  readonly isMissingNoteCreated: boolean;

  /**
   * The lines the preview showed for the source note.
   */
  readonly previewedChanges: readonly PreviewedChange[];

  /**
   * The notes the preview listed as to be created.
   */
  readonly previewedCreatedNotes: readonly string[];

  /**
   * The source note's content once the run was over.
   */
  readonly sourceContent: string;

  /**
   * The source note's content while the preview was open.
   */
  readonly sourceContentWhilePreviewing: string;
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
const FOLDER_PATH = 'bulk-run-preview';
const SOURCE_PATH = `${FOLDER_PATH}/source.md`;
const TARGET_PATH = `${FOLDER_PATH}/target.md`;
const MISSING_NOTE_NAME = 'Planned note';
const MISSING_NOTE_PATH = `${FOLDER_PATH}/${MISSING_NOTE_NAME}.md`;
const SOURCE_CONTENT = `Intro\n[[target]]\n[[${MISSING_NOTE_NAME}]]\n`;

const vaultPath = getTemporaryVault().path;

afterAll(async () => {
  await evalInObsidian({
    async callback({ app, defaultMode, folderPath, lib: { getVaultConfigOverride }, pluginId }): Promise<void> {
      const settingTab = app.setting.pluginTabs.find((tab) => tab.id === pluginId);
      await (settingTab as TestableSettingsTab | undefined)?.pluginSettingsComponent.editAndSave((settings) => {
        settings.linkConversionMode = defaultMode;
        settings.shouldCreateMissingNotes = false;
        settings.shouldPreviewBulkConversions = true;
      });
      await getVaultConfigOverride()?.restore();
      const folder = app.vault.getFolderByPath(folderPath);
      if (folder) {
        await app.fileManager.trashFile(folder);
      }
    },
    // The plugin's default, which every other suite starts from.
    input: { defaultMode: LinkConversionMode.OnSaveCommand, folderPath: FOLDER_PATH, pluginId: PLUGIN_ID },
    vaultPath
  });
});

describe('bulk-run preview (Desktop)', () => {
  it('should write nothing and create no note when the preview is cancelled', async () => {
    const result = await runPreviewScenario(false);

    expect(result.sourceContentWhilePreviewing).toBe(SOURCE_CONTENT);
    // Adjacent changed lines form one hunk, so the lines are compared, not the hunks.
    expect(result.previewedChanges.flatMap((change) => change.before.split('\n'))).toEqual(['[[target]]', `[[${MISSING_NOTE_NAME}]]`]);
    expect(result.previewedCreatedNotes).toEqual([MISSING_NOTE_PATH]);
    expect(result.sourceContent).toBe(SOURCE_CONTENT);
    expect(result.isMissingNoteCreated).toBe(false);
  });

  it('should write exactly the previewed lines, and create the previewed note, once confirmed', async () => {
    const result = await runPreviewScenario(true);

    expect(result.sourceContentWhilePreviewing).toBe(SOURCE_CONTENT);
    expect(result.isMissingNoteCreated).toBe(true);
    const writtenLines = result.sourceContent.split('\n');
    expect(writtenLines[0]).toBe('Intro');
    expect(writtenLines.slice(1, 3)).toEqual(result.previewedChanges.flatMap((change) => change.after.split('\n')));
    expect(writtenLines[1]).toContain('[target](');
  });
});

/**
 * Creates the notes, runs `Convert links in current folder` with the preview on, reads what the preview shows,
 * then clicks its OK or Cancel button with trusted input and waits for the outcome.
 *
 * @param shouldConfirm - Whether to click OK rather than Cancel.
 * @returns What the run saw.
 */
async function runPreviewScenario(shouldConfirm: boolean): Promise<PreviewScenarioResult> {
  return evalInObsidian({
    async callback({
      app,
      folderPath,
      lib: {
        clickElement,
        useVaultConfig,
        waitUntil
      },
      missingNotePath,
      mode,
      pluginId,
      previewCssClass,
      shouldConfirmRun,
      sourceContent,
      sourcePath,
      targetPath
    }): Promise<PreviewScenarioResult> {
      function getPreviewModal(): HTMLElement | null {
        return activeDocument.querySelector<HTMLElement>(`.${previewCssClass}`);
      }

      // A missing note is created beside the note that links to it (newFileLocation).
      await useVaultConfig({ values: { newFileLocation: 'current', newLinkFormat: 'relative', useMarkdownLinks: true } });

      const settingTab = app.setting.pluginTabs.find((tab) => tab.id === pluginId);
      if (!settingTab) {
        throw new Error(`Settings tab not found for plugin: ${pluginId}`);
      }

      await (settingTab as TestableSettingsTab).pluginSettingsComponent.editAndSave((settings) => {
        settings.linkConversionMode = mode;
        settings.shouldCreateMissingNotes = true;
        settings.shouldPreviewBulkConversions = true;
      });

      const existingFolder = app.vault.getFolderByPath(folderPath);
      if (existingFolder) {
        await app.fileManager.trashFile(existingFolder);
      }

      await app.vault.createFolder(folderPath);
      await app.vault.create(targetPath, 'Target\n');
      const sourceFile = await app.vault.create(sourcePath, sourceContent);
      await waitUntil({
        message: 'the metadata cache to index the source note\'s links',
        predicate: () => app.metadataCache.getFileCache(sourceFile)?.links?.length === 2
      });

      await app.workspace.getLeaf(false).openFile(sourceFile);
      app.commands.executeCommandById(`${pluginId}:convert-links-in-current-folder`);

      await waitUntil({
        message: 'the preview to open',
        predicate: () => getPreviewModal() !== null
      });

      const modal = getPreviewModal();
      if (!modal) {
        throw new Error('The preview closed again');
      }

      const sourceContentWhilePreviewing = await app.vault.adapter.read(sourcePath);
      const sourceNote = [...modal.querySelectorAll<HTMLElement>(':scope .note')]
        .find((note) => note.querySelector(':scope .path')?.textContent === sourcePath);
      const previewedChanges = [...(sourceNote?.querySelectorAll<HTMLElement>(':scope .change') ?? [])].map((row) => ({
        after: row.querySelector(':scope .after')?.textContent ?? '',
        before: row.querySelector(':scope .before')?.textContent ?? ''
      }));
      const previewedCreatedNotes = [...modal.querySelectorAll<HTMLElement>(':scope .created-notes .path')].map((path) => path.textContent);

      const button = modal.querySelector<HTMLElement>(shouldConfirmRun ? ':scope .ok-button' : ':scope .cancel-button');
      if (!button) {
        throw new Error('The preview has no OK or Cancel button');
      }

      await clickElement({ element: button });
      await waitUntil({
        message: 'the preview to close',
        predicate: () => getPreviewModal() === null
      });

      if (shouldConfirmRun) {
        await waitUntil({
          message: 'the run to write the source note',
          predicate: async () => await app.vault.adapter.read(sourcePath) !== sourceContent
        });
      }

      return {
        isMissingNoteCreated: app.vault.getFileByPath(missingNotePath) !== null,
        previewedChanges,
        previewedCreatedNotes,
        sourceContent: await app.vault.adapter.read(sourcePath),
        sourceContentWhilePreviewing
      };
    },
    input: {
      folderPath: FOLDER_PATH,
      missingNotePath: MISSING_NOTE_PATH,
      mode: LinkConversionMode.OnExplicitCommand,
      pluginId: PLUGIN_ID,
      previewCssClass: BULK_RUN_PREVIEW_CSS_CLASS,
      shouldConfirmRun: shouldConfirm,
      sourceContent: SOURCE_CONTENT,
      sourcePath: SOURCE_PATH,
      targetPath: TARGET_PATH
    },
    vaultPath
  });
}
