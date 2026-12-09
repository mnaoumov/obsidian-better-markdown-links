/**
 * Which link style the plugin writes. Values mirror `LinkStyle` from `@mnaoumov/obsidian-lib`, so the mapping in
 * {@link PluginSettings.getLinkStyle} is a straight lookup and the value stored in `data.json` reads plainly.
 *
 * `Wikilink` is deliberately not offered: `@mnaoumov/obsidian-lib` supports it, but a plugin that exists to write
 * Markdown links any editor reads (it was named `Better Markdown Links` until 6.10.0) producing wikilinks on purpose
 * is not a mode worth shipping.
 */
export enum LinkStyleMode {
  /**
   * Always write markdown links, whatever Obsidian's `Use [[Wikilinks]]` setting says.
   */
  Markdown = 'Markdown',

  /**
   * Follow Obsidian's `Use [[Wikilinks]]` setting.
   */
  ObsidianSettingsDefault = 'ObsidianSettingsDefault',

  /**
   * Keep each link's existing wikilink-vs-markdown style.
   */
  PreserveExisting = 'PreserveExisting'
}
