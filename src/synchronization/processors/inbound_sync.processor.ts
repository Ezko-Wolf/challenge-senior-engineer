import { Process, Processor } from '@nestjs/bull';
import { Logger } from '@nestjs/common';
import { Job } from 'bull';
import { InboundJob, QUEUE_NAMES } from '../interfaces/sync_job.interface';
import { TodoListService } from '../../todo_list/services/todo_list.service';
import { TodoItemService } from '../../todo_item/services/todo_item.service';
import { SyncMappingService } from '../services/sync_mapping.service';
import { ConflictResolutionService } from '../services/conflict_resolution.service';
import { ChecksumService } from '../services/checksum.service';
import { ExternalTodoList } from '../../external_api/interfaces/external_todo_list.interface';
import { ExternalTodoItem } from '../../external_api/interfaces/external_todo_item.interface';
import { DataSource } from 'typeorm';

@Processor(QUEUE_NAMES.INBOUND)
export class InboundSyncProcessor {
  private readonly logger = new Logger(InboundSyncProcessor.name);

  constructor(
    private readonly todoListsService: TodoListService,
    private readonly todoItemService: TodoItemService,
    private readonly syncMappingService: SyncMappingService,
    private readonly conflictResolutionService: ConflictResolutionService,
    private readonly checksumService: ChecksumService,
    private readonly dataSource: DataSource,
  ) {
    this.logger.log(
      `✅ InboundSyncProcessor initialized and listening to queue: ${QUEUE_NAMES.INBOUND}`,
    );
  }

  @Process()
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
    const existingLocalId =
      await this.syncMappingService.findLocalIdByExternalId(
        externalList.id,
        'TodoList',
      );

    if (existingLocalId) {
      return;
    }

    await this.dataSource.transaction(async (manager) => {
      const newList = await this.todoListsService.create(
        { name: externalList.name },
        manager,
      );

      const checkSync = this.checksumService.calculateForList(externalList);
      await this.syncMappingService.create(
        newList.id,
        externalList.id,
        'TodoList',
        'external-api',
        checkSync,
        manager,
      );

      this.logger.log(
        `Created local list with id ${newList.id} from external id ${externalList.id}`,
      );

      if (externalList.items && externalList.items.length > 0) {
        for (const item of externalList.items) {
          const newItem = await this.todoItemService.create(
            {
              title: item.description,
              description: item.description,
              done: item.completed,
              todoListId: newList.id,
            },
            manager,
          );

          const itemCheckSync = this.checksumService.calculateForItem(item);
          await this.syncMappingService.create(
            newItem.id,
            item.id,
            'TodoItem',
            'external-api',
            itemCheckSync,
            manager,
          );
        }
        this.logger.log(
          `Created ${externalList.items.length} items for list ${newList.id}`,
        );
      }
    });
  }

  private async updateLocalList(jobData: InboundJob): Promise<void> {
    const externalList = jobData.externalData as ExternalTodoList;

    const localId = await this.syncMappingService.findLocalIdByExternalId(
      externalList.id,
      'TodoList',
    );

    if (!localId) {
      this.logger.warn(
        `List with external_id ${externalList.id} not found locally. Cannot update.`,
      );
      return;
    }

    const localList = await this.todoListsService.get(localId);
    if (!localList) {
      this.logger.warn(
        `Local list ${localId} not found in database. Cannot update.`,
      );
      return;
    }

    const syncRegister = await this.syncMappingService.findByLocalId(
      localId,
      'TodoList',
    );

    if (syncRegister) {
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
          await this.dataSource.transaction(async (manager) => {
            this.logger.log(
              `Conflict resolved: keeping local version for list ${localId}`,
            );
            const checkSync = this.checksumService.calculateForList(localList);
            await this.syncMappingService.updateSync(
              localId,
              'TodoList',
              'external-api',
              checkSync,
              manager,
            );
          });
          return;
        } else if (resolution === 'manual_review') {
          const msg = `Conflict requires manual review for list ${localId}`;
          this.logger.error(msg);
          await this.syncMappingService.markAsConflict(
            localId,
            'TodoList',
            msg,
          );

          await this.syncMappingService.markAsError(
            localId,
            'TodoList',
            'Conflict requires manual review',
          );
          return;
        }
      }
    }

    await this.dataSource.transaction(async (manager) => {
      await this.todoListsService.update(
        localId,
        { name: externalList.name },
        manager,
      );

      const checkSync = this.checksumService.calculateForList(externalList);

      await this.syncMappingService.updateSync(
        localId,
        'TodoList',
        'external-api',
        checkSync,
        manager,
      );

      this.logger.log(
        `Updated local list ${localId} from external id ${externalList.id}`,
      );
    });
  }

  //This should never happen bc of the delete limitation mentioned in NOTES.md
  private async deleteLocalList(jobData: InboundJob): Promise<void> {
    const externalList = jobData.externalData as ExternalTodoList;

    const localId = await this.syncMappingService.findLocalIdByExternalId(
      externalList.id,
      'TodoList',
    );

    if (!localId) {
      this.logger.warn(
        `List with external_id ${externalList.id} not found locally. Nothing to delete.`,
      );
      return;
    }

    await this.dataSource.transaction(async (manager) => {
      await this.todoListsService.delete(localId, manager);

      await this.syncMappingService.deleteByLocalId(
        localId,
        'TodoList',
        'external-api',
        manager,
      );

      this.logger.log(
        `Deleted local list ${localId} from external id ${externalList.id}`,
      );
    });
  }

  private async updateLocalItem(jobData: InboundJob): Promise<void> {
    const externalItem = jobData.externalData as ExternalTodoItem;

    const syncRegister = await this.syncMappingService.findByExternalId(
      externalItem.id,
      'TodoItem',
    );

    if (!syncRegister?.todoItemId) {
      this.logger.warn(
        `Item with external_id ${externalItem.id} not found locally. Cannot update.`,
      );
      return;
    }

    const localItem = await this.todoItemService.get(syncRegister.todoItemId);
    if (!localItem) {
      this.logger.warn(
        `Local item ${syncRegister.todoItemId} not found. Cannot update from external id ${externalItem.id}`,
      );
      return;
    }

    if (syncRegister) {
      const hasConflict = this.conflictResolutionService.hasConflict(
        localItem.updated_at,
        new Date(externalItem.updated_at),
        syncRegister.lastSyncedAt,
      );

      if (hasConflict) {
        this.logger.warn(
          `Conflict detected for item ${syncRegister.todoItemId} (external_id: ${externalItem.id})`,
        );

        const resolution = this.conflictResolutionService.resolveConflict(
          localItem,
          externalItem,
        );

        if (resolution === 'keep_local') {
          this.logger.log(
            `Conflict resolved: keeping local version for item ${syncRegister.todoItemId}`,
          );
          const checkSync = this.checksumService.calculateForItem(localItem);
          await this.syncMappingService.updateSync(
            localItem.id,
            'TodoItem',
            'external-api',
            checkSync,
          );
          return;
        } else if (resolution === 'manual_review') {
          this.logger.error(
            `Conflict requires manual review for item ${syncRegister.todoItemId}`,
          );
          await this.syncMappingService.markAsConflict(
            syncRegister.todoItemId,
            'TodoItem',
            `Conflict detected: local updated_at=${localItem.updated_at.toISOString()}, external updated_at=${externalItem.updated_at}, last_synced=${syncRegister.lastSyncedAt.toISOString()}`,
            'external-api',
          );
          return;
        }
      }

      // No conflict or resolved with use_external - proceed with update
      await this.dataSource.transaction(async (manager) => {
        await this.todoItemService.update(
          localItem.id,
          {
            title: externalItem.description,
            description: externalItem.description,
            done: externalItem.completed,
          },
          undefined,
          manager,
        );

        const checkSync = this.checksumService.calculateForItem(externalItem);

        await this.syncMappingService.updateSync(
          localItem.id,
          'TodoItem',
          'external-api',
          checkSync,
          manager,
        );

        this.logger.log(
          `Updated local item ${localItem.id} from external id ${externalItem.id}`,
        );
      });
    }
  }

  private async deleteLocalItem(jobData: InboundJob): Promise<void> {
    const externalItem = jobData.externalData as ExternalTodoItem;

    const localId = await this.syncMappingService.findLocalIdByExternalId(
      externalItem.id,
      'TodoItem',
    );

    if (!localId) {
      this.logger.warn(
        `Item with external_id ${externalItem.id} not found locally. Nothing to delete.`,
      );
      return;
    }

    await this.dataSource.transaction(async (manager) => {
      await this.todoItemService.delete(localId, undefined, manager);

      await this.syncMappingService.deleteByLocalId(
        localId,
        'TodoItem',
        'external-api',
        manager,
      );

      this.logger.log(
        `Deleted local item ${localId} from external id ${externalItem.id}`,
      );
    });
  }
}
