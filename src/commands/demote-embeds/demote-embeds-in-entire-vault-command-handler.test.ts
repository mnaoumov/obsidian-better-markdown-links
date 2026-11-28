import type { BulkOperationCommitComponent } from '@mnaoumov/obsidian-lib/components/bulk-operation-commit-component';
import type {
  App as AppOriginal,
  TFile
} from 'obsidian';

import { castTo } from '@mnaoumov/typescript-lib/object-utils';
import { strictProxy } from '@mnaoumov/typescript-test-toolkit/strict-proxy';
import { App } from 'obsidian-test-mocks/obsidian';
import {
  beforeEach,
  describe,
  expect,
  it,
  vi
} from 'vitest';

import type { EmbedDemoter } from '../../conversion/embed-demoter.ts';

import { DemoteEmbedsInEntireVaultCommandHandler } from './demote-embeds-in-entire-vault-command-handler.ts';

const PLANNED_NOTES: readonly TFile[] = [strictProxy<TFile>({ path: 'planned.md' })];

describe('DemoteEmbedsInEntireVaultCommandHandler', () => {
  let app: AppOriginal;
  let demoteEmbedsInFolder: ReturnType<typeof vi.fn<EmbedDemoter['demoteEmbedsInFolder']>>;
  let previewDemotionInFolder: ReturnType<typeof vi.fn<EmbedDemoter['previewDemotionInFolder']>>;
  let handler: DemoteEmbedsInEntireVaultCommandHandler;
  let runBulkOperation: ReturnType<typeof vi.fn<BulkOperationCommitComponent['runBulkOperation']>>;

  beforeEach(() => {
    app = App.createConfigured__().asOriginalType__();
    demoteEmbedsInFolder = vi.fn<EmbedDemoter['demoteEmbedsInFolder']>().mockResolvedValue(undefined);
    previewDemotionInFolder = vi.fn<EmbedDemoter['previewDemotionInFolder']>().mockResolvedValue(PLANNED_NOTES);
    const embedDemoter = strictProxy<EmbedDemoter>({ demoteEmbedsInFolder, previewDemotionInFolder });
    runBulkOperation = vi.fn<BulkOperationCommitComponent['runBulkOperation']>(async (params) => await params.operation());
    const bulkOperationCommitComponent = strictProxy<BulkOperationCommitComponent>({ runBulkOperation: castTo(runBulkOperation) });
    handler = new DemoteEmbedsInEntireVaultCommandHandler({ app, bulkOperationCommitComponent, embedDemoter });
  });

  it('should create an instance', () => {
    expect(handler).toBeInstanceOf(DemoteEmbedsInEntireVaultCommandHandler);
  });

  it('should demote embeds in the vault root folder on execute', async () => {
    const root = app.vault.getRoot();
    handler.buildCommand().checkCallback?.(false);

    await vi.waitFor(() => {
      expect(previewDemotionInFolder).toHaveBeenCalledExactlyOnceWith({ folder: root });
      expect(demoteEmbedsInFolder).toHaveBeenCalledExactlyOnceWith({ folder: root, notes: PLANNED_NOTES });
      expect(runBulkOperation).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ summary: 'Demote embeds to links in entire vault' }));
    });
  });
  it('should run nothing when the preview is cancelled', async () => {
    previewDemotionInFolder.mockResolvedValue(null);
    handler.buildCommand().checkCallback?.(false);

    await vi.waitFor(() => {
      expect(previewDemotionInFolder).toHaveBeenCalledOnce();
    });
    expect(demoteEmbedsInFolder).not.toHaveBeenCalled();
    expect(runBulkOperation).not.toHaveBeenCalled();
  });
});
