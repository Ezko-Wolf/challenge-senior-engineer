import { Process, Processor } from '@nestjs/bull';
import { Logger } from '@nestjs/common';
import { Job } from 'bull';
import { OutboundJob, QUEUE_NAMES } from '../interfaces/sync_job.interface';
import { ExternalApiService } from '../../external_api/services/external_api.service';
import { SyncMappingService } from '../services/sync_mapping.service';
import { TodoList } from '../../todo_list/entities/todo_list.entity';
import { TodoItem } from '../../todo_item/entities/todo_item.entity';
import { ChecksumService } from '../services/checksum.service';

@Processor(QUEUE_NAMES.OUTBOUND)
export class OutboundSyncProcessor {
  private readonly logger = new Logger(OutboundSyncProcessor.name);

  constructor(
    private readonly externalApiService: ExternalApiService,
    private readonly syncMappingService: SyncMappingService,
    private readonly checkSumService: ChecksumService,
  ) {
    this.logger.log(
      `✅ OutboundSyncProcessor initialized and listening to queue: ${QUEUE_NAMES.OUTBOUND}`,
    );
  }

  @Process()
  async handleOutboundJob(job: Job<OutboundJob>): Promise<void> {
    this.logger.log(
      `Processing outbound job: ${job.data.type} for local ${job.data.entityType} ID: ${job.data.localId}`,
    );

    try {
      switch (job.data.type) {
        case 'PUSH_NEW_LIST':
          await this.pushNewList(job.data);
          break;
        case 'PUSH_UPDATE_LIST':
          await this.pushUpdateList(job.data);
          break;
        case 'PUSH_DELETE_LIST':
          await this.pushDeleteList(job.data);
          break;
        case 'PUSH_UPDATE_ITEM':
          await this.pushUpdateItem(job.data);
          break;
        case 'PUSH_DELETE_ITEM':
          await this.pushDeleteItem(job.data);
          break;
        default:
          this.logger.warn(
            `Unknown job type: ${(job.data as { type: string }).type}`,
          );
      }

      this.logger.log(
        `Successfully processed outbound job: ${job.data.type} for local ${job.data.entityType} ID: ${job.data.localId}`,
      );
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      const errorStack = error instanceof Error ? error.stack : undefined;

      this.logger.error(
        `Failed to process outbound job: ${job.data.type} for local ${job.data.entityType} ID: ${job.data.localId} - ${errorMessage}`,
        errorStack,
      );

      // Re-throw to trigger Bull's retry mechanism
      throw error;
    }
  }

  private async pushNewList(jobData: OutboundJob): Promise<void> {
    const localList = jobData.localData as TodoList;
    const sourceId = process.env.SOURCE_SYSTEM_ID || 'local-instance-1';
    const externalList = await this.externalApiService.createTodoList({
      source_id: `${sourceId}-list-${localList.id}`,
      name: localList.name,
      items: [],
    });

    const checkSync = this.checkSumService.calculateForList(localList);

    await this.syncMappingService.create(
      localList.id,
      externalList.id,
      'TodoList',
      'external-api',
      checkSync,
    );
  }

  private async pushUpdateList(jobData: OutboundJob): Promise<void> {
    const localList = jobData.localData as TodoList;
    const externalId = await this.syncMappingService.findExternalIdByLocalId(
      localList.id,
      'TodoList',
    );

    if (!externalId) {
      this.logger.warn(
        `List ${localList.id} has no external_id. Cannot update in external API.`,
      );
      return;
    }

    await this.externalApiService.updateTodoList(externalId, {
      name: localList.name,
    });

    const checksum = this.checkSumService.calculateForList(localList);
    await this.syncMappingService.updateSync(
      localList.id,
      'TodoList',
      'external-api',
      checksum,
    );
  }

  private async pushDeleteList(jobData: OutboundJob): Promise<void> {
    const localList = jobData.localData as TodoList;

    const externalId = await this.syncMappingService.findExternalIdByLocalId(
      localList.id,
      'TodoList',
    );

    if (!externalId) {
      this.logger.warn(
        `List ${localList.id} has no external_id. Cannot delete from external API.`,
      );
      return;
    }

    await this.externalApiService.deleteTodoList(externalId);
    await this.syncMappingService.deleteByLocalId(localList.id, 'TodoList');
  }

  private async pushUpdateItem(jobData: OutboundJob): Promise<void> {
    const localItem = jobData.localData as TodoItem;

    const externalId = await this.syncMappingService.findExternalIdByLocalId(
      localItem.id,
      'TodoItem',
    );

    if (!externalId) {
      this.logger.warn(
        `Item ${localItem.id} has no external_id. Cannot update in external API.`,
      );
      return;
    }

    const parentExternalId =
      await this.syncMappingService.findExternalIdByLocalId(
        localItem.todoListId,
        'TodoList',
      );

    if (!parentExternalId) {
      this.logger.warn(
        `Parent list ${localItem.todoListId} has no external_id for item ${localItem.id}`,
      );
      return;
    }

    await this.externalApiService.updateTodoItem(
      parentExternalId,
      localItem.id.toString(),
      {
        description: localItem.description,
        completed: localItem.done,
      },
    );

    const checkSync = this.checkSumService.calculateForItem(localItem);
    await this.syncMappingService.updateSync(
      localItem.id,
      'TodoItem',
      'external-api',
      checkSync,
    );
  }

  private async pushDeleteItem(jobData: OutboundJob): Promise<void> {
    const localItem = jobData.localData as TodoItem;

    const externalItemId =
      await this.syncMappingService.findExternalIdByLocalId(
        localItem.id,
        'TodoItem',
      );
    const externalListId =
      await this.syncMappingService.findExternalIdByLocalId(
        localItem.todoListId,
        'TodoList',
      );

    if (!externalItemId || !externalListId) {
      this.logger.warn(
        `Item ${localItem.id} in List ${externalListId} has no external_id. Cannot delete from external API.`,
      );
      return;
    }

    await this.externalApiService.deleteTodoItem(
      externalListId,
      externalItemId,
    );
    await this.syncMappingService.deleteByLocalId(localItem.id, 'TodoItem');
  }
}
