import type {
  App,
  FrontmatterLinkCache
} from 'obsidian';

import { MonkeyAroundComponent } from '@mnaoumov/obsidian-lib/components/monkey-around-component';
import { castTo } from '@mnaoumov/typescript-lib/object-utils';
import {
  LinkValue,
  StringValue
} from 'obsidian';

import type { PluginSettingsComponent } from '../settings/plugin-settings-component.ts';

interface BasesFrontmatterMarkdownLinkComponentConstructorParams {
  readonly app: App;
  readonly pluginSettingsComponent: PluginSettingsComponent;
}

/**
 * The text every markdown link holds between its text and its destination. A string without it cannot be one,
 * which keeps the lookup off the vast majority of property strings.
 */
const MARKDOWN_LINK_SEPARATOR = '](';

/**
 * Makes Bases read a markdown link in a property as a link value, as it reads a wikilink, while
 * `shouldTreatFrontmatterMarkdownLinksAsLinksInBases` is on.
 *
 * Bases turns a property string into a link value only through `LinkValue.parseFromString`, which accepts
 * `[[...]]` and nothing else, so a property holding `[Note](<Note.md>)` is a text value there and a filter such
 * as `related == link("Note")` drops the note — although Obsidian indexes that very string as a link since 1.11.
 *
 * The patch answers only where core answers `null`, and only with a link the metadata cache already indexed in
 * that note's properties, built the way core's own `LinkValue.fromReference` builds the values of
 * `file.links`. So it never parses a link of its own and never changes a value core already reads.
 */
export class BasesFrontmatterMarkdownLinkComponent extends MonkeyAroundComponent {
  private readonly app: App;
  private readonly pluginSettingsComponent: PluginSettingsComponent;

  public constructor(params: BasesFrontmatterMarkdownLinkComponentConstructorParams) {
    super();
    this.app = params.app;
    this.pluginSettingsComponent = params.pluginSettingsComponent;
  }

  public override onload(): void {
    this.registerMethodPatch({
      $object: LinkValue,
      methodName: 'parseFromString',
      patchHandler: ({
        fallback,
        originalArguments: [app, input, sourcePath]
      }) => {
        const linkValue = fallback();
        if (linkValue || !this.pluginSettingsComponent.settings.shouldTreatFrontmatterMarkdownLinksAsLinksInBases) {
          return linkValue;
        }

        const frontmatterLink = findFrontmatterLinkByText(this.app, input, sourcePath);
        if (!frontmatterLink) {
          return null;
        }

        // Core's `LinkValue` constructor, which `obsidian.d.ts` does not declare: the declared one is the inherited
        // `StringValue(value)`. Core's own `LinkValue.fromReference` calls it with exactly these arguments.
        type LinkValueConstructor = new (app: App, value: string, sourcePath: string, display: null | StringValue) => LinkValue;
        const LinkValueClass = castTo<LinkValueConstructor>(LinkValue);
        return new LinkValueClass(
          app,
          frontmatterLink.link,
          sourcePath,
          frontmatterLink.displayText ? new StringValue(frontmatterLink.displayText) : null
        );
      }
    });
  }
}

/**
 * Finds the frontmatter link a property string is, as Obsidian's own metadata cache indexed it.
 *
 * @param app - The app.
 * @param input - The property string Bases is reading.
 * @param sourcePath - The path of the note holding the property.
 * @returns The indexed link whose text is exactly `input`, or `null` when there is none.
 */
export function findFrontmatterLinkByText(app: App, input: string, sourcePath: string): FrontmatterLinkCache | null {
  if (!sourcePath || !input.includes(MARKDOWN_LINK_SEPARATOR)) {
    return null;
  }

  const frontmatterLinks = app.metadataCache.getCache(sourcePath)?.frontmatterLinks ?? [];
  return frontmatterLinks.find((link) => link.original === input) ?? null;
}
