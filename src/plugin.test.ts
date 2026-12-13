import type { PluginApiDeclaration } from '@mnaoumov/obsidian-lib/plugin/plugin-api';
import type {
  App as AppOriginal,
  PluginManifest
} from 'obsidian';

import { CommandHandlerComponent } from '@mnaoumov/obsidian-lib/command-handlers/command-handler-component';
import { UndoBulkOperationCommandHandler } from '@mnaoumov/obsidian-lib/command-handlers/undo-bulk-operation-command-handler';
import { BulkOperationCommitComponent } from '@mnaoumov/obsidian-lib/components/bulk-operation-commit-component';
import { ObsidianLibrary } from '@mnaoumov/obsidian-lib/library';
import { Library } from '@mnaoumov/typescript-lib/library';
import { castTo } from '@mnaoumov/typescript-lib/object-utils';
import { strictProxy } from '@mnaoumov/typescript-test-toolkit/strict-proxy';
import { Component } from 'obsidian';
import { App } from 'obsidian-test-mocks/obsidian';
import {
  beforeEach,
  describe,
  expect,
  it,
  vi
} from 'vitest';

import type { MigratableSettings } from './rename-delete-handover/advanced-rename-and-delete-handler.ts';

import { ADVANCED_RENAME_AND_DELETE_HANDLER_API_CONTRACT } from './rename-delete-handover/advanced-rename-and-delete-handler-api/api-contract.ts';
import { PluginSettings } from './settings/plugin-settings.ts';

vi.mock('./settings/plugin-settings-component.ts', () => ({
  // Extends the real obsidian-test-mocks Component so the real addChild lifecycle can load it.
  PluginSettingsComponent: class extends Component {
    public settings = new PluginSettings();

    public editAndSave(settingsEditor: (settings: PluginSettings) => void): Promise<void> {
      settingsEditor(this.settings);
      // eslint-disable-next-line typescript-dev-toolkit/prefer-noop-async -- a vi.mock factory cannot reach a top-level import.
      return Promise.resolve();
    }

    // The strict relative link resolution listens for `saveSettings`; nothing here saves, so it never fires.
    public on(): object {
      return { asyncEventSource: { offref: (): void => undefined } };
    }
  }
}));

const { settingsMigrationStub } = vi.hoisted(() => ({
  settingsMigrationStub: vi.fn<(params: SettingsMigrationComponentParams) => object>()
}));

// Capture the `PluginSuggestionComponent` constructor argument so the closures the plugin hands it — the
// declined-flag getter and setter — can be invoked directly. The stub returns a fresh real `Component` so
// the real `PluginBase` lifecycle can load it as a child without reaching the community-plugin registry.
const { pluginSuggestionStub } = vi.hoisted(() => ({
  pluginSuggestionStub: vi.fn<(params: PluginSuggestionComponentParams) => object>()
}));

vi.mock('@mnaoumov/obsidian-lib/components/plugin-suggestion-component', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@mnaoumov/obsidian-lib/components/plugin-suggestion-component')>();
  // eslint-disable-next-line prefer-arrow-callback -- a vi.fn used with `new` must be a non-arrow function returning a fresh real Component.
  pluginSuggestionStub.mockImplementation(function NamedStub(): Component {
    return new Component();
  });
  return {
    ...actual,
    PluginSuggestionComponent: pluginSuggestionStub
  };
});

// The same treatment for the obsidian-lib settings-migration component. What is this plugin's own is the pair
// of closures it hands over — which pending values are offered, and how the retirement is persisted — so
// they are captured and invoked directly. The offer-and-retire dance around them belongs to obsidian-lib and is
// tested there.
vi.mock('@mnaoumov/obsidian-lib/components/settings-migration-component', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@mnaoumov/obsidian-lib/components/settings-migration-component')>();
  // eslint-disable-next-line prefer-arrow-callback -- a vi.fn used with `new` must be a non-arrow function returning a fresh real Component.
  settingsMigrationStub.mockImplementation(function NamedStub(): Component {
    return new Component();
  });
  return {
    ...actual,
    SettingsMigrationComponent: settingsMigrationStub
  };
});

// The same treatment for the obsidian-lib link title caption refresh. What is this plugin's own is the wiring: the
// title property setting behind its provider, and the notice and lock components. The refresh itself belongs to
// obsidian-lib and is tested there.
const { linkTitleCaptionRefreshStub } = vi.hoisted(() => ({
  linkTitleCaptionRefreshStub: vi.fn<(params: LinkTitleCaptionRefreshComponentParams) => object>()
}));

vi.mock('@mnaoumov/obsidian-lib/components/link-title-caption-refresh-component', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@mnaoumov/obsidian-lib/components/link-title-caption-refresh-component')>();
  // eslint-disable-next-line prefer-arrow-callback -- a vi.fn used with `new` must be a non-arrow function returning a fresh real Component.
  linkTitleCaptionRefreshStub.mockImplementation(function NamedStub(): Component {
    return new Component();
  });
  return {
    ...actual,
    LinkTitleCaptionRefreshComponent: linkTitleCaptionRefreshStub
  };
});

// `PluginDataHandler` and `PluginEventSourceImpl` are NOT stubbed: the base
// builds its own settings component out of them during `onload`, and that component really calls
// `pluginEventSource.on`, so a bare `vi.fn()` double makes the base throw before `onloadImpl` runs.
// The stub records its constructor argument, so the command switches' wiring (the shared command handler
// component handed to the settings tab) can be asserted without the real tab.
const { pluginSettingsTabComponentStub } = vi.hoisted(() => ({
  pluginSettingsTabComponentStub: vi.fn<(params: PluginSettingsTabComponentParams) => object>()
}));

vi.mock('@mnaoumov/obsidian-lib/components/plugin-settings-tab-component', () => {
  // eslint-disable-next-line prefer-arrow-callback -- a vi.fn used with `new` must be a non-arrow function returning a fresh real Component.
  pluginSettingsTabComponentStub.mockImplementation(function NamedStub(): Component {
    return new Component();
  });
  return {
    PluginSettingsTabComponent: pluginSettingsTabComponentStub
  };
});

vi.mock('./settings/plugin-settings-tab.ts', () => ({
  PluginSettingsTab: vi.fn()
}));

vi.mock('./conversion/link-converter.ts', () => ({
  LinkConverter: vi.fn()
}));

vi.mock('./automatic-conversion/better-markdown-links-component.ts', () => ({
  // Extends the real obsidian-test-mocks Component so the real addChild lifecycle can load it.
  BetterMarkdownLinksComponent: class extends Component {}
}));

// eslint-disable-next-line import-x/first -- vi.mock must precede imports.
import { PluginApiImpl } from './link-generation/plugin-api-impl.ts';
// eslint-disable-next-line import-x/first -- vi.mock must precede imports.
import {
  PLUGIN_API_CONTRACT,
  PLUGIN_API_VERSION
} from './link-generation/plugin-api.ts';
// eslint-disable-next-line import-x/first -- vi.mock must precede imports.
import { Plugin } from './plugin.ts';
// eslint-disable-next-line import-x/first -- vi.mock must precede imports.
import { PluginSettingsComponent } from './settings/plugin-settings-component.ts';

interface AppGlobal {
  // eslint-disable-next-line typescript-dev-toolkit/readonly-interface-members -- The fixture installs the app on the mocked global.
  app: AppOriginal;
}

interface IsEnabledReader {
  readonly isEnabled: (this: void) => boolean;
}

interface LinkTitleCaptionRefreshComponentParams {
  readonly app: unknown;
  readonly pluginNoticeComponent: unknown;
  readonly resourceLockComponent: unknown;
  readonly titlePropertyProvider: (this: void) => string;
}

interface PluginApisReader {
  readonly getPluginApis: () => PluginApiDeclaration[];
}

interface PluginSettingsTabComponentParams {
  readonly commandHandlerComponent?: unknown;
  readonly gitHubRepo?: string;
}

interface PluginSuggestionComponentParams {
  readonly isSuggestionDeclined: (this: void) => boolean;
  readonly reason: DocumentFragment | string;
  readonly setSuggestionDeclined: (this: void, isDeclined: boolean) => Promise<void>;
  readonly suggestedPluginId: string;
}

interface SettingsMigrationComponentParams {
  readonly apiVersionRange: string;
  readonly contract: Readonly<Record<string, unknown>>;
  readonly getProposedSettings: (this: void) => MigratableSettings | null;
  readonly providerPluginId: string;
  readonly retireProposedSettings: (this: void) => Promise<void>;
  readonly sourcePluginId: string;
}

const STRICT_PROXY_TARGET_SYMBOL = Symbol.for('strictProxyTarget');

const manifest = strictProxy<PluginManifest>({
  // eslint-disable-next-line unicorn/name-replacements -- Obsidian's own `PluginManifest` member.
  dir: 'plugins-root/better-markdown-links',
  id: 'better-markdown-links',
  name: 'Advanced Link Format',
  version: '1.0.0'
});

let app: AppOriginal;

async function createLoadedPlugin(): Promise<Plugin> {
  const plugin = new Plugin(app, manifest);
  // PluginBase.onload is async; driving the real async load path directly (as the `@mnaoumov/obsidian-lib` reference test does) runs every universal component plus onloadImpl.
  await plugin.onload();
  return plugin;
}

// The plugin's settings component is protected on `PluginBase`, so the instance it actually handed to the
// migration component is taken from the children it added.
async function loadAndTakeSettingsComponent(): Promise<PluginSettingsComponent> {
  const plugin = new Plugin(app, manifest);
  const addChildSpy = vi.spyOn(plugin, 'addChild');

  await plugin.onload();

  const settingsComponent = addChildSpy.mock.calls
    .map((call) => call[0])
    .find((child) => child instanceof PluginSettingsComponent);
  if (!settingsComponent) {
    throw new Error('The plugin did not add a PluginSettingsComponent.');
  }

  return settingsComponent;
}

function seedOnRawTarget(strictProxiedObject: object, key: string, value: unknown): void {
  const proxyWithTarget = castTo<Partial<Record<symbol, object>>>(strictProxiedObject);
  const rawTarget = proxyWithTarget[STRICT_PROXY_TARGET_SYMBOL] ?? strictProxiedObject;
  castTo<Record<string, unknown>>(rawTarget)[key] = value;
}

beforeEach(() => {
  vi.clearAllMocks();
  // Each test loads a fresh plugin and never unloads it, and the library's contexts initialize only once
  // per load, so they are reset here the way the plugin context's own unload would reset them.
  Library.resetToDefault();
  ObsidianLibrary.resetToDefault();

  const appMock = App.createConfigured__();
  appMock.workspace.onLayoutReady = vi.fn((callback: () => void) => {
    callback();
  });
  app = appMock.asOriginalType__();

  // The suggestion component reads the registry to decide whether there is anything to suggest.
  // Obsidian-test-mocks models `getPlugin` and `enabledPlugins`, but leaves `manifests` to throw, so only
  // that one is seeded.
  seedOnRawTarget(app.plugins, 'manifests', {});

  // The GitHub heading anchor resolution patches getEmbedCreator, which obsidian-test-mocks does not model.
  seedOnRawTarget(app, 'embedRegistry', { getEmbedCreator: vi.fn().mockReturnValue(null) });

  // The strict relative link resolution patches getLinkpathDest, which obsidian-test-mocks does not model.
  seedOnRawTarget(app.metadataCache, 'getLinkpathDest', vi.fn().mockReturnValue([]));

  // Expose the app as the global instance so obsidian-lib helpers that resolve shared state without an explicit app argument read/write the same seeded holder.
  castTo<AppGlobal>(window).app = app;
});

describe('Plugin', () => {
  // `Advanced Rename and Delete Handler` owns rename/delete handling since 5.0.0. Two handlers acting on one
  // rename corrupts links, so this plugin must register none — the inverse of what it used to assert.
  it('should not construct a rename/delete handler of its own', async () => {
    const renameDeleteHandlerModule = await import('@mnaoumov/obsidian-lib/components/rename-delete-handler-component');
    const renameDeleteHandlerSpy = vi.spyOn(renameDeleteHandlerModule, 'RenameDeleteHandlerComponent');

    await createLoadedPlugin();

    expect(renameDeleteHandlerSpy).not.toHaveBeenCalled();
  });

  // The settings tab lists the context-menu commands as show or hide switches only when it is handed the
  // shared command handler component.
  it('should hand the shared command handler component to the settings tab for the command switches', async () => {
    await createLoadedPlugin();

    expect(pluginSettingsTabComponentStub).toHaveBeenCalledOnce();
    expect(pluginSettingsTabComponentStub.mock.calls[0]?.[0].commandHandlerComponent).toBeInstanceOf(CommandHandlerComponent);
  });

  // The update notice's What's new button opens this repository's changelog directly, instead of looking the
  // repository up in Obsidian's community plugin list.
  it('should hand the repository to the settings tab for the changelog notice', async () => {
    await createLoadedPlugin();

    expect(pluginSettingsTabComponentStub.mock.calls[0]?.[0].gitHubRepo).toBe('mnaoumov/obsidian-better-markdown-links');
  });

  it('should suggest Advanced Rename and Delete Handler instead', async () => {
    await createLoadedPlugin();

    expect(pluginSuggestionStub).toHaveBeenCalledOnce();
    expect(suggestionParams().suggestedPluginId).toBe('advanced-rename-and-delete-handler');
  });

  it('should name both plugins in the suggestion reason as code', async () => {
    await createLoadedPlugin();

    const { reason } = suggestionParams();
    if (!(reason instanceof DocumentFragment)) {
      throw new TypeError('The suggestion reason is not a fragment.');
    }

    expect(Array.from(reason.querySelectorAll('code'), (code) => code.textContent)).toEqual([
      'Advanced Link Format',
      'Advanced Rename and Delete Handler'
    ]);
    expect(reason.textContent).toBe(
      'Advanced Link Format no longer handles renames itself. Without Advanced Rename and Delete Handler,'
        + ' Obsidian\'s own link update runs instead, and it does not write the readable link format this plugin generates.'
    );
  });

  it('should report the suggestion as not declined until the user says otherwise', async () => {
    await createLoadedPlugin();

    expect(suggestionParams().isSuggestionDeclined()).toBe(false);
  });

  // Through `editAndSave`, not `setProperty`: a decline has to outlive a reload, and `setProperty` only
  // edits the in-memory state.
  it('should remember a declined suggestion in its own settings', async () => {
    await createLoadedPlugin();
    const params = suggestionParams();

    await params.setSuggestionDeclined(true);

    expect(params.isSuggestionDeclined()).toBe(true);
  });

  // Both the commit wrapper and the undo command read the opt-in setting on every call, so turning it on
  // applies to the next run without a reload.
  it('should commit bulk operations and offer their undo only while the setting is on', async () => {
    const registerCommandHandlersSpy = vi.spyOn(CommandHandlerComponent.prototype, 'registerCommandHandlers');
    const plugin = new Plugin(app, manifest);
    const addChildSpy = vi.spyOn(plugin, 'addChild');
    await plugin.onload();

    const children = addChildSpy.mock.calls.map((call) => call[0]);
    const settingsComponent = children.find((child) => child instanceof PluginSettingsComponent);
    const bulkOperationCommitComponent = children.find((child) => child instanceof BulkOperationCommitComponent);
    const undoCommandHandler = registerCommandHandlersSpy.mock.calls[1]?.[0]()
      .find((handler) => handler instanceof UndoBulkOperationCommandHandler);
    if (!settingsComponent || !bulkOperationCommitComponent || !undoCommandHandler) {
      throw new Error('The plugin did not wire up bulk-operation commits.');
    }

    const isCommitEnabled = castTo<IsEnabledReader>(bulkOperationCommitComponent).isEnabled;
    const isUndoEnabled = castTo<IsEnabledReader>(undoCommandHandler).isEnabled;
    expect(isCommitEnabled()).toBe(false);
    expect(isUndoEnabled()).toBe(false);

    await settingsComponent.editAndSave((settings) => {
      settings.shouldCommitBulkOperations = true;
    });

    expect(isCommitEnabled()).toBe(true);
    expect(isUndoEnabled()).toBe(true);
  });

  it('should wire up the link title caption refresh once on load, with the notice and lock components', async () => {
    await createLoadedPlugin();

    expect(linkTitleCaptionRefreshStub).toHaveBeenCalledOnce();
    const params = linkTitleCaptionRefreshParams();
    expect(params.app).toBe(app);
    expect(params.pluginNoticeComponent).toBeTruthy();
    expect(params.resourceLockComponent).toBeTruthy();
  });

  // The provider is read on every change, so editing the title property, or clearing it to turn the refresh off,
  // applies without a reload.
  it('should read the title property setting each time the refresh asks for it', async () => {
    const settingsComponent = await loadAndTakeSettingsComponent();
    const { titlePropertyProvider } = linkTitleCaptionRefreshParams();

    expect(titlePropertyProvider()).toBe('title');

    await settingsComponent.editAndSave((settings) => {
      settings.titleProperty = 'name';
    });
    expect(titlePropertyProvider()).toBe('name');

    await settingsComponent.editAndSave((settings) => {
      settings.titleProperty = '';
    });
    expect(titlePropertyProvider()).toBe('');
  });

  it('should wire up the settings migration once on load', async () => {
    await createLoadedPlugin();

    expect(settingsMigrationStub).toHaveBeenCalledOnce();
    expect(migrationParams().providerPluginId).toBe('advanced-rename-and-delete-handler');
    expect(migrationParams().sourcePluginId).toBe(manifest.id);
    expect(migrationParams().apiVersionRange).toBe('^1');
    // Narrow, and the provider's own entry: both schemas, no `{}` restatement.
    expect(migrationParams().contract).toEqual({
      migrateSettings: ADVANCED_RENAME_AND_DELETE_HANDLER_API_CONTRACT.migrateSettings
    });
  });

  it('should offer nothing while no legacy value is pending', async () => {
    await createLoadedPlugin();

    expect(migrationParams().getProposedSettings()).toBeNull();
  });

  // The path settings travel with the toggle: they scoped this plugin's own handler, so they are what the
  // vault-wide handler needs to keep behaving the way this plugin did.
  it('should offer the path settings alongside the toggle', async () => {
    const settingsComponent = await loadAndTakeSettingsComponent();
    await settingsComponent.editAndSave((settings) => {
      settings.excludePaths = ['Excluded'];
      settings.includePaths = ['Included'];
      settings.proposedShouldHandleRenames = true;
    });

    expect(migrationParams().getProposedSettings()).toEqual({
      excludePaths: ['Excluded'],
      includePaths: ['Included'],
      shouldHandleRenames: true
    });
  });

  // They are proposed rather than moved: this plugin keeps its own copies, which still scope link conversion.
  it('should keep its own path settings after the migration is applied', async () => {
    const settingsComponent = await loadAndTakeSettingsComponent();
    await settingsComponent.editAndSave((settings) => {
      settings.excludePaths = ['Excluded'];
      settings.proposedShouldHandleRenames = true;
    });

    await migrationParams().retireProposedSettings();

    expect(settingsComponent.settings.excludePaths).toEqual(['Excluded']);
  });

  // Retiring through `editAndSave` rather than `setProperty` is what makes the retirement outlive a reload;
  // The in-memory-only variant would offer the migration again forever.
  it('should retire the pending value to disk once the migration is applied', async () => {
    const settingsComponent = await loadAndTakeSettingsComponent();
    await settingsComponent.editAndSave((settings) => {
      settings.proposedShouldHandleRenames = true;
    });
    const editAndSaveSpy = vi.spyOn(settingsComponent, 'editAndSave');

    await migrationParams().retireProposedSettings();

    expect(editAndSaveSpy).toHaveBeenCalledOnce();
    expect(migrationParams().getProposedSettings()).toBeNull();
  });

  it('should register the plugin command handlers after the base command handler', async () => {
    const registerCommandHandlersSpy = vi.spyOn(CommandHandlerComponent.prototype, 'registerCommandHandlers');

    await createLoadedPlugin();

    expect(registerCommandHandlersSpy).toHaveBeenCalledTimes(2);
  });

  it('should register the twelve conversion and four demotion command handlers plus the undo bulk operation, report bug and open demo vault commands', async () => {
    const registerCommandHandlersSpy = vi.spyOn(CommandHandlerComponent.prototype, 'registerCommandHandlers');

    await createLoadedPlugin();

    // The handlers are built lazily by a factory, so build them here.
    const commandHandlerFactory = registerCommandHandlersSpy.mock.calls[1]?.[0];
    expect(commandHandlerFactory?.()).toHaveLength(19);
  });

  it('should declare no api before it has loaded', () => {
    const plugin = new Plugin(app, manifest);

    expect(castTo<PluginApisReader>(plugin).getPluginApis()).toEqual([]);
  });

  it('should declare the api for the base to publish once it has loaded', async () => {
    const plugin = await createLoadedPlugin();

    const declarations = castTo<PluginApisReader>(plugin).getPluginApis();
    expect(declarations).toHaveLength(1);
    expect(declarations[0]?.api).toBeInstanceOf(PluginApiImpl);
    expect(declarations[0]?.apiVersion).toBe(PLUGIN_API_VERSION);
    expect(declarations[0]?.contract).toBe(PLUGIN_API_CONTRACT);
  });

  it('should register the open demo vault command via its command handler', async () => {
    const plugin = new Plugin(app, manifest);
    const addCommandSpy = vi.spyOn(plugin, 'addCommand');

    await plugin.onload();

    expect(addCommandSpy).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'open-demo-vault' })
    );
  });

  it('should register the report bug command via its command handler', async () => {
    const plugin = new Plugin(app, manifest);
    const addCommandSpy = vi.spyOn(plugin, 'addCommand');

    await plugin.onload();

    expect(addCommandSpy).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'report-bug' })
    );
  });
});

function linkTitleCaptionRefreshParams(): LinkTitleCaptionRefreshComponentParams {
  const call = linkTitleCaptionRefreshStub.mock.calls[0];
  if (!call) {
    throw new Error('The plugin did not construct a LinkTitleCaptionRefreshComponent.');
  }

  return call[0];
}

function migrationParams(): SettingsMigrationComponentParams {
  const call = settingsMigrationStub.mock.calls[0];
  if (!call) {
    throw new Error('The plugin did not construct a SettingsMigrationComponent.');
  }

  return call[0];
}

function suggestionParams(): PluginSuggestionComponentParams {
  const call = pluginSuggestionStub.mock.calls[0];
  if (!call) {
    throw new Error('The plugin did not construct a PluginSuggestionComponent.');
  }

  return call[0];
}
