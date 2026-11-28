import type { ActiveFileProvider } from '@mnaoumov/obsidian-lib/active-file-provider';
import type {
  CommandHandler,
  CommandHandlerRegistrationContext
} from '@mnaoumov/obsidian-lib/command-handlers/command-handler';
import type { BulkOperationCommitComponent } from '@mnaoumov/obsidian-lib/components/bulk-operation-commit-component';
import type {
  FileMenuEventHandler,
  FilesMenuEventHandler,
  MarkdownViewportMenuEventHandler
} from '@mnaoumov/obsidian-lib/menu-event-registrar';
import type { DisposableEx } from '@mnaoumov/typescript-lib/disposable';
import type {
  App as AppOriginal,
  Menu as MenuOriginal,
  TFile,
  TFolder as TFolderOriginal
} from 'obsidian';

import { castTo } from '@mnaoumov/typescript-lib/object-utils';
import { strictProxy } from '@mnaoumov/typescript-test-toolkit/strict-proxy';
import {
  App,
  TFolder
} from 'obsidian-test-mocks/obsidian';
import {
  beforeEach,
  describe,
  expect,
  it,
  vi
} from 'vitest';

import type { EmbedDemoter } from '../../conversion/embed-demoter.ts';

import { DemoteEmbedsInFolderCommandHandler } from './demote-embeds-in-folder-command-handler.ts';

let app: AppOriginal;

const PLANNED_NOTES: readonly TFile[] = [strictProxy<TFile>({ path: 'planned.md' })];

describe('DemoteEmbedsInFolderCommandHandler', () => {
  let demoteEmbedsInFolder: ReturnType<typeof vi.fn<EmbedDemoter['demoteEmbedsInFolder']>>;
  let previewDemotionInFolder: ReturnType<typeof vi.fn<EmbedDemoter['previewDemotionInFolder']>>;
  let fileMenuHandlers: FileMenuEventHandler[];
  let handler: DemoteEmbedsInFolderCommandHandler;
  let runBulkOperation: ReturnType<typeof vi.fn<BulkOperationCommitComponent['runBulkOperation']>>;

  beforeEach(async () => {
    vi.clearAllMocks();
    app = App.createConfigured__().asOriginalType__();
    demoteEmbedsInFolder = vi.fn<EmbedDemoter['demoteEmbedsInFolder']>().mockResolvedValue(undefined);
    previewDemotionInFolder = vi.fn<EmbedDemoter['previewDemotionInFolder']>().mockResolvedValue(PLANNED_NOTES);
    const embedDemoter = strictProxy<EmbedDemoter>({ demoteEmbedsInFolder, previewDemotionInFolder });
    runBulkOperation = vi.fn<BulkOperationCommitComponent['runBulkOperation']>(async (params) => await params.operation());
    const bulkOperationCommitComponent = strictProxy<BulkOperationCommitComponent>({ runBulkOperation: castTo(runBulkOperation) });
    handler = new DemoteEmbedsInFolderCommandHandler({ bulkOperationCommitComponent, embedDemoter });

    fileMenuHandlers = [];
    const activeFileProvider: ActiveFileProvider = { getActiveFile: () => null };
    const context: CommandHandlerRegistrationContext = {
      activeFileProvider,
      menuEventRegistrar: {
        registerEditorMenuEventHandler: vi.fn(),
        registerFileMenuEventHandler: (menuHandler: FileMenuEventHandler): DisposableEx => {
          fileMenuHandlers.push(menuHandler);
          return strictProxy<DisposableEx>({});
        },
        registerFilesMenuEventHandler: (_menuHandler: FilesMenuEventHandler): DisposableEx => {
          // The handler under test does not use the multi-folder menu.
          return strictProxy<DisposableEx>({});
        },
        registerMarkdownViewportMenuEventHandler: (_menuHandler: MarkdownViewportMenuEventHandler): DisposableEx => {
          // The handler under test does not use the readable-line-length margin menu.
          return strictProxy<DisposableEx>({});
        }
      },
      pluginName: 'Better Markdown Links'
    };
    // Call through the base `CommandHandler` type, whose `onRegistered` accurately declares an awaitable `Promise`-like return that the `AbstractFileCommandHandler` types narrow to `void`.
    await castTo<CommandHandler>(handler).onRegistered(context);
  });

  it('should create an instance', () => {
    expect(handler).toBeInstanceOf(DemoteEmbedsInFolderCommandHandler);
  });

  it('should always add to the folder menu', () => {
    const folder = createFolder();
    const addItem = vi.fn();
    const menu = strictProxy<MenuOriginal>({
      addItem,
      setSectionSubmenu: vi.fn()
    });

    fileMenuHandlers[0]?.(menu, folder, 'file-explorer-context-menu');

    expect(addItem).toHaveBeenCalledOnce();
  });

  it('should always allow executing for a folder', () => {
    const folder = createFolder();
    const addItem = vi.fn();
    const menu = strictProxy<MenuOriginal>({
      addItem,
      setSectionSubmenu: vi.fn()
    });

    fileMenuHandlers[0]?.(menu, folder, 'file-explorer-context-menu');

    // The item is only added when both shouldAddToFolderMenu and canExecuteFolder return true.
    expect(addItem).toHaveBeenCalledOnce();
  });

  it('should demote embeds in the folder on executeFolder', async () => {
    const folder = createFolder();
    const menu = strictProxy<MenuOriginal>({ setSectionSubmenu: vi.fn() });
    const addItem = vi.fn((callback: (item: unknown) => void) => {
      const item = {
        onClick: vi.fn((clickCallback: () => void) => {
          clickCallback();
          return item;
        }),
        setIcon: vi.fn().mockReturnThis(),
        setSection: vi.fn().mockReturnThis(),
        setTitle: vi.fn().mockReturnThis()
      };
      callback(item);
      return menu;
    });
    Object.assign(menu, { addItem });

    fileMenuHandlers[0]?.(menu, folder, 'file-explorer-context-menu');

    await vi.waitFor(() => {
      expect(previewDemotionInFolder).toHaveBeenCalledExactlyOnceWith({ folder });
      expect(demoteEmbedsInFolder).toHaveBeenCalledExactlyOnceWith({ folder, notes: PLANNED_NOTES });
      expect(runBulkOperation).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ summary: 'Demote embeds to links in some/folder' }));
    });
  });
  it('should run nothing when the preview is cancelled', async () => {
    previewDemotionInFolder.mockResolvedValue(null);
    const folder = createFolder();
    const menu = strictProxy<MenuOriginal>({ setSectionSubmenu: vi.fn() });
    const addItem = vi.fn((callback: (item: unknown) => void) => {
      const item = {
        onClick: vi.fn((clickCallback: () => void) => {
          clickCallback();
          return item;
        }),
        setIcon: vi.fn().mockReturnThis(),
        setSection: vi.fn().mockReturnThis(),
        setTitle: vi.fn().mockReturnThis()
      };
      callback(item);
      return menu;
    });
    Object.assign(menu, { addItem });

    fileMenuHandlers[0]?.(menu, folder, 'file-explorer-context-menu');

    await vi.waitFor(() => {
      expect(previewDemotionInFolder).toHaveBeenCalledOnce();
    });
    expect(demoteEmbedsInFolder).not.toHaveBeenCalled();
    expect(runBulkOperation).not.toHaveBeenCalled();
  });

  function createFolder(): TFolderOriginal {
    return TFolder.create__(castTo(app.vault), 'some/folder').asOriginalType2__();
  }
});
