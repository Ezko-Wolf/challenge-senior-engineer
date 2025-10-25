/* eslint-disable @typescript-eslint/no-unsafe-assignment */
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository, Not, IsNull } from 'typeorm';
import { SyncMappingRepository } from '../services/sync_mapping.repository';
import { SyncMapping } from '../entities/sync_mapping.entity';

describe('SyncMappingRepository', () => {
  let service: SyncMappingRepository;
  let repository: jest.Mocked<Repository<SyncMapping>>;

  beforeEach(async () => {
    const mockRepository = {
      findOne: jest.fn(),
      create: jest.fn(),
      save: jest.fn(),
      delete: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SyncMappingRepository,
        {
          provide: getRepositoryToken(SyncMapping),
          useValue: mockRepository,
        },
      ],
    }).compile();

    service = module.get<SyncMappingRepository>(SyncMappingRepository);
    repository = module.get(getRepositoryToken(SyncMapping));

    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('findLocalIdByExternalId', () => {
    it('should find local TodoList ID by external ID', async () => {
      const mockSyncMapping: Partial<SyncMapping> = {
        id: 1,
        todoListId: 42,
        todoItemId: null,
        externalId: 'ext-123',
        externalSystem: 'external-api',
      };

      repository.findOne.mockResolvedValue(mockSyncMapping as SyncMapping);

      const findOneSpy = jest.spyOn(repository, 'findOne');

      const result = await service.findLocalIdByExternalId(
        'ext-123',
        'TodoList',
      );

      expect(result).toBe(42);
      expect(findOneSpy).toHaveBeenCalledWith({
        where: {
          externalId: 'ext-123',
          externalSystem: 'external-api',
          todoListId: Not(IsNull()),
        },
      });
    });

    it('should find local TodoItem ID by external ID', async () => {
      const mockSyncMapping: Partial<SyncMapping> = {
        id: 2,
        todoListId: null,
        todoItemId: 15,
        externalId: 'ext-item-456',
        externalSystem: 'external-api',
      };

      repository.findOne.mockResolvedValue(mockSyncMapping as SyncMapping);

      const findOneSpy = jest.spyOn(repository, 'findOne');

      const result = await service.findLocalIdByExternalId(
        'ext-item-456',
        'TodoItem',
      );

      expect(result).toBe(15);
      expect(findOneSpy).toHaveBeenCalledWith({
        where: {
          externalId: 'ext-item-456',
          externalSystem: 'external-api',
          todoItemId: Not(IsNull()),
        },
      });
    });

    it('should return null if sync mapping not found', async () => {
      repository.findOne.mockResolvedValue(null);

      const result = await service.findLocalIdByExternalId(
        'non-existent',
        'TodoList',
      );

      expect(result).toBeNull();
    });
  });

  describe('findExternalIdByLocalId', () => {
    it('should find external ID by local TodoList ID', async () => {
      const mockSyncMapping: Partial<SyncMapping> = {
        id: 1,
        todoListId: 10,
        externalId: 'ext-abc',
        externalSystem: 'external-api',
      };

      repository.findOne.mockResolvedValue(mockSyncMapping as SyncMapping);

      const findOneSpy = jest.spyOn(repository, 'findOne');

      const result = await service.findExternalIdByLocalId(10, 'TodoList');

      expect(result).toBe('ext-abc');
      expect(findOneSpy).toHaveBeenCalledWith({
        where: {
          todoListId: 10,
          externalSystem: 'external-api',
        },
      });
    });

    it('should find external ID by local TodoItem ID', async () => {
      const mockSyncMapping: Partial<SyncMapping> = {
        id: 2,
        todoItemId: 20,
        externalId: 'ext-def',
        externalSystem: 'external-api',
      };

      repository.findOne.mockResolvedValue(mockSyncMapping as SyncMapping);

      const findOneSpy = jest.spyOn(repository, 'findOne');

      const result = await service.findExternalIdByLocalId(20, 'TodoItem');

      expect(result).toBe('ext-def');
      expect(findOneSpy).toHaveBeenCalledWith({
        where: {
          todoItemId: 20,
          externalSystem: 'external-api',
        },
      });
    });

    it('should return null if not found', async () => {
      repository.findOne.mockResolvedValue(null);

      const result = await service.findExternalIdByLocalId(999, 'TodoList');

      expect(result).toBeNull();
    });
  });

  describe('findByExternalId', () => {
    it('should find sync mapping by external ID for TodoList', async () => {
      const mockSyncMapping: Partial<SyncMapping> = {
        id: 1,
        todoListId: 5,
        externalId: 'ext-xyz',
        externalSystem: 'external-api',
      };

      repository.findOne.mockResolvedValue(mockSyncMapping as SyncMapping);

      const findOneSpy = jest.spyOn(repository, 'findOne');

      const result = await service.findByExternalId('ext-xyz', 'TodoList');

      expect(result).toEqual(mockSyncMapping);
      expect(findOneSpy).toHaveBeenCalledWith({
        where: {
          externalId: 'ext-xyz',
          externalSystem: 'external-api',
          todoListId: Not(IsNull()),
        },
      });
    });

    it('should return null if not found', async () => {
      repository.findOne.mockResolvedValue(null);

      const result = await service.findByExternalId('non-existent', 'TodoItem');

      expect(result).toBeNull();
    });
  });

  describe('findByLocalId', () => {
    it('should find sync mapping by local TodoList ID', async () => {
      const mockSyncMapping: Partial<SyncMapping> = {
        id: 3,
        todoListId: 7,
        externalId: 'ext-123',
        externalSystem: 'external-api',
      };

      repository.findOne.mockResolvedValue(mockSyncMapping as SyncMapping);

      const findOneSpy = jest.spyOn(repository, 'findOne');

      const result = await service.findByLocalId(7, 'TodoList');

      expect(result).toEqual(mockSyncMapping);
      expect(findOneSpy).toHaveBeenCalledWith({
        where: {
          todoListId: 7,
          externalSystem: 'external-api',
        },
      });
    });

    it('should find sync mapping by local TodoItem ID', async () => {
      const mockSyncMapping: Partial<SyncMapping> = {
        id: 4,
        todoItemId: 12,
        externalId: 'ext-456',
        externalSystem: 'external-api',
      };

      repository.findOne.mockResolvedValue(mockSyncMapping as SyncMapping);

      const findOneSpy = jest.spyOn(repository, 'findOne');

      const result = await service.findByLocalId(12, 'TodoItem');

      expect(result).toEqual(mockSyncMapping);
      expect(findOneSpy).toHaveBeenCalledWith({
        where: {
          todoItemId: 12,
          externalSystem: 'external-api',
        },
      });
    });
  });

  describe('upsert', () => {
    it('should create new sync mapping if not exists', async () => {
      const newSyncMapping: Partial<SyncMapping> = {
        id: 1,
        todoListId: 5,
        externalId: 'ext-new',
        externalSystem: 'external-api',
        lastSyncedAt: new Date(),
        syncStatus: 'synced',
        checkSync: 'checksum-123',
      };

      // No existing mapping found
      repository.findOne.mockResolvedValue(null);
      repository.create.mockReturnValue(newSyncMapping as SyncMapping);
      repository.save.mockResolvedValue(newSyncMapping as SyncMapping);

      const findOneSpy = jest.spyOn(repository, 'findOne');
      const createSpy = jest.spyOn(repository, 'create');
      const saveSpy = jest.spyOn(repository, 'save');

      const result = await service.upsert(
        5,
        'ext-new',
        'TodoList',
        'external-api',
        'checksum-123',
      );

      expect(result).toEqual(newSyncMapping);
      expect(findOneSpy).toHaveBeenCalledTimes(2);
      expect(createSpy).toHaveBeenCalledWith({
        todoListId: 5,
        externalId: 'ext-new',
        externalSystem: 'external-api',
        lastSyncedAt: expect.any(Date),
        syncStatus: 'synced',
        checkSync: 'checksum-123',
      });
      expect(saveSpy).toHaveBeenCalled();
    });

    it('should update existing sync mapping found by localId', async () => {
      const existingMapping: Partial<SyncMapping> = {
        id: 1,
        todoListId: 10,
        externalId: 'ext-old',
        externalSystem: 'external-api',
        lastSyncedAt: new Date('2024-01-01'),
        syncStatus: 'pending',
        checkSync: 'old-checksum',
      };

      const updatedMapping: Partial<SyncMapping> = {
        ...existingMapping,
        externalId: 'ext-updated',
        lastSyncedAt: new Date(),
        syncStatus: 'synced',
        checkSync: 'new-checksum',
      };

      // First call (findByLocalId) returns existing
      repository.findOne.mockResolvedValueOnce(existingMapping as SyncMapping);
      repository.save.mockResolvedValue(updatedMapping as SyncMapping);

      const findOneSpy = jest.spyOn(repository, 'findOne');
      const saveSpy = jest.spyOn(repository, 'save');
      const createSpy = jest.spyOn(repository, 'create');

      const result = await service.upsert(
        10,
        'ext-updated',
        'TodoList',
        'external-api',
        'new-checksum',
      );

      expect(result).toEqual(updatedMapping);
      expect(findOneSpy).toHaveBeenCalledTimes(1); // Only findByLocalId
      expect(saveSpy).toHaveBeenCalled();
      expect(createSpy).not.toHaveBeenCalled();
    });

    it('should update existing sync mapping found by externalId (race condition)', async () => {
      const existingMapping: Partial<SyncMapping> = {
        id: 2,
        todoListId: 8,
        externalId: 'ext-race',
        externalSystem: 'external-api',
        lastSyncedAt: new Date('2024-01-01'),
        syncStatus: 'synced',
      };

      // First call (findByLocalId) returns null, second call (findByExternalId) returns existing
      repository.findOne
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(existingMapping as SyncMapping);

      repository.save.mockResolvedValue(existingMapping as SyncMapping);

      const findOneSpy = jest.spyOn(repository, 'findOne');
      const saveSpy = jest.spyOn(repository, 'save');

      const result = await service.upsert(
        15,
        'ext-race',
        'TodoList',
        'external-api',
        'checksum-abc',
      );

      expect(result.todoListId).toBe(15); // Updated to new localId
      expect(findOneSpy).toHaveBeenCalledTimes(2);
      expect(saveSpy).toHaveBeenCalled();
    });

    it('should create sync mapping for TodoItem', async () => {
      const newItemMapping: Partial<SyncMapping> = {
        id: 5,
        todoItemId: 25,
        externalId: 'ext-item-new',
        externalSystem: 'external-api',
        lastSyncedAt: new Date(),
        syncStatus: 'synced',
        checkSync: null,
      };

      repository.findOne.mockResolvedValue(null);
      repository.create.mockReturnValue(newItemMapping as SyncMapping);
      repository.save.mockResolvedValue(newItemMapping as SyncMapping);

      const createSpy = jest.spyOn(repository, 'create');

      const result = await service.upsert(
        25,
        'ext-item-new',
        'TodoItem',
        'external-api',
      );

      expect(result).toEqual(newItemMapping);
      expect(createSpy).toHaveBeenCalledWith({
        todoItemId: 25,
        externalId: 'ext-item-new',
        externalSystem: 'external-api',
        lastSyncedAt: expect.any(Date),
        syncStatus: 'synced',
        checkSync: null,
      });
    });
  });

  describe('markAsError', () => {
    it('should mark sync mapping as error and increment retry count', async () => {
      const existingMapping: Partial<SyncMapping> = {
        id: 1,
        todoListId: 10,
        externalId: 'ext-123',
        externalSystem: 'external-api',
        syncStatus: 'synced',
        errorMessage: null,
        retryCount: 0,
      };

      const errorMapping: Partial<SyncMapping> = {
        ...existingMapping,
        syncStatus: 'error',
        errorMessage: 'Network timeout',
        retryCount: 1,
      };

      repository.findOne.mockResolvedValue(existingMapping as SyncMapping);
      repository.save.mockResolvedValue(errorMapping as SyncMapping);

      const findOneSpy = jest.spyOn(repository, 'findOne');
      const saveSpy = jest.spyOn(repository, 'save');

      await service.markAsError(10, 'TodoList', 'Network timeout');

      expect(findOneSpy).toHaveBeenCalledWith({
        where: {
          todoListId: 10,
          externalSystem: 'external-api',
        },
      });
      expect(saveSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          syncStatus: 'error',
          errorMessage: 'Network timeout',
          retryCount: 1,
        }),
      );
    });

    it('should do nothing if sync mapping not found', async () => {
      repository.findOne.mockResolvedValue(null);

      const saveSpy = jest.spyOn(repository, 'save');

      await service.markAsError(999, 'TodoList', 'Some error');

      expect(saveSpy).not.toHaveBeenCalled();
    });
  });

  describe('deleteByLocalId', () => {
    it('should delete sync mapping by TodoList local ID', async () => {
      repository.delete.mockResolvedValue({ affected: 1, raw: {} });

      const deleteSpy = jest.spyOn(repository, 'delete');

      await service.deleteByLocalId(10, 'TodoList');

      expect(deleteSpy).toHaveBeenCalledWith({
        todoListId: 10,
        externalSystem: 'external-api',
      });
    });

    it('should delete sync mapping by TodoItem local ID', async () => {
      repository.delete.mockResolvedValue({ affected: 1, raw: {} });

      const deleteSpy = jest.spyOn(repository, 'delete');

      await service.deleteByLocalId(20, 'TodoItem');

      expect(deleteSpy).toHaveBeenCalledWith({
        todoItemId: 20,
        externalSystem: 'external-api',
      });
    });
  });
});
