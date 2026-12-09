import type { PluginSettingsComponentBase } from '@mnaoumov/obsidian-lib/components/plugin-settings-component';
import type { PluginSuggestionComponent } from '@mnaoumov/obsidian-lib/components/plugin-suggestion-component';
import type {
  Plugin,
  SettingGroup
} from 'obsidian';

import { SuggestedPluginState } from '@mnaoumov/obsidian-lib/components/plugin-suggestion-component';
import { SettingEx } from '@mnaoumov/obsidian-lib/setting-ex';
import { castTo } from '@mnaoumov/typescript-lib/object-utils';
import { ensureNonNullable } from '@mnaoumov/typescript-lib/type-guards';
import { strictProxy } from '@mnaoumov/typescript-test-toolkit/strict-proxy';
import { Platform } from 'obsidian';
import {
  beforeEach,
  describe,
  expect,
  it,
  vi
} from 'vitest';

import { LinkStyleMode } from './link-style-mode.ts';
import { PluginSettingsTab } from './plugin-settings-tab.ts';
import { PluginSettings } from './plugin-settings.ts';

vi.mock('@mnaoumov/typescript-lib/html-element', () => ({
  appendCodeBlock: vi.fn()
}));

interface SearchableDefinition {
  readonly searchable?: boolean;
}

interface VisibleDefinition {
  readonly visible: () => boolean;
}

const EXPECTED_BOUND_PROPERTIES = [
  'shouldUseLeadingDotForRelativePaths',
  'shouldUseLeadingSlashForAbsolutePaths',
  'shouldUseAngleBrackets',
  'shouldNormalizeFileLinks',
  'linkConversionMode',
  'shouldAllowEmptyEmbedAlias',
  'shouldIncludeAttachmentExtensionToEmbedAlias',
  'titleProperty',
  'linkStyleMode',
  'shouldConvertFrontmatterWikilinksToMarkdown',
  'shouldTreatFrontmatterMarkdownLinksAsLinksInBases',
  'shouldUseGitHubHeadingAnchors',
  'shouldResolveGitHubHeadingAnchors',
  'shouldResolveLinksStrictly',
  'shouldResolveUniqueNamesWhenStrict',
  'linkPathStyleMode',
  'shouldAppendFileNameWhenDemotingEmbeds',
  'shouldResolveLinksViaAliases',
  'shouldCreateMissingNotes',
  'shouldPreviewBulkConversions',
  'shouldCommitBulkOperations',
  'includePaths',
  'excludePaths',
  'excludeLinkTargetPaths'
];

// The suggestion banner rides along as an extra row that binds nothing.
const EXPECTED_DEFINITION_COUNT = EXPECTED_BOUND_PROPERTIES.length + 1;

let getSuggestedPluginState: ReturnType<typeof vi.fn<() => SuggestedPluginState>>;
let renderBanner: ReturnType<typeof vi.fn<(containerEl: HTMLElement) => void>>;

beforeEach(() => {
  vi.clearAllMocks();
  getSuggestedPluginState = vi.fn<() => SuggestedPluginState>(() => SuggestedPluginState.NotInstalled);
  renderBanner = vi.fn<(containerEl: HTMLElement) => void>();
});

function createTab(): PluginSettingsTab {
  const pluginSettingsComponent = strictProxy<PluginSettingsComponentBase<PluginSettings>>({
    defaultSettings: new PluginSettings(),
    on: vi.fn().mockReturnValue({ id: 'ref' }),
    settings: new PluginSettings(),
    settingsState: {
      effectiveValues: new PluginSettings(),
      inputValues: new PluginSettings(),
      validationMessages: {
        excludeLinkTargetPaths: '',
        excludePaths: '',
        includePaths: '',
        isAdvancedRenameAndDeleteHandlerSuggestionDeclined: '',
        linkConversionMode: '',
        linkPathStyleMode: '',
        linkStyleMode: '',
        proposedShouldHandleRenames: '',
        shouldAllowEmptyEmbedAlias: '',
        shouldIncludeAttachmentExtensionToEmbedAlias: '',
        shouldNormalizeFileLinks: '',
        shouldUseAngleBrackets: '',
        shouldUseLeadingDotForRelativePaths: '',
        shouldUseLeadingSlashForAbsolutePaths: ''
      }
    }
  });

  const plugin = strictProxy<Plugin>({
    app: {
      workspace: {
        on: vi.fn().mockReturnValue({ id: 'test' })
      }
    }
  });

  const tab = new PluginSettingsTab({
    plugin,
    pluginSettingsComponent,
    pluginSuggestionComponent: strictProxy<PluginSuggestionComponent>({
      getSuggestedPluginState,
      renderBanner
    })
  });
  tab.containerEl = activeWindow.createDiv();
  return tab;
}

describe('PluginSettingsTab', () => {
  it('should create the tab instance', () => {
    const tab = createTab();

    expect(tab).toBeInstanceOf(PluginSettingsTab);
  });

  it('should declare every setting and bind it to the correct property when rendered', () => {
    const tab = createTab();
    const bindSpy = vi.spyOn(tab, 'bind').mockReturnValue(undefined);

    const definitions = tab.getSettingDefinitions();
    for (const definition of definitions) {
      if ('render' in definition) {
        definition.render(new SettingEx(tab.containerEl), castTo<SettingGroup>(null));
      }
    }

    expect(bindSpy.mock.calls.map((call) => call[0].propertyName)).toEqual(EXPECTED_BOUND_PROPERTIES);
    expect(definitions.length).toBe(EXPECTED_DEFINITION_COUNT);
  });

  it('should declare the suggestion banner as the first row', () => {
    const tab = createTab();

    expect(settingNames(tab)[0]).toBe('');
  });

  it('should keep the banner row out of the settings search', () => {
    const tab = createTab();

    expect(castTo<SearchableDefinition>(ensureNonNullable(tab.getSettingDefinitions()[0])).searchable).toBe(false);
  });

  it('should show the banner row while the suggested plugin is not enabled', () => {
    const tab = createTab();

    expect(isBannerRowVisible(tab)).toBe(true);
  });

  it('should hide the banner row once the suggested plugin is enabled', () => {
    getSuggestedPluginState.mockReturnValue(SuggestedPluginState.Enabled);
    const tab = createTab();

    expect(isBannerRowVisible(tab)).toBe(false);
  });

  // The Markdown option is the whole point of the row: without it the plugin can only ever write whatever
  // Obsidian's own `Use [[Wikilinks]]` setting says.
  it('should offer all three link styles, Markdown last', () => {
    const tab = createTab();
    vi.spyOn(tab, 'bind').mockReturnValue(undefined);
    const setting = new SettingEx(tab.containerEl);

    renderRow(tab, settingNames(tab).indexOf('Link style'), setting);

    const select = ensureNonNullable(setting.controlEl.querySelector('select'));
    expect([...select.options].map((option) => option.value)).toEqual([
      LinkStyleMode.PreserveExisting,
      LinkStyleMode.ObsidianSettingsDefault,
      LinkStyleMode.Markdown
    ]);
  });

  // The commits run the system `git`, which only the desktop app can reach.
  it('should show the bulk operation commits row on desktop only', () => {
    const tab = createTab();
    const definition = ensureNonNullable(tab.getSettingDefinitions()[settingNames(tab).indexOf('Should commit bulk operations')]);
    const isVisible = castTo<VisibleDefinition>(definition).visible;
    const isDesktop = Platform.isDesktop;

    try {
      Platform.isDesktop = true;
      expect(isVisible()).toBe(true);
      Platform.isDesktop = false;
      expect(isVisible()).toBe(false);
    } finally {
      Platform.isDesktop = isDesktop;
    }
  });

  it('should render the banner into an emptied row element', () => {
    const tab = createTab();
    const setting = new SettingEx(tab.containerEl);
    setting.setName('Leftover');

    renderRow(tab, 0, setting);

    expect(renderBanner).toHaveBeenCalledWith(setting.settingEl);
    expect(setting.settingEl.textContent).toBe('');
  });
});

/**
 * Evaluates the banner row's `visible` predicate the way Obsidian does on every render.
 *
 * @param tab - The settings tab.
 * @returns Whether the row would be rendered.
 */
function isBannerRowVisible(tab: PluginSettingsTab): boolean {
  const isVisible = castTo<VisibleDefinition>(ensureNonNullable(tab.getSettingDefinitions()[0])).visible;
  return isVisible();
}

/**
 * Invokes one declared row's `render` callback the way Obsidian does when the tab is opened.
 *
 * @param tab - The settings tab.
 * @param index - The index of the row.
 * @param setting - The setting to render into.
 */
function renderRow(tab: PluginSettingsTab, index: number, setting: SettingEx): void {
  const definition = ensureNonNullable(tab.getSettingDefinitions()[index]);
  if (!('render' in definition)) {
    throw new Error(`The setting definition at index ${String(index)} does not render.`);
  }

  definition.render(setting, castTo<SettingGroup>(null));
}

/**
 * Reads the declared rows' names, in order.
 *
 * @param tab - The settings tab.
 * @returns The names.
 */
function settingNames(tab: PluginSettingsTab): (string | undefined)[] {
  return tab.getSettingDefinitions().map((definition) => 'name' in definition ? castTo<string>(definition.name) : undefined);
}
