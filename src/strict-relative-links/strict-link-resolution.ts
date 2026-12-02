import type {
  App,
  TFile,
  Vault
} from 'obsidian';

import { isFile } from '@mnaoumov/obsidian-lib/file-system';
import { join } from '@mnaoumov/typescript-lib/path';

interface ResolveLinkPathStrictlyParams {
  /**
   * The app whose vault to look the files up in.
   */
  readonly app: App;

  /**
   * The link path, without its subpath.
   */
  readonly linkPath: string;

  /**
   * Whether a bare name neither lookup finds still resolves when exactly one file in the vault has that name.
   */
  readonly shouldResolveUniqueNames: boolean;

  /**
   * The path of the note holding the link.
   */
  readonly sourcePath: string;
}

/**
 * Resolves a link path the strict way: relative to the folder of the note holding the link, else as an exact
 * vault path, and never by guessing between same-named files elsewhere, which is what core falls back to.
 *
 * - `[[issues]]` in `projects/a/note.md` reaches `projects/a/issues.md`, else `issues.md` at the vault root,
 *   and nothing else, however many other `issues.md` the vault holds. With `shouldResolveUniqueNames`, it
 *   also reaches the one `issues.md` the vault holds in any other folder, but never one of several.
 * - `[[./issues]]` and `[[../issues]]` are relative only, as core reads them too.
 * - `[[/folder/issues]]` is a vault path only.
 *
 * Both lookups try the path as written and then with `.md`, and match the path case-insensitively, as core does.
 *
 * @param params - The parameters for resolving the link path.
 * @returns The resolved files (none or one), or `null` to leave the lookup to core: a link with no path, which
 * links the note to itself, and a lookup with no source note, which is a name lookup rather than a link.
 */
export function resolveLinkPathStrictly(params: ResolveLinkPathStrictlyParams): null | TFile[] {
  const { app, linkPath, shouldResolveUniqueNames, sourcePath } = params;
  if (!linkPath || !sourcePath) {
    return null;
  }

  for (const candidatePath of getCandidatePaths(linkPath, sourcePath)) {
    const file = findFile(app.vault, candidatePath) ?? findFile(app.vault, `${candidatePath}.md`);
    if (file) {
      return [file];
    }
  }

  return shouldResolveUniqueNames ? findFileByUniqueName(app, linkPath) : [];
}

function findFile(vault: Vault, path: string): null | TFile {
  const file = vault.getFileByPath(path) ?? vault.getAbstractFileByPathInsensitive(path);
  return isFile(file) ? file : null;
}

/**
 * Finds the one file a bare name names. As in core, a name is tried as written only when it contains a dot,
 * and with `.md` only when that finds nothing.
 *
 * @param app - The app whose file names to look up.
 * @param linkPath - The link path, without its subpath.
 * @returns The only file with that name, or none: several files have it, no file has it, or the link is a path.
 */
function findFileByUniqueName(app: App, linkPath: string): TFile[] {
  if (linkPath.includes('/')) {
    return [];
  }

  const { uniqueFileLookup } = app.metadataCache;
  const name = linkPath.toLowerCase();
  const filesNamedAsWritten = name.includes('.') ? uniqueFileLookup.get(name) : null;
  const files = filesNamedAsWritten ?? uniqueFileLookup.get(`${name}.md`) ?? [];
  return files.length === 1 ? [...files] : [];
}

function getCandidatePaths(linkPath: string, sourcePath: string): string[] {
  if (linkPath.startsWith('/')) {
    return [linkPath.slice(1)];
  }

  const slashIndex = sourcePath.lastIndexOf('/');
  const folderPath = slashIndex === -1 ? '' : sourcePath.slice(0, slashIndex);
  const relativePath = join(folderPath, linkPath);
  const candidatePaths = relativePath === '..' || relativePath.startsWith('../') ? [] : [relativePath];

  if (!linkPath.startsWith('./') && !linkPath.startsWith('../') && !candidatePaths.includes(linkPath)) {
    candidatePaths.push(linkPath);
  }

  return candidatePaths;
}
