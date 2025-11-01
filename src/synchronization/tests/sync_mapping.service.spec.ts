/* eslint-disable @typescript-eslint/no-unsafe-assignment */
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository, Not, IsNull } from 'typeorm';
import { SyncMappingService } from '../services/sync_mapping.service';
import { SyncMapping } from '../entities/sync_mapping.entity';

describe('SyncMappingService', () => {
  let service: SyncMappingService;
  let repository: jest.Mocked<Repository<SyncMapping>>;

  beforeEach(async () => {
    const mockRepository = {
      findOne: jest.fn(),
      create: jest.fn(),
      save: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      softDelete: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SyncMappingService,
        {
          provide: getRepositoryToken(SyncMapping),
          useValue: mockRepository,
        },
      ],
    }).compile();

    service = module.get<SyncMappingService>(SyncMappingService);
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

  describe('create', () => {
    it('should create new sync mapping for TodoList', async () => {
      const newSyncMapping: Partial<SyncMapping> = {
        id: 1,
        todoListId: 5,
        externalId: 'ext-new',
        externalSystem: 'external-api',
        lastSyncedAt: new Date(),
        syncStatus: 'synced',
        checkSync: 'checksum-123',
      };

      repository.create.mockReturnValue(newSyncMapping as SyncMapping);
      repository.save.mockResolvedValue(newSyncMapping as SyncMapping);

      const createSpy = jest.spyOn(repository, 'create');
      const saveSpy = jest.spyOn(repository, 'save');

      const result = await service.create(
        5,
        'ext-new',
        'TodoList',
        'external-api',
        'checksum-123',
      );

      expect(result).toEqual(newSyncMapping);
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

      repository.create.mockReturnValue(newItemMapping as SyncMapping);
      repository.save.mockResolvedValue(newItemMapping as SyncMapping);

      const createSpy = jest.spyOn(repository, 'create');

      const result = await service.create(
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

  describe('updateSync', () => {
    it('should update existing sync mapping for TodoList', async () => {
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
        lastSyncedAt: new Date(),
        syncStatus: 'synced',
        checkSync: 'new-checksum',
      };

      repository.findOne
        .mockResolvedValueOnce(existingMapping as SyncMapping)
        .mockResolvedValueOnce(updatedMapping as SyncMapping);
      repository.update.mockResolvedValue({
        affected: 1,
        raw: {},
        generatedMaps: [],
      });

      const findOneSpy = jest.spyOn(repository, 'findOne');
      const updateSpy = jest.spyOn(repository, 'update');

      const result = await service.updateSync(
        10,
        'TodoList',
        'external-api',
        'new-checksum',
      );

      expect(result).toEqual(updatedMapping);
      expect(findOneSpy).toHaveBeenCalledTimes(2);
      expect(updateSpy).toHaveBeenCalledWith(
        { todoListId: 10, externalSystem: 'external-api' },
        expect.objectContaining({
          lastSyncedAt: expect.any(Date),
          syncStatus: 'synced',
          checkSync: 'new-checksum',
        }),
      );
    });

    it('should throw error if sync mapping not found', async () => {
      repository.findOne.mockResolvedValue(null);

      await expect(
        service.updateSync(999, 'TodoList', 'external-api', 'checksum'),
      ).rejects.toThrow('Sync mapping not found for TodoList with localId 999');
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

      repository.findOne.mockResolvedValue(existingMapping as SyncMapping);
      repository.update.mockResolvedValue({
        affected: 1,
        raw: {},
        generatedMaps: [],
      });

      const findOneSpy = jest.spyOn(repository, 'findOne');
      const updateSpy = jest.spyOn(repository, 'update');

      await service.markAsError(10, 'TodoList', 'Network timeout');

      expect(findOneSpy).toHaveBeenCalledWith({
        where: {
          todoListId: 10,
          externalSystem: 'external-api',
        },
      });
      expect(updateSpy).toHaveBeenCalledWith(
        { todoListId: 10, externalSystem: 'external-api' },
        {
          syncStatus: 'error',
          errorMessage: 'Network timeout',
          retryCount: 1,
        },
      );
    });

    it('should do nothing if sync mapping not found', async () => {
      repository.findOne.mockResolvedValue(null);

      const updateSpy = jest.spyOn(repository, 'update');

      await service.markAsError(999, 'TodoList', 'Some error');

      expect(updateSpy).not.toHaveBeenCalled();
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
