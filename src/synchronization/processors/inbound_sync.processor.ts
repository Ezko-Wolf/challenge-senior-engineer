import { Process, Processor } from '@nestjs/bull';
import { Logger } from '@nestjs/common';
import { Job } from 'bull';
import { InboundJob, QUEUE_NAMES } from '../interfaces/sync_job.interface';
import { TodoListService } from '../../todo_list/services/todo_list.service';
import { TodoItemService } from '../../todo_item/services/todo_item.service';
import { SyncMappingRepository } from '../services/sync_mapping.repository';
import { ConflictResolutionService } from '../services/conflict_resolution.service';
import { ChecksumService } from '../services/checksum.service';
import { ExternalTodoList } from '../../external_api/interfaces/external_todo_list.interface';
import { ExternalTodoItem } from '../../external_api/interfaces/external_todo_item.interface';

@Processor(QUEUE_NAMES.INBOUND)
export class InboundSyncProcessor {
  private readonly logger = new Logger(InboundSyncProcessor.name);

  constructor(
    private readonly todoListsService: TodoListService,
    private readonly todoItemService: TodoItemService,
    private readonly syncMappingRepository: SyncMappingRepository,
    private readonly conflictResolutionService: ConflictResolutionService,
    private readonly checksumService: ChecksumService,
  ) {
    this.logger.log(
      `✅ InboundSyncProcessor initialized and listening to queue: ${QUEUE_NAMES.INBOUND}`,
    );
  }

  // Handle all inbound job types
  @Process('CREATE_LOCAL_LIST')
  @Process('UPDATE_LOCAL_LIST')
  @Process('DELETE_LOCAL_LIST')
  @Process('CREATE_LOCAL_ITEM')
  @Process('UPDATE_LOCAL_ITEM')
  @Process('DELETE_LOCAL_ITEM')
  async handleInboundJob(job: Job<InboundJob>): Promise<void> {
    this.logger.log(
      `Processing inbound job: ${job.data.type} for external ID: ${job.data.externalId}`,
    );

    try {
      switch (job.data.type) {
        case 'CREATE_LOCAL_LIST':
          await this.createLocalList(job.data);
          break;
        case 'UPDATE_LOCAL_LIST':
          await this.updateLocalList(job.data);
          break;
        case 'DELETE_LOCAL_LIST':
          await this.deleteLocalList(job.data);
          break;
        case 'CREATE_LOCAL_ITEM':
          await this.createLocalItem(job.data);
          break;
        case 'UPDATE_LOCAL_ITEM':
          await this.updateLocalItem(job.data);
          break;
        case 'DELETE_LOCAL_ITEM':
          await this.deleteLocalItem(job.data);
          break;
        default:
          this.logger.warn(
            `Unknown job type: ${(job.data as { type: string }).type}`,
          );
      }

      this.logger.log(
        `Successfully processed inbound job: ${job.data.type} for external ID: ${job.data.externalId}`,
      );
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      const errorStack = error instanceof Error ? error.stack : undefined;

      this.logger.error(
        `Failed to process inbound job: ${job.data.type} for external ID: ${job.data.externalId} - ${errorMessage}`,
        errorStack,
      );

      // Re-throw to trigger Bull's retry mechanism
      throw error;
    }
  }

  private async createLocalList(jobData: InboundJob): Promise<void> {
    const externalList = jobData.externalData as ExternalTodoList;

    // Check if list already exists by external_id using SyncMapping
    const existingLocalId =
      await this.syncMappingRepository.findLocalIdByExternalId(
        externalList.id,
        'TodoList',
      );

    if (existingLocalId) {
      this.logger.warn(
        `List with external_id ${externalList.id} already exists locally with id ${existingLocalId}`,
      );
      return;
    }

    // Create the list
    const newList = await this.todoListsService.create({
      name: externalList.name,
    });

    // Calculate checksum for the external list
    const checkSync = this.checksumService.calculateForList(externalList);

    // Register the mapping in SyncMapping
    await this.syncMappingRepository.upsert(
      newList.id,
      externalList.id,
      'TodoList',
      'external-api',
      checkSync,
    );

    this.logger.log(
      `Created local list with id ${newList.id} from external id ${externalList.id}`,
    );

    // Create items if any
    if (externalList.items && externalList.items.length > 0) {
      for (const item of externalList.items) {
        const newItem = await this.todoItemService.create({
          title: item.description,
          description: item.description,
          done: item.completed,
          todoListId: newList.id,
        });

        // Calculate checksum for the external item
        const itemCheckSync = this.checksumService.calculateForItem(item);

        // Register the item mapping in SyncMapping
        await this.syncMappingRepository.upsert(
          newItem.id,
          item.id,
          'TodoItem',
          'external-api',
          itemCheckSync,
        );
      }
      this.logger.log(
        `Created ${externalList.items.length} items for list ${newList.id}`,
      );
    }
  }

  private async updateLocalList(jobData: InboundJob): Promise<void> {
    const externalList = jobData.externalData as ExternalTodoList;

    // Find local list by external_id using SyncMapping
    const localId = await this.syncMappingRepository.findLocalIdByExternalId(
      externalList.id,
      'TodoList',
    );

    if (!localId) {
      this.logger.warn(
        `List with external_id ${externalList.id} not found locally. Creating it instead.`,
      );
      await this.createLocalList(jobData);
      return;
    }

    // Get local list to check for conflicts
    const localList = await this.todoListsService.get(localId);
    if (!localList) {
      this.logger.warn(`Local list ${localId} not found, creating instead`);
      await this.createLocalList(jobData);
      return;
    }

    // Get sync register to check last sync time
    const syncRegister = await this.syncMappingRepository.findByLocalId(
      localId,
      'TodoList',
    );

    if (syncRegister) {
      // Check for conflict
      const hasConflict = this.conflictResolutionService.hasConflict(
        localList.updated_at,
        new Date(externalList.updated_at),
        syncRegister.lastSyncedAt,
      );

      if (hasConflict) {
        // Resolve conflict using Last-Write-Wins
        const resolution = this.conflictResolutionService.resolveConflict(
          localList,
          externalList,
        );

        if (resolution === 'keep_local') {
          this.logger.log(
            `Conflict resolved: keeping local version for list ${localId}`,
          );
          // Calculate checksum for the external list
          const checkSync = this.checksumService.calculateForList(externalList);
          // Update sync register to mark as synced
          await this.syncMappingRepository.upsert(
            localId,
            externalList.id,
            'TodoList',
            'external-api',
            checkSync,
          );
          return;
        } else if (resolution === 'manual_review') {
          this.logger.error(
            `Conflict requires manual review for list ${localId}`,
          );
          await this.syncMappingRepository.markAsError(
            localId,
            'TodoList',
            'Conflict requires manual review',
          );
          return;
        }
        // If 'use_external', continue with update below
      }
    }

    // Update the list
    await this.todoListsService.update(localId, {
      name: externalList.name,
    });

    // Calculate checksum for the external list
    const checkSync = this.checksumService.calculateForList(externalList);

    // Update sync register
    await this.syncMappingRepository.upsert(
      localId,
      externalList.id,
      'TodoList',
      'external-api',
      checkSync,
    );

    this.logger.log(
      `Updated local list ${localId} from external id ${externalList.id}`,
    );
  }

  private async deleteLocalList(jobData: InboundJob): Promise<void> {
    const externalList = jobData.externalData as ExternalTodoList;

    // Find local list by external_id using SyncMapping
    const localId = await this.syncMappingRepository.findLocalIdByExternalId(
      externalList.id,
      'TodoList',
    );

    if (!localId) {
      this.logger.warn(
        `List with external_id ${externalList.id} not found locally. Nothing to delete.`,
      );
      return;
    }

    await this.todoListsService.delete(localId);

    // Delete the sync register entry
    await this.syncMappingRepository.deleteByLocalId(localId, 'TodoList');

    this.logger.log(
      `Deleted local list ${localId} from external id ${externalList.id}`,
    );
  }

  private async createLocalItem(jobData: InboundJob): Promise<void> {
    const externalItem = jobData.externalData as ExternalTodoItem;

    // Check if item already exists by external_id using SyncMapping
    const existingLocalId =
      await this.syncMappingRepository.findLocalIdByExternalId(
        externalItem.id,
        'TodoItem',
      );

    if (existingLocalId) {
      this.logger.warn(
        `Item with external_id ${externalItem.id} already exists locally with id ${existingLocalId}`,
      );
      return;
    }

    // We need to find the local list by its external_id
    // For now, we'll skip this and assume the item creation happens via list creation
    this.logger.warn(
      `Cannot create standalone item without knowing parent list mapping. External item id: ${externalItem.id}`,
    );
  }

  private async updateLocalItem(jobData: InboundJob): Promise<void> {
    const externalItem = jobData.externalData as ExternalTodoItem;

    // Find local item by external_id using SyncMapping
    const localId = await this.syncMappingRepository.findLocalIdByExternalId(
      externalItem.id,
      'TodoItem',
    );

    if (!localId) {
      this.logger.warn(
        `Item with external_id ${externalItem.id} not found locally. Cannot update.`,
      );
      return;
    }

    await this.todoItemService.update(localId, {
      title: externalItem.description,
      description: externalItem.description,
      done: externalItem.completed,
    });

    // Calculate checksum for the external item
    const checkSync = this.checksumService.calculateForItem(externalItem);

    // Update sync register
    await this.syncMappingRepository.upsert(
      localId,
      externalItem.id,
      'TodoItem',
      'external-api',
      checkSync,
    );

    this.logger.log(
      `Updated local item ${localId} from external id ${externalItem.id}`,
    );
  }

  private async deleteLocalItem(jobData: InboundJob): Promise<void> {
    const externalItem = jobData.externalData as ExternalTodoItem;

    // Find local item by external_id using SyncMapping
    const localId = await this.syncMappingRepository.findLocalIdByExternalId(
      externalItem.id,
      'TodoItem',
    );

    if (!localId) {
      this.logger.warn(
        `Item with external_id ${externalItem.id} not found locally. Nothing to delete.`,
      );
      return;
    }

    await this.todoItemService.delete(localId);

    // Delete the sync register entry
    await this.syncMappingRepository.deleteByLocalId(localId, 'TodoItem');

    this.logger.log(
      `Deleted local item ${localId} from external id ${externalItem.id}`,
    );
  }
}
