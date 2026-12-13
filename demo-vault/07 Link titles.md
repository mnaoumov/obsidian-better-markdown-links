# Link titles

Obsidian gives a new link the target's file name as its text. A file name is often a date stamp, an id or a folder note's fixed name, which says little about the note. `Advanced Link Format` gives a new link the value of the note's `title` property instead:

- a wikilink gets it as its alias: `[[Release notes 2026-12|What changed in December]]`,
- a markdown link gets it as its text: `[What changed in December](<./Materials/07 Link titles/Release notes 2026-12.md>)`.

A note without the property keeps the old text: a folder note shows its folder name, any other note its file name. With the property, a wikilink whose path is longer than the name gets the name as its alias too, so it reads the same as the markdown link.

## Try it

This button writes a note holding a fresh link to [Release notes 2026-12](<./Materials/07 Link titles/Release notes 2026-12.md>) and to [the Recipes folder note](<./Materials/07 Link titles/Recipes/Recipes.md>), generated exactly the way Obsidian generates a link you type or drop. Each one shows its note's title:

```code-button
---
caption: Write fresh links to the titled notes
---
await require('/demoSetup.ts').writeTitledLinks(app);
```

Manual equivalent:

1. In any note, type `[[Release notes` and pick **Release notes 2026-12**. The link that lands shows **What changed in December**.
2. Type `[[Recipes` and pick the folder note **Recipes/Recipes**. Its link shows **Family recipes**, the title of [the folder note](<./Materials/07 Link titles/Recipes/Recipes.md>).
3. Drag [Release notes 2026-12](<./Materials/07 Link titles/Release notes 2026-12.md>) from the file explorer into a note. The dropped link carries the title as well.

## Links that already exist

The title is the default text of a NEW link only. Converting a note never adds a title to a link it already has, and never replaces the text a link already shows: `[[Release notes 2026-12]]` stays exactly that. Edit a link's text by hand to change what it shows.

## When a title changes

A link that shows a note's title keeps up with it. Change the `title` property of a note, and once you pause typing, every link to it whose text is the old title shows the new one. A note that gains a title turns links showing its file name into the title, and a note that loses its title turns them back. A link with no text of its own, such as `[[Release notes 2026-12]]`, and a link whose text is anything else are left alone.

## The setting

**Title property** in **Settings -> Community plugins -> `Advanced Link Format`** names the property to read, `title` by default. Use another property, such as `name`, or leave it empty to turn this off and go back to file names.

```code-button
---
caption: Turn link titles off
---
await require('/demoSetup.ts').changeSettings(app, { titleProperty: '' });
```

Manual equivalent: clear **Title property**. Press **Write fresh links to the titled notes** above to turn it back on.
