import type {
  App,
  CachedMetadata,
  FrontmatterLinkCache
} from 'obsidian';

import { castTo } from '@mnaoumov/typescript-lib/object-utils';
import { strictProxy } from '@mnaoumov/typescript-test-toolkit/strict-proxy';
import { LinkValue } from 'obsidian';
import {
  afterEach,
  describe,
  expect,
  it
} from 'vitest';

import type { PluginSettingsComponent } from '../settings/plugin-settings-component.ts';

import { PluginSettings } from '../settings/plugin-settings.ts';
import {
  BasesFrontmatterMarkdownLinkComponent,
  findFrontmatterLinkByText
} from './bases-frontmatter-markdown-link-component.ts';

/**
 * The fields of a link value the assertions read, which the mock keeps as `obsidian.d.ts` does not declare them.
 */
interface ObservedLinkValue {
  readonly data: string;
  readonly display: null | StringValueData;
  readonly sourcePath: string;
}

/**
 * The text a display value holds.
 */
interface StringValueData {
  readonly data: string;
}

const SOURCE_PATH = 'folder/source.md';
const MARKDOWN_LINK = '[Target with space](<Target with space.md>)';

const FRONTMATTER_LINKS: FrontmatterLinkCache[] = [
  { displayText: 'Target with space', key: 'related', link: 'Target with space.md', original: MARKDOWN_LINK },
  { displayText: '', key: 'other', link: 'Other.md', original: '[](Other.md)' }
];

const loadedComponents: BasesFrontmatterMarkdownLinkComponent[] = [];

function createApp(): App {
  return strictProxy<App>({
    metadataCache: castTo<App['metadataCache']>({
      getCache: (path: string): CachedMetadata | null => path === SOURCE_PATH ? { frontmatterLinks: FRONTMATTER_LINKS } : null
    })
  });
}

function loadComponent(settings: PluginSettings): App {
  const app = createApp();
  const component = new BasesFrontmatterMarkdownLinkComponent({
    app,
    pluginSettingsComponent: strictProxy<PluginSettingsComponent>({ settings })
  });
  loadedComponents.push(component);
  component.load();
  return app;
}

afterEach(() => {
  for (const component of loadedComponents.splice(0)) {
    component.unload();
  }
});

describe('findFrontmatterLinkByText', () => {
  it('should find the indexed link whose text is the property string', () => {
    expect(findFrontmatterLinkByText(createApp(), MARKDOWN_LINK, SOURCE_PATH)).toBe(FRONTMATTER_LINKS[0]);
  });

  it('should answer null for a string that is not a markdown link', () => {
    expect(findFrontmatterLinkByText(createApp(), 'plain text', SOURCE_PATH)).toBeNull();
  });

  it('should answer null for a markdown link the note does not index', () => {
    expect(findFrontmatterLinkByText(createApp(), '[x](y.md)', SOURCE_PATH)).toBeNull();
  });

  it('should answer null without a source path', () => {
    expect(findFrontmatterLinkByText(createApp(), MARKDOWN_LINK, '')).toBeNull();
  });

  it('should answer null for a note with no cache', () => {
    expect(findFrontmatterLinkByText(createApp(), MARKDOWN_LINK, 'missing.md')).toBeNull();
  });
});

describe('BasesFrontmatterMarkdownLinkComponent', () => {
  it('should read an indexed markdown property link as a link value', () => {
    const app = loadComponent(new PluginSettings());

    const value = LinkValue.parseFromString(app, MARKDOWN_LINK, SOURCE_PATH);

    expect(value).toBeInstanceOf(LinkValue);
    const linkValue = castTo<ObservedLinkValue>(value);
    expect(linkValue.data).toBe('Target with space.md');
    expect(linkValue.sourcePath).toBe(SOURCE_PATH);
    expect(linkValue.display?.data).toBe('Target with space');
  });

  it('should give a link with empty text no display', () => {
    const app = loadComponent(new PluginSettings());

    const value = castTo<ObservedLinkValue>(LinkValue.parseFromString(app, '[](Other.md)', SOURCE_PATH));

    expect(value.display).toBeNull();
  });

  it('should keep core\'s answer for a wikilink', () => {
    const app = loadComponent(new PluginSettings());

    const value = castTo<ObservedLinkValue>(LinkValue.parseFromString(app, '[[Note]]', SOURCE_PATH));

    expect(value.data).toBe('Note');
  });

  it('should answer null for a markdown link the note does not index', () => {
    const app = loadComponent(new PluginSettings());

    expect(LinkValue.parseFromString(app, '[x](y.md)', SOURCE_PATH)).toBeNull();
  });

  it('should leave core\'s null alone with the setting off', () => {
    const settings = new PluginSettings();
    settings.shouldTreatFrontmatterMarkdownLinksAsLinksInBases = false;
    const app = loadComponent(settings);

    expect(LinkValue.parseFromString(app, MARKDOWN_LINK, SOURCE_PATH)).toBeNull();
  });

  it('should restore core\'s method on unload', () => {
    const app = loadComponent(new PluginSettings());
    for (const component of loadedComponents.splice(0)) {
      component.unload();
    }

    expect(LinkValue.parseFromString(app, MARKDOWN_LINK, SOURCE_PATH)).toBeNull();
  });
});
