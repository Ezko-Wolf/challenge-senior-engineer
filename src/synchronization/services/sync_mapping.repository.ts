import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Not, IsNull } from 'typeorm';
import { SyncMapping } from '../entities/sync_mapping.entity';

export type EntityType = 'TodoList' | 'TodoItem';

@Injectable()
export class SyncMappingRepository {
  constructor(
    @InjectRepository(SyncMapping)
    private readonly syncMappingRepository: Repository<SyncMapping>,
  ) {}

  /**
   * Find local ID by external ID and entity type
   */
  async findLocalIdByExternalId(
    externalId: string,
    entityType: EntityType,
    externalSystem = 'external-api',
  ): Promise<number | null> {
    const syncRegister = await this.syncMappingRepository.findOne({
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

    const syncRegister = await this.syncMappingRepository.findOne({ where });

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
    return await this.syncMappingRepository.findOne({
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

    return await this.syncMappingRepository.findOne({ where });
  }

  /**
   * Create or update sync register
   */
  async upsert(
    localId: number,
    externalId: string,
    entityType: EntityType,
    externalSystem = 'external-api',
    checkSync?: string,
  ): Promise<SyncMapping> {
    // Try to find existing sync register by localId
    let existing = await this.findByLocalId(
      localId,
      entityType,
      externalSystem,
    );

    // If not found by localId, try to find by externalId (race condition prevention)
    if (!existing) {
      existing = await this.findByExternalId(
        externalId,
        entityType,
        externalSystem,
      );
    }

    if (existing) {
      // Update existing
      existing.externalId = externalId;
      if (entityType === 'TodoList') {
        existing.todoListId = localId;
      } else {
        existing.todoItemId = localId;
      }
      existing.lastSyncedAt = new Date();
      existing.syncStatus = 'synced';
      if (checkSync) {
        existing.checkSync = checkSync;
      }
      return await this.syncMappingRepository.save(existing);
    }

    // Create new
    const syncRegister = this.syncMappingRepository.create({
      ...(entityType === 'TodoList'
        ? { todoListId: localId }
        : { todoItemId: localId }),
      externalId,
      externalSystem,
      lastSyncedAt: new Date(),
      syncStatus: 'synced',
      checkSync: checkSync || null,
    });

    return await this.syncMappingRepository.save(syncRegister);
  }

  /**
   * Mark sync register as error
   */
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
      syncRegister.syncStatus = 'error';
      syncRegister.errorMessage = errorMessage;
      syncRegister.retryCount += 1;
      await this.syncMappingRepository.save(syncRegister);
    }
  }

  /**
   * Delete sync register by local ID
   */
  async deleteByLocalId(
    localId: number,
    entityType: EntityType,
    externalSystem = 'external-api',
  ): Promise<void> {
    const where =
      entityType === 'TodoList'
        ? { todoListId: localId, externalSystem }
        : { todoItemId: localId, externalSystem };

    await this.syncMappingRepository.delete(where);
  }
}
