# Better Markdown Links

[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-ffdd00?logo=buy-me-a-coffee&logoColor=black)](https://www.buymeacoffee.com/mnaoumov) [![GitHub release](https://img.shields.io/github/v/release/mnaoumov/obsidian-better-markdown-links)](https://github.com/mnaoumov/obsidian-better-markdown-links/releases) [![Obsidian downloads](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fobsidianmd%2Fobsidian-releases%2Fmaster%2Fcommunity-plugin-stats.json&query=%24%5B%27better-markdown-links%27%5D.downloads&label=Obsidian%20downloads)](https://community.obsidian.md/plugins/better-markdown-links) [![Minimum Obsidian version](https://img.shields.io/github/manifest-json/minAppVersion/mnaoumov/obsidian-better-markdown-links?label=Obsidian)](https://github.com/mnaoumov/obsidian-better-markdown-links/blob/main/manifest.json) [![Coverage: 100%](https://img.shields.io/badge/coverage-100%25-brightgreen)](https://github.com/mnaoumov/obsidian-better-markdown-links)

`[[Wikilinks]]` are not part of the Markdown spec, so a vault that uses them stops making sense outside [Obsidian]. Switch to Markdown links and you hit the next problem: Obsidian writes `[Title](path%20with%20space/note%20with%20space.md)`, which is unreadable, and it writes relative paths without a leading `./`, which other editors resolve differently than Obsidian does — the same link, two meanings.

This plugin makes Obsidian generate the readable, unambiguous form instead: angle brackets around paths with spaces, an explicit `./` on relative links, and tidy `file://` URLs. It can also convert the links you already have, in one note, one folder, or the whole vault — and decide for itself which style and which path form to write, rather than following Obsidian's own settings.

<!-- markdownlint-disable MD033 -->

<a href="https://github.com/mnaoumov/obsidian-better-markdown-links/blob/HEAD/images/screenshots/screenshot-desktop-1.png"><img src="images/screenshots/screenshot-desktop-1.png" alt="What you get by default: percent-escapes and bare paths" width="600"></a>

<details>
<summary>More screenshots</summary>

<div>
<a href="https://github.com/mnaoumov/obsidian-better-markdown-links/blob/HEAD/images/screenshots/screenshot-desktop-2.png"><img src="images/screenshots/screenshot-desktop-2.png" alt="Readable paths, angle brackets, an explicit ./" width="600"></a>
<a href="https://github.com/mnaoumov/obsidian-better-markdown-links/blob/HEAD/images/screenshots/screenshot-desktop-3.png"><img src="images/screenshots/screenshot-desktop-3.png" alt="Convert one note, one folder, or the whole vault" width="600"></a>
<a href="https://github.com/mnaoumov/obsidian-better-markdown-links/blob/HEAD/images/screenshots/screenshot-mobile-1.png"><img src="images/screenshots/screenshot-mobile-1.png" alt="What you get by default: percent-escapes and bare paths" width="270"></a>
<a href="https://github.com/mnaoumov/obsidian-better-markdown-links/blob/HEAD/images/screenshots/screenshot-mobile-2.png"><img src="images/screenshots/screenshot-mobile-2.png" alt="Readable paths, angle brackets, an explicit ./" width="270"></a>
<a href="https://github.com/mnaoumov/obsidian-better-markdown-links/blob/HEAD/images/screenshots/screenshot-mobile-3.png"><img src="images/screenshots/screenshot-mobile-3.png" alt="Convert one note, one folder, or the whole vault" width="270"></a>
</div>

</details>

<!-- markdownlint-enable MD033 -->

## Demo vault

**The documentation is a demo vault.** Every feature has a note that explains what it does and why you would want it, with awkward paths already in place to try it against.

**[Start reading here](<./demo-vault/00 Start.md>)** — it is plain markdown, so it works on `GitHub` with nothing installed.

A copy of the vault ships with every release. You can access it via any of the following:

1. Running the `Better Markdown Links: Open demo vault` command, on desktop. The command is not available on mobile, so use the next option there.
2. Downloading `better-markdown-links-demo-vault.zip` from the [Releases](https://github.com/mnaoumov/obsidian-better-markdown-links/releases). It unzips into a single `better-markdown-links-demo-vault-<version>` folder.
3. Browsing its source in [`demo-vault/`](./demo-vault/README.md) in this repository.

## What it does

- **Angle bracket links** — `[Title](<path with space/note.md>)` instead of `%20` noise: [01 Angle bracket links](<./demo-vault/01 Angle bracket links.md>).
- **Explicit relative links** — a leading `./`, so a relative path cannot be mistaken for an absolute one: [02 Relative links](<./demo-vault/02 Relative links.md>).
- **The `[[` autocomplete too** — a link picked from it is written in the configured form as it is inserted, not rewritten afterwards: [01 Angle bracket links](<./demo-vault/01 Angle bracket links.md>).
- **Convert what you already have** — a selection, a note, a folder or the whole vault, on command or automatically as you save: [03 Convert links](<./demo-vault/03 Convert links.md>).
- **`file://` normalization** — escaped backslashes in a `file://` link become plain forward slashes: [03 Convert links](<./demo-vault/03 Convert links.md>).
- **Force Markdown links** — whatever Obsidian's **Use `[[Wikilinks]]`** setting says, permanently or for one run: [03 Convert links](<./demo-vault/03 Convert links.md>).
- **Force a link path style** — relative, shortest or vault-absolute, whatever Obsidian's **New link format** setting says: [03 Convert links](<./demo-vault/03 Convert links.md>).
- **Demote embeds to links** — strip the `!` off every embed in a selection, a note, a folder or the vault: [04 Demote embeds](<./demo-vault/04 Demote embeds.md>).
- **Links that do not resolve** — point an alias-only wikilink at the note carrying the alias, or create the note: [03 Convert links](<./demo-vault/03 Convert links.md>).
- **Preview a folder or vault run** — every note and line it would rewrite, and every note it would create, shown before anything is written: [03 Convert links](<./demo-vault/03 Convert links.md#preview-a-folder-or-vault-run>).
- **Undo a folder or vault run with `git`** — in a vault kept in `git`, each in-folder or entire-vault run becomes one commit that the `Undo a bulk operation...` command reverts: [05 Settings](<./demo-vault/05 Settings.md#preview-and-undo>).
- **Strict link resolution** — resolve a link only relative to its note or as a vault path, never by guessing between same-named notes in other folders: [02 Relative links](<./demo-vault/02 Relative links.md#strict-resolution>).
- **Markdown links in properties work in Bases** — a filter such as `related == link("Note")` matches `related: "[Note](<Note.md>)"` as it matches a wikilink: [03 Convert links](<./demo-vault/03 Convert links.md#wikilinks-in-properties>).
- **`GitHub` heading anchors** — follow `[x](note.md#my-heading)` the way `GitHub` does, and optionally write heading links that way too: [06 GitHub heading anchors](<./demo-vault/06 GitHub heading anchors.md>).
- **Leave chosen links alone** — keep links to matching targets, such as `![[file.base]]` embeds, exactly as written while converting the rest: [03 Convert links](<./demo-vault/03 Convert links.md>).

## Integration with other plugins

- Since **5.0.0**, renames and deletes are handled by [`Advanced Rename and Delete Handler`](https://community.obsidian.md/plugins/advanced-rename-and-delete-handler), which this plugin offers to install: [05 Settings](<./demo-vault/05 Settings.md>).
- [`Advanced Metadata Cache`](https://community.obsidian.md/plugins/advanced-metadata-cache) speeds this plugin up on a large vault: its **Backlinks** module, on by default, answers backlink lookups from an index, and its **Names** module, once switched on, speeds up resolving links via aliases: [03 Convert links](<./demo-vault/03 Convert links.md>).

## See also

[My other Obsidian resources](https://mnaoumov.dev/obsidian/)

| Plugin | Features | How `Better Markdown Links` differs |
| --- | --- | --- |
| [`Alias Linker`](https://community.obsidian.md/plugins/alias-linker) | Resolves bare alias links without edits; nearest-note tie-breaking | Alternative alias handling: explicit rewrite to a unique target |
| [`Better Relative Wikilinks`](https://community.obsidian.md/plugins/better-relative-wikilinks) | Relative wikilinks only for ambiguous names | Alternative path policy: one style for all links, including Markdown |
| [`Embed Link Converter`](https://community.obsidian.md/plugins/embed-link-converter) | Image-embed syntax conversion; preview and backups; paths unchanged | Overlaps on conversion; all link paths/styles; demotes embeds to links rather than changing embed syntax |
| [`Link Converter`](https://community.obsidian.md/plugins/obsidian-link-converter) | Converts wikilink/Markdown syntax and relative, absolute or shortest paths | Broader conversion: selections/folders, angle brackets, leading `./` and automatic save-time conversion |
| [`Logseq Style Alias`](https://community.obsidian.md/plugins/logseq-style-alias) | Resolves bare alias links without edits; empty-note cleanup | Alternative alias handling: explicit rewrites; optional note creation |
| [`Markdown Heading Links`](https://community.obsidian.md/plugins/markdown-heading-links) | `GitHub`-style heading slugs in Markdown links: hover previews, navigation, `#` autocomplete in a link destination; copy-slug buttons and commands | Covers part of the same goal: writes and resolves the same slugs for every generated or converted link, behind a setting |
| [`Markdown Link Space Encoder`](https://community.obsidian.md/plugins/markdown-link-space-encoder) | Encodes selected spaces as `%20` | Alternative space handling: angle-bracketed paths; spaces preserved |
| [`Missing Link File Creator`](https://community.obsidian.md/plugins/missing-link-file-creator) | Creates notes for unresolved wikilinks in a note, selection or folder; aliases to frontmatter; per-name folder and template rules | Overlaps on creating missing notes, which here is an opt-in step of link conversion; adds alias resolution; no templates or rules |
| [`Pointificate Links`](https://community.obsidian.md/plugins/pointificate-links) | Decodes `%20`-encoded Markdown link paths into angle brackets, as they are inserted or by a command on the note | Same goal for angle brackets; adds the other path and link styles, selection, folder and vault scopes |
| [`Unresolved Link Helper`](https://community.obsidian.md/plugins/unresolved-link-helper) | Following an unresolved link asks for a title and folder, creates the note with the link text as an alias, rewrites the link | Alternative unresolved-link handling: resolves via existing aliases or creates the note during conversion, with no dialog |
| [`Update Relative Links`](https://community.obsidian.md/plugins/update-relative-links) | Repairs relative Markdown paths on moves; converts paths to relative | Overlaps on paths; other path styles and angle brackets; delegates move handling |
| [`Wikilink Helper`](https://community.obsidian.md/plugins/wikilink-helper) | Fills wikilink display text on `\|`; normalizes wikilink case to the file's real name on save or by command | Overlaps on save-time normalization: link paths regenerated from the resolved file; no display-text insertion |
| [`Wikilinks to MDLinks`](https://community.obsidian.md/plugins/wikilinks-to-mdlinks-obsidian) | Toggles the link under the cursor between wikilink and Markdown | Broader conversion scope: a selection, note, folder or vault to one style |

Last searched for similar plugins on 2026-11-23.

## For plugin developers

This plugin publishes an API, `generateMarkdownLinkExtended()`, through the [`@mnaoumov/obsidian-lib`](https://www.npmjs.com/package/@mnaoumov/obsidian-lib) plugin registry under the id `better-markdown-links`, for a plugin that wants to write the same links without re-implementing them. Copy [`api.d.ts`](./api.d.ts) and [`api-contract.ts`](./api-contract.ts) into your plugin.

Usage, the contract, versioning, and moving over from the pre-6.0.0 `generateMarkdownLink.extended()`: [Plugin API](./docs/plugin-api.md).

## Installation

The plugin is available in [the official Community Plugins repository](https://community.obsidian.md/plugins/better-markdown-links).

### Beta versions

To install the latest beta release of this plugin (regardless if it is available in [the official Community Plugins repository](https://community.obsidian.md) or not), follow these steps:

1. Ensure you have the [BRAT plugin](https://community.obsidian.md/plugins/obsidian42-brat) installed and enabled.
2. Click [Install via BRAT](https://intradeus.github.io/http-protocol-redirector?r=obsidian://brat?plugin=https://github.com/mnaoumov/obsidian-better-markdown-links).
3. An Obsidian pop-up window should appear. In the window, click the `Add plugin` button once and wait a few seconds for the plugin to install.

## Debugging

By default, debug messages for this plugin (id: `better-markdown-links`) are hidden.

If you need to enable them, refer to the [documentation](https://mnaoumov.dev/obsidian-lib/guides/debugging/).

## Changelog

All notable changes to this project will be documented in the [CHANGELOG](./CHANGELOG.md).

## Contributing

Contributions are welcome — see [CONTRIBUTING](./CONTRIBUTING.md) to get set up.

## Support

<!-- markdownlint-disable MD033 -->

<a href="https://www.buymeacoffee.com/mnaoumov" target="_blank"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me A Coffee" height="60" width="217"></a>

<!-- markdownlint-enable MD033 -->

### Filing an issue (for AI agents and humans)

Open issues through the [issue forms](https://github.com/mnaoumov/obsidian-better-markdown-links/issues/new/choose), not as blank issues.

To report a bug from inside Obsidian, run the `Better Markdown Links: Report a bug` command. It opens the bug form with the plugin version, the Obsidian version and your operating system already filled in.

Filing from the CLI or the API (`gh issue create --body`, or an AI agent filing for you) skips the form, and `gh issue create --template` cannot load an issue form. In that case, open the matching form in [`.github/ISSUE_TEMPLATE/`](https://github.com/mnaoumov/obsidian-better-markdown-links/tree/HEAD/.github/ISSUE_TEMPLATE), copy every field as a `### <label>` heading in the form's order, and fill in each one. Always state the plugin version, the Obsidian version and your operating system.

## License

© [Michael Naumov](https://github.com/mnaoumov/)

[Obsidian]: https://obsidian.md/
