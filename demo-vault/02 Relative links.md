# Relative links

Obsidian can [resolve a relative path as if it were absolute](https://forum.obsidian.md/t/add-settings-to-control-link-resolution-mode/69560), so the same link behaves differently in Obsidian and in other Markdown editors. `Better Markdown Links` fixes this by making relative links explicit.

- **Should use leading dot for relative paths** (default on) prepends `./`, so a relative link reads `[Deep note](<./Targets/Nested folder/Deep note.md>)` instead of the ambiguous `[Deep note](<Targets/Nested folder/Deep note.md>)`.
- **Should use leading slash for absolute paths** (default on) prepends `/` for vault-absolute links, e.g. `[Simple note](</Targets/Simple note.md>)`.

Together these make every generated link unambiguous about whether it is relative to the current note or to the vault root.

They decide how a relative path is *written*. Whether one is written at all is Obsidian's own **New link format** setting - unless you override it with **Link path style**, described in [Forcing a link path style](<./03 Convert links.md#forcing-a-link-path-style>).

## Try it

These links are written exactly as the plugin generates them - relative, dot-prefixed, and wrapped in angle brackets where the path has spaces:

- [Deep note](<./Materials/02 Relative links/Targets/Nested folder/Deep note.md>) - two folders deep, reached with a relative path from this note.
- [Simple note](<./Materials/02 Relative links/Targets/Simple note.md>) - a shallower relative path.
- [Note with spaces](<./Materials/01 Angle bracket links/A folder with spaces/Note with spaces.md>) - a relative, dot-prefixed, angle-bracket link all at once.

Run a convert command from [03 Convert links](<./03 Convert links.md>) over an older note to see existing links rewritten into this form.

To see the plugin write such links itself, each button below forces a **Link path style** and the two leading-character settings, sets **Link style** to **Markdown** (this vault otherwise follows Obsidian's **Use `[[Wikilinks]]`**, which is on by default), and writes a note holding a fresh link to each target above, generated exactly the way Obsidian generates the link you type:

```code-button
---
caption: Write relative links with a leading dot
---
await require('/demoSetup.ts').writeLinksWithPathStyle(app, { linkPathStyleMode: 'RelativePathToTheSource', shouldUseLeadingDotForRelativePaths: true });
```

```code-button
---
caption: Write relative links without the leading dot
---
await require('/demoSetup.ts').writeLinksWithPathStyle(app, { linkPathStyleMode: 'RelativePathToTheSource', shouldUseLeadingDotForRelativePaths: false });
```

```code-button
---
caption: Write vault-absolute links with a leading slash
---
await require('/demoSetup.ts').writeLinksWithPathStyle(app, { linkPathStyleMode: 'AbsolutePathInVault', shouldUseLeadingSlashForAbsolutePaths: true });
```

Without the leading dot, `Targets/Simple note.md` could mean a folder beside this note or one at the vault root - the ambiguity the dot removes.

Manual equivalent: set **Link style** to **Markdown**, pick the **Link path style**, and toggle **Should use leading dot for relative paths** or **Should use leading slash for absolute paths** in **Settings -> Community plugins -> `Better Markdown Links`**, then type a link with `[[` in any note.

```code-button
---
caption: Back to the defaults
---
await require('/demoSetup.ts').changeSettings(app, { linkPathStyleMode: 'ObsidianSettingsDefault', linkStyleMode: 'ObsidianSettingsDefault', shouldUseLeadingDotForRelativePaths: true, shouldUseLeadingSlashForAbsolutePaths: true });
```

Manual equivalent: set **Link style** and **Link path style** back to **Obsidian settings default**, and turn both leading-character settings back on.

## Strict resolution

Writing links relative is half of it. The other half is how Obsidian *reads* them: `[[Simple note]]` reaches `Simple note.md` wherever it is in the vault, so a link can quietly lead to a different note than the one beside it. **Should resolve links strictly** (default off) makes Obsidian resolve a link only relative to the note it is in, or as an exact path from the vault root.

- `[[Simple note]]`, typed into this note, resolves today, through Obsidian's vault-wide name match. With strict resolution on it shows as unresolved, because `Simple note.md` is neither beside this note nor at the vault root.
- [Simple note](<./Materials/02 Relative links/Targets/Simple note.md>) - resolves either way, because it names the path relative to this note.

```code-button
---
caption: Turn strict resolution on
---
await require('/demoSetup.ts').changeSettings(app, { shouldResolveLinksStrictly: true, shouldResolveUniqueNamesWhenStrict: false });
```

```code-button
---
caption: Turn strict resolution off
---
await require('/demoSetup.ts').changeSettings(app, { shouldResolveLinksStrictly: false, shouldResolveUniqueNamesWhenStrict: false });
```

```code-button
---
caption: Turn strict resolution on, with unique names
---
await require('/demoSetup.ts').changeSettings(app, { shouldResolveLinksStrictly: true, shouldResolveUniqueNamesWhenStrict: true });
```

The change applies everywhere Obsidian follows a link: opening, embeds, hover previews, backlinks and the graph. Links written as a bare name to a note in another folder stop resolving, so run `Convert link paths to relative in entire vault` from [03 Convert links](<./03 Convert links.md>) before turning it on in a real vault.

**Should resolve unique names when strict** (default off) is the middle ground, for a vault where links keep arriving as bare names, typed by hand or written by an AI tool. With it on, `[[Simple note]]` resolves here even under strict resolution, because exactly one `Simple note.md` exists in this vault. So the convert commands can turn it into a path, and a rename follows it. Create a second `Simple note.md` and it goes unresolved again, rather than leading to a guess. A link with a folder in it is never searched for.

Manual equivalent: toggle **Should resolve links strictly** and **Should resolve unique names when strict** in **Settings -> Community plugins -> `Better Markdown Links`**.
