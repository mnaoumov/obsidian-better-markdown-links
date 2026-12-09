# Start here

Welcome to the [Advanced Link Format](https://github.com/mnaoumov/obsidian-better-markdown-links/) demo vault. The plugin was named `Better Markdown Links` before 6.10.0. It makes Obsidian generate cleaner, more portable Markdown links: it wraps paths with spaces in **angle brackets**, makes relative links explicit with a leading `./`, normalizes external `file://` links, and can convert existing links in a note, a folder, or the whole vault.

## Your first two minutes

1. Open [01 Angle bracket links](<./01 Angle bracket links.md>) and look at the link to **Note with spaces**. It reads `[Note with spaces](<A folder with spaces/Note with spaces.md>)` — readable, because the path is wrapped in angle brackets rather than littered with `%20`.
2. In any note, type `[[` and pick a note whose path has spaces. Obsidian would normally write the percent-encoded form; with this plugin you get the angle-bracket one.
3. Open [03 Convert links](<./03 Convert links.md>) and press its buttons: the first writes a note full of unconverted links, the second converts them in place. Press the first again to get the messy note back and try a different setting.

No setup is needed: the notes and folders these steps use ship in `Materials/`, and the formatting settings are documented in [05 Settings](<./05 Settings.md>).

## Explore

- [01 Angle bracket links](<./01 Angle bracket links.md>)
- [02 Relative links](<./02 Relative links.md>)
- [03 Convert links](<./03 Convert links.md>)
- [04 Demote embeds](<./04 Demote embeds.md>)
- [05 Settings](<./05 Settings.md>)
- [06 GitHub heading anchors](<./06 GitHub heading anchors.md>)
- [07 Link titles](<./07 Link titles.md>)

## Materials

`Materials/` holds the notes the walkthroughs link to, one folder per note that needs them — `Materials/01 Angle bracket links/A folder with spaces/` is the deliberately awkward path that makes angle brackets worth having. You never have to open it directly; each note links to what it needs.
