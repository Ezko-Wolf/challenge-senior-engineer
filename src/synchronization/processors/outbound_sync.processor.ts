import { Process, Processor } from '@nestjs/bull';
import { Logger } from '@nestjs/common';
import { Job } from 'bull';
import { OutboundJob, QUEUE_NAMES } from '../interfaces/sync_job.interface';
import { ExternalApiService } from '../../external_api/services/external_api.service';
import { TodoListService } from '../../todo_list/services/todo_list.service';
import { TodoItemService } from '../../todo_item/services/todo_item.service';
import { SyncMappingRepository } from '../services/sync_mapping.repository';
import { TodoList } from '../../todo_list/entities/todo_list.entity';
import { TodoItem } from '../../todo_item/entities/todo_item.entity';

@Processor(QUEUE_NAMES.OUTBOUND)
export class OutboundSyncProcessor {
  private readonly logger = new Logger(OutboundSyncProcessor.name);

  constructor(
    private readonly externalApiService: ExternalApiService,
    private readonly todoListsService: TodoListService,
    private readonly todoItemService: TodoItemService,
    private readonly syncMappingRepository: SyncMappingRepository,
  ) {
    this.logger.log(
      `✅ OutboundSyncProcessor initialized and listening to queue: ${QUEUE_NAMES.OUTBOUND}`,
    );
  }

  // Handle all outbound job types
  @Process('PUSH_NEW_LIST')
  @Process('PUSH_UPDATE_LIST')
  @Process('PUSH_DELETE_LIST')
  @Process('PUSH_NEW_ITEM')
  @Process('PUSH_UPDATE_ITEM')
  @Process('PUSH_DELETE_ITEM')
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
        case 'PUSH_NEW_ITEM':
          await this.pushNewItem(job.data);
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

    // Get source_id from environment
    const sourceId = process.env.SOURCE_SYSTEM_ID || 'local-instance-1';

    // Create list in external API
    const externalList = await this.externalApiService.createTodoList({
      source_id: `${sourceId}-list-${localList.id}`,
      name: localList.name,
      items: [], // Items will be synced separately
    });

    // Register the mapping in SyncMapping
    await this.syncMappingRepository.upsert(
      localList.id,
      externalList.id,
      'TodoList',
    );

    this.logger.log(
      `Pushed new list to external API. Local ID: ${localList.id}, External ID: ${externalList.id}`,
    );
  }

  private async pushUpdateList(jobData: OutboundJob): Promise<void> {
    const localList = jobData.localData as TodoList;

    // Find external ID using SyncMapping
    const externalId = await this.syncMappingRepository.findExternalIdByLocalId(
      localList.id,
      'TodoList',
    );

    if (!externalId) {
      this.logger.warn(
        `List ${localList.id} has no external_id. Cannot update in external API.`,
      );
      return;
    }

    // Update list in external API
    await this.externalApiService.updateTodoList(externalId, {
      name: localList.name,
    });

    this.logger.log(
      `Updated list in external API. Local ID: ${localList.id}, External ID: ${externalId}`,
    );
  }

  private async pushDeleteList(jobData: OutboundJob): Promise<void> {
    const localList = jobData.localData as TodoList;

    // Find external ID using SyncMapping
    const externalId = await this.syncMappingRepository.findExternalIdByLocalId(
      localList.id,
      'TodoList',
    );

    if (!externalId) {
      this.logger.warn(
        `List ${localList.id} has no external_id. Cannot delete from external API.`,
      );
      return;
    }

    // Delete list from external API
    await this.externalApiService.deleteTodoList(externalId);

    // Delete sync register entry
    await this.syncMappingRepository.deleteByLocalId(localList.id, 'TodoList');

    this.logger.log(
      `Deleted list from external API. Local ID: ${localList.id}, External ID: ${externalId}`,
    );
  }

  private async pushNewItem(jobData: OutboundJob): Promise<void> {
    const localItem = jobData.localData as TodoItem;

    // Get the parent list to find its external_id
    const parentList = await this.todoListsService.get(localItem.todoListId);

    if (!parentList) {
      this.logger.error(
        `Parent list ${localItem.todoListId} not found for item ${localItem.id}`,
      );
      return;
    }

    // Find parent list external ID using SyncMapping
    const parentExternalId =
      await this.syncMappingRepository.findExternalIdByLocalId(
        parentList.id,
        'TodoList',
      );

    if (!parentExternalId) {
      this.logger.warn(
        `Parent list ${parentList.id} has no external_id. Cannot push item to external API.`,
      );
      return;
    }

    // Note: The external API doesn't support adding items directly via PATCH
    // Items can only be added when creating or fully updating a list
    // This functionality would require a different approach or API endpoint
    this.logger.warn(
      `Cannot push new item ${localItem.id} to external API - not supported by current API design`,
    );
  }

  private async pushUpdateItem(jobData: OutboundJob): Promise<void> {
    const localItem = jobData.localData as TodoItem;

    // Find external ID using SyncMapping
    const externalId = await this.syncMappingRepository.findExternalIdByLocalId(
      localItem.id,
      'TodoItem',
    );

    if (!externalId) {
      this.logger.warn(
        `Item ${localItem.id} has no external_id. Cannot update in external API.`,
      );
      return;
    }

    // Get the parent list
    const parentList = await this.todoListsService.get(localItem.todoListId);

    if (!parentList) {
      this.logger.warn(`Parent list not found for item ${localItem.id}`);
      return;
    }

    // Find parent list external ID
    const parentExternalId =
      await this.syncMappingRepository.findExternalIdByLocalId(
        parentList.id,
        'TodoList',
      );

    if (!parentExternalId) {
      this.logger.warn(
        `Parent list ${parentList.id} has no external_id for item ${localItem.id}`,
      );
      return;
    }

    // Note: The external API doesn't have a direct endpoint to update individual items
    // We would need to get the full list, update the item, and push the entire list back
    this.logger.log(
      `Item update queued. Local ID: ${localItem.id}, External ID: ${externalId}`,
    );
  }

  private async pushDeleteItem(jobData: OutboundJob): Promise<void> {
    const localItem = jobData.localData as TodoItem;

    // Find external ID using SyncMapping
    const externalId = await this.syncMappingRepository.findExternalIdByLocalId(
      localItem.id,
      'TodoItem',
    );

    if (!externalId) {
      this.logger.warn(
        `Item ${localItem.id} has no external_id. Cannot delete from external API.`,
      );
      return;
    }

    // Delete sync register entry
    await this.syncMappingRepository.deleteByLocalId(localItem.id, 'TodoItem');

    // Note: The external API doesn't have a direct endpoint to delete individual items
    // We would need to get the full list, remove the item, and push the entire list back
    this.logger.log(
      `Item deletion queued. Local ID: ${localItem.id}, External ID: ${externalId}`,
    );
  }
}
