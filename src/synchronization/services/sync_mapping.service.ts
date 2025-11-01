import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Not, IsNull, EntityManager } from 'typeorm';
import { SyncMapping } from '../entities/sync_mapping.entity';

export type EntityType = 'TodoList' | 'TodoItem';

@Injectable()
export class SyncMappingService {
  constructor(
    @InjectRepository(SyncMapping)
    private readonly syncMappingService: Repository<SyncMapping>,
  ) {}

  /**
   * Find local ID by external ID and entity type
   */
  async findLocalIdByExternalId(
    externalId: string,
    entityType: EntityType,
    externalSystem = 'external-api',
  ): Promise<number | null> {
    const syncRegister = await this.syncMappingService.findOne({
      where: {
        externalId,
        externalSystem,
        ...(entityType === 'TodoList'
          ? { todoListId: Not(IsNull()) }
          : { todoItemId: Not(IsNull()) }),
      },
    });

    if (!syncRegister) {
      return null;
    }

    return entityType === 'TodoList'
      ? syncRegister.todoListId
      : syncRegister.todoItemId;
  }

  /**
   * Find external ID by local ID and entity type
   */
  async findExternalIdByLocalId(
    localId: number,
    entityType: EntityType,
    externalSystem = 'external-api',
  ): Promise<string | null> {
    const where =
      entityType === 'TodoList'
        ? { todoListId: localId, externalSystem }
        : { todoItemId: localId, externalSystem };

    const syncRegister = await this.syncMappingService.findOne({ where });

    return syncRegister ? syncRegister.externalId : null;
  }

  /**
   * Find sync register by external ID
   */
  async findByExternalId(
    externalId: string,
    entityType: EntityType,
    externalSystem = 'external-api',
  ): Promise<SyncMapping | null> {
    return await this.syncMappingService.findOne({
      where: {
        externalId,
        externalSystem,
        ...(entityType === 'TodoList'
          ? { todoListId: Not(IsNull()) }
          : { todoItemId: Not(IsNull()) }),
      },
    });
  }

  /**
   * Find sync register by local ID
   */
  async findByLocalId(
    localId: number,
    entityType: EntityType,
    externalSystem = 'external-api',
  ): Promise<SyncMapping | null> {
    const where =
      entityType === 'TodoList'
        ? { todoListId: localId, externalSystem }
        : { todoItemId: localId, externalSystem };

    return await this.syncMappingService.findOne({ where });
  }

  async create(
    localId: number,
    externalId: string,
    entityType: EntityType,
    externalSystem = 'external-api',
    checkSync?: string,
    manager?: EntityManager,
  ): Promise<SyncMapping> {
    const repo = manager
      ? manager.getRepository(SyncMapping)
      : this.syncMappingService;

    const syncRegister = repo.create({
      ...(entityType === 'TodoList'
        ? { todoListId: localId }
        : { todoItemId: localId }),
      externalId,
      externalSystem,
      lastSyncedAt: new Date(),
      syncStatus: 'synced',
      checkSync: checkSync || null,
    });

    return await repo.save(syncRegister);
  }

  async updateSync(
    localId: number,
    entityType: EntityType,
    externalSystem = 'external-api',
    checkSync?: string,
    manager?: EntityManager,
  ): Promise<SyncMapping> {
    const repo = manager
      ? manager.getRepository(SyncMapping)
      : this.syncMappingService;

    const existing = await this.findByLocalId(
      localId,
      entityType,
      externalSystem,
    );

    if (!existing) {
      throw new Error(
        `Sync mapping not found for ${entityType} with localId ${localId}`,
      );
    }

    const updateData: Partial<SyncMapping> = {
      lastSyncedAt: new Date(),
      syncStatus: 'synced',
    };

    if (checkSync) {
      updateData.checkSync = checkSync;
    }

    const where =
      entityType === 'TodoList'
        ? { todoListId: localId, externalSystem }
        : { todoItemId: localId, externalSystem };

    await repo.update(where, updateData);

    const updated = await this.findByLocalId(
      localId,
      entityType,
      externalSystem,
    );

    if (!updated) {
      throw new Error(`Sync mapping not found after update`);
    }

    return updated;
  }

  async markAsError(
    localId: number,
    entityType: EntityType,
    errorMessage: string,
    externalSystem = 'external-api',
  ): Promise<void> {
    const syncRegister = await this.findByLocalId(
      localId,
      entityType,
      externalSystem,
    );

    if (syncRegister) {
      const where =
        entityType === 'TodoList'
          ? { todoListId: localId, externalSystem }
          : { todoItemId: localId, externalSystem };

      await this.syncMappingService.update(where, {
        syncStatus: 'error',
        errorMessage: errorMessage,
        retryCount: syncRegister.retryCount + 1,
      });
    }
  }

  /**
   * Mark sync register as conflict
   */
  async markAsConflict(
    localId: number,
    entityType: EntityType,
    errorMessage: string,
    externalSystem = 'external-api',
    manager?: EntityManager,
  ): Promise<void> {
    const repo = manager
      ? manager.getRepository(SyncMapping)
      : this.syncMappingService;
    const where =
      entityType === 'TodoList'
        ? { todoListId: localId, externalSystem }
        : { todoItemId: localId, externalSystem };

    await repo.update(where, {
      syncStatus: 'conflict',
      errorMessage,
    });
  }

  /**
   * Delete sync register by local ID
   */
  async deleteByLocalId(
    localId: number,
    entityType: EntityType,
    externalSystem = 'external-api',
    manager?: EntityManager,
  ): Promise<void> {
    const repo = manager
      ? manager.getRepository(SyncMapping)
      : this.syncMappingService;
    const where =
      entityType === 'TodoList'
        ? { todoListId: localId, externalSystem }
        : { todoItemId: localId, externalSystem };

    await repo.softDelete(where);
  }
}
