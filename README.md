# Advanced Link Format

[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-ffdd00?logo=buy-me-a-coffee&logoColor=black)](https://www.buymeacoffee.com/mnaoumov) [![GitHub release](https://img.shields.io/github/v/release/mnaoumov/obsidian-better-markdown-links)](https://github.com/mnaoumov/obsidian-better-markdown-links/releases) [![Obsidian downloads](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fobsidianmd%2Fobsidian-releases%2Fmaster%2Fcommunity-plugin-stats.json&query=%24%5B%27better-markdown-links%27%5D.downloads&label=Obsidian%20downloads)](https://community.obsidian.md/plugins/better-markdown-links) [![Minimum Obsidian version](https://img.shields.io/github/manifest-json/minAppVersion/mnaoumov/obsidian-better-markdown-links?label=Obsidian)](https://github.com/mnaoumov/obsidian-better-markdown-links/blob/main/manifest.json) [![Coverage: 100%](https://img.shields.io/badge/coverage-100%25-brightgreen)](https://github.com/mnaoumov/obsidian-better-markdown-links)

Formats new and existing links: angle brackets, relative paths with `./`, Markdown style, link text from a title property. Converts links in bulk, demotes embeds to links, and resolves links strictly or by `GitHub` heading anchors.

Formerly named `Better Markdown Links`: the plugin id `better-markdown-links`, your settings and your hotkeys stay the same.

<!-- markdownlint-disable MD033 -->

<a href="https://github.com/mnaoumov/obsidian-better-markdown-links/blob/HEAD/images/films/convert-links.mp4"><picture><source media="(prefers-reduced-motion: reduce)" srcset="https://raw.githubusercontent.com/mnaoumov/obsidian-better-markdown-links/HEAD/images/films/convert-links.png"><img src="images/films/convert-links.gif" alt="The Convert links in current file command rewrites a note's percent-escaped links and wikilink into angle-bracket links with a leading ./, and a link then picked from the [[ autocomplete comes out the same way" width="600"></picture></a>

<!-- markdownlint-enable MD033 -->

- Readable links: `[Title](<path with spaces/note.md>)` instead of `%20` noise.
- Relative links with a leading `./`, which no other editor mistakes for a vault path.
- The same form for every new link, including one picked from the `[[` autocomplete.
- Existing links converted in a selection, a note, a folder or the whole vault, on command or as you save.

## Quick start

1. Install the plugin from [the official Community Plugins repository](https://community.obsidian.md/plugins/better-markdown-links) and enable it.
2. Run `Advanced Link Format: Convert links in current file` on a note with Markdown links, and see them rewritten.

The documentation is an interactive demo vault, with awkward paths already in place to try each feature against. You can open it by:

1. [Browsing it online](https://mnaoumov.dev/obsidian-better-markdown-links/), with nothing installed.
2. Running the `Advanced Link Format: Open demo vault` command, on desktop.
3. Downloading `better-markdown-links-demo-vault.zip` from the [Releases](https://github.com/mnaoumov/obsidian-better-markdown-links/releases).

## Feature tour

### Angle bracket links

Obsidian writes a path with spaces as `Notes%20with%20spaces/first%20chapter.md`. With this plugin it writes `<./Notes with spaces/first chapter.md>`, a form the Markdown spec allows and Obsidian reads but never writes on its own. Every link Obsidian generates takes it, including one picked from the `[[` autocomplete.

<!-- markdownlint-disable MD033 -->

<a href="https://github.com/mnaoumov/obsidian-better-markdown-links/blob/HEAD/images/screenshots/screenshot-desktop-2.png"><img src="images/screenshots/screenshot-desktop-2.png" alt="Readable paths, angle brackets, an explicit ./" width="600"></a>

<!-- markdownlint-enable MD033 -->

More: [Angle bracket links](https://mnaoumov.dev/obsidian-better-markdown-links/guides/angle-bracket-links/)

### Relative links

Obsidian writes a relative path with no leading `./`, which other editors read as a path from the vault root. This plugin adds the `./`, so the link means the same thing everywhere. Strict resolution, an option, makes Obsidian follow links the same way: relative to the note or as a vault path, never by guessing between same-named notes.

More: [Relative links](https://mnaoumov.dev/obsidian-better-markdown-links/guides/relative-links/)

### Convert links

Convert the links already in a selection, a note, a folder or the whole vault, on command or automatically as you save. A folder or vault run shows every line it would rewrite before it writes anything, and in a vault kept in `git` it becomes one commit you can undo. The same commands can force Markdown links or a path style whatever Obsidian's own settings say, resolve links by alias or create the missing notes, leave chosen links alone, and strip the `!` off embeds so an embedded note or image becomes a plain link.

<!-- markdownlint-disable MD033 -->

<a href="https://github.com/mnaoumov/obsidian-better-markdown-links/blob/HEAD/images/screenshots/screenshot-desktop-3.png"><img src="images/screenshots/screenshot-desktop-3.png" alt="Convert one note, one folder, or the whole vault" width="600"></a>

<!-- markdownlint-enable MD033 -->

More: [Convert links](https://mnaoumov.dev/obsidian-better-markdown-links/guides/convert-links/), [Demote embeds](https://mnaoumov.dev/obsidian-better-markdown-links/guides/demote-embeds/)

### `GitHub` heading anchors

Follow `[x](note.md#my-heading)` the way `GitHub` does, and optionally write heading links that way too, so they work on `GitHub` and in Obsidian alike.

More: [GitHub heading anchors](https://mnaoumov.dev/obsidian-better-markdown-links/guides/github-heading-anchors/)

### Link titles

A new link shows the note's `title` property rather than its file name: `[[2026-12-01|What changed in December]]`, `[What changed in December](<2026-12-01.md>)`. The property is a setting, and links you already have keep their text.

More: [Link titles](https://mnaoumov.dev/obsidian-better-markdown-links/guides/link-titles/)

## Documentation

- [Documentation](https://mnaoumov.dev/obsidian-better-markdown-links/): the demo vault as a website, one guide per feature.
- [Settings](https://mnaoumov.dev/obsidian-better-markdown-links/guides/settings/): every option, and the rename and delete handling that moved to [`Advanced Rename and Delete Handler`](https://community.obsidian.md/plugins/advanced-rename-and-delete-handler) in 5.0.0.
- [Markdown links in properties](https://mnaoumov.dev/obsidian-better-markdown-links/guides/convert-links/#wikilinks-in-properties): why property wikilinks stay wikilinks by default, and how Bases matches a Markdown link like a wikilink.
- [For plugin developers](https://github.com/mnaoumov/obsidian-better-markdown-links/blob/HEAD/docs/plugin-api.md): the `generateMarkdownLinkExtended()` API, declared in `api.d.ts` and `api-contract.ts`.
- [Debugging](https://mnaoumov.dev/obsidian-lib/guides/debugging/): debug messages for this plugin (id: `better-markdown-links`) are hidden by default.
- [Changelog](https://github.com/mnaoumov/obsidian-better-markdown-links/blob/HEAD/CHANGELOG.md)
- [Contributing](https://github.com/mnaoumov/obsidian-better-markdown-links/blob/HEAD/CONTRIBUTING.md)
- [Beta versions](https://github.com/mnaoumov/obsidian-better-markdown-links/releases): install the latest beta with [BRAT](https://community.obsidian.md/plugins/obsidian42-brat), by clicking [Install via BRAT](https://intradeus.github.io/http-protocol-redirector?r=obsidian://brat?plugin=https://github.com/mnaoumov/obsidian-better-markdown-links).

## See also

[My other Obsidian resources](https://mnaoumov.dev/obsidian/)

| Plugin | Features | How `Advanced Link Format` differs |
| --- | --- | --- |
| [`Alias Linker`](https://community.obsidian.md/plugins/alias-linker) | Resolves bare alias links without edits; nearest-note tie-breaking | Alternative alias handling: explicit rewrite to a unique target |
| [`Better Relative Wikilinks`](https://community.obsidian.md/plugins/better-relative-wikilinks) | Relative wikilinks only for ambiguous names | Alternative path policy: one style for all links, including Markdown |
| [`Embed Link Converter`](https://community.obsidian.md/plugins/embed-link-converter) | Image-embed syntax conversion; preview and backups; paths unchanged | Overlaps on conversion; all link paths/styles; demotes embeds to links rather than changing embed syntax |
| [`Link Converter`](https://community.obsidian.md/plugins/obsidian-link-converter) | Converts wikilink/Markdown syntax and relative, absolute or shortest paths | Broader conversion: selections/folders, angle brackets, leading `./` and automatic save-time conversion |
| [`Link Formatter`](https://community.obsidian.md/plugins/link-formatter) | Formats a block of pasted links into a clean Markdown list | Different subject: the paths and syntax of links to notes and files, not lists of web links |
| [`Logseq Style Alias`](https://community.obsidian.md/plugins/logseq-style-alias) | Resolves bare alias links without edits; empty-note cleanup | Alternative alias handling: explicit rewrites; optional note creation |
| [`Markdown Heading Links`](https://community.obsidian.md/plugins/markdown-heading-links) | `GitHub`-style heading slugs in Markdown links: hover previews, navigation, `#` autocomplete in a link destination; copy-slug buttons and commands | Covers part of the same goal: writes and resolves the same slugs for every generated or converted link, behind a setting |
| [`Markdown Link Space Encoder`](https://community.obsidian.md/plugins/markdown-link-space-encoder) | Encodes selected spaces as `%20` | Alternative space handling: angle-bracketed paths; spaces preserved |
| [`Missing Link File Creator`](https://community.obsidian.md/plugins/missing-link-file-creator) | Creates notes for unresolved wikilinks in a note, selection or folder; aliases to frontmatter; per-name folder and template rules | Overlaps on creating missing notes, which here is an opt-in step of link conversion; adds alias resolution; no templates or rules |
| [`Pointificate Links`](https://community.obsidian.md/plugins/pointificate-links) | Decodes `%20`-encoded Markdown link paths into angle brackets, as they are inserted or by a command on the note | Same goal for angle brackets; adds the other path and link styles, selection, folder and vault scopes |
| [`Smart Link Formatter`](https://community.obsidian.md/plugins/smart-link-formatter) | Fetches page titles for pasted web links | Different subject: rewrites links to notes and files in the vault; fetches nothing from the web |
| [`Unresolved Link Helper`](https://community.obsidian.md/plugins/unresolved-link-helper) | Following an unresolved link asks for a title and folder, creates the note with the link text as an alias, rewrites the link | Alternative unresolved-link handling: resolves via existing aliases or creates the note during conversion, with no dialog |
| [`Update Relative Links`](https://community.obsidian.md/plugins/update-relative-links) | Repairs relative Markdown paths on moves; converts paths to relative | Overlaps on paths; other path styles and angle brackets; delegates move handling |
| [`Wikilink Helper`](https://community.obsidian.md/plugins/wikilink-helper) | Fills wikilink display text on `\|`; normalizes wikilink case to the file's real name on save or by command | Overlaps on save-time normalization: link paths regenerated from the resolved file; no display-text insertion |
| [`Wikilinks to MDLinks`](https://community.obsidian.md/plugins/wikilinks-to-mdlinks-obsidian) | Toggles the link under the cursor between wikilink and Markdown | Broader conversion scope: a selection, note, folder or vault to one style |

Last searched for similar plugins on 2026-11-23.

## Support

<!-- markdownlint-disable MD033 -->

<a href="https://www.buymeacoffee.com/mnaoumov" target="_blank"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me A Coffee" height="60" width="217"></a>

<!-- markdownlint-enable MD033 -->

### Filing an issue (for AI agents and humans)

Open issues through the [issue forms](https://github.com/mnaoumov/obsidian-better-markdown-links/issues/new/choose), not as blank issues.

To report a bug from inside Obsidian, run the `Advanced Link Format: Report a bug` command. It opens the bug form with the plugin version, the Obsidian version and your operating system already filled in.

Filing from the CLI or the API (`gh issue create --body`, or an AI agent filing for you) skips the form, and `gh issue create --template` cannot load an issue form. In that case, open the matching form in [`.github/ISSUE_TEMPLATE/`](https://github.com/mnaoumov/obsidian-better-markdown-links/tree/HEAD/.github/ISSUE_TEMPLATE), copy every field as a `### <label>` heading in the form's order, and fill in each one. Always state the plugin version, the Obsidian version and your operating system.

## License

© [Michael Naumov](https://github.com/mnaoumov/)
