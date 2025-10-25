import { Test, TestingModule } from '@nestjs/testing';
import { InboundSyncProcessor } from '../processors/inbound_sync.processor';
import { TodoListService } from '../../todo_list/services/todo_list.service';
import { TodoItemService } from '../../todo_item/services/todo_item.service';
import { SyncMappingRepository } from '../services/sync_mapping.repository';
import { ConflictResolutionService } from '../services/conflict_resolution.service';
import { ChecksumService } from '../services/checksum.service';
import { Job } from 'bull';
import { InboundJob } from '../interfaces/sync_job.interface';
import { ExternalTodoList } from '../../external_api/interfaces/external_todo_list.interface';
import { ExternalTodoItem } from '../../external_api/interfaces/external_todo_item.interface';
import { TodoList } from '../../todo_list/entities/todo_list.entity';
import { TodoItem } from '../../todo_item/entities/todo_item.entity';
import { SyncMapping } from '../entities/sync_mapping.entity';

describe('InboundSyncProcessor', () => {
  let processor: InboundSyncProcessor;
  let todoListsService: jest.Mocked<TodoListService>;
  let todoItemService: jest.Mocked<TodoItemService>;
  let syncMappingRepository: jest.Mocked<SyncMappingRepository>;

  const mockTodoListService = {
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
    get: jest.fn(),
  };

  const mockTodoItemService = {
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
    get: jest.fn(),
  };

  const mockSyncMappingRepository = {
    findLocalIdByExternalId: jest.fn(),
    findExternalIdByLocalId: jest.fn(),
    findByLocalId: jest.fn(),
    upsert: jest.fn(),
    deleteByLocalId: jest.fn(),
    markAsError: jest.fn(),
  };

  const mockConflictResolutionService = {
    hasConflict: jest.fn(),
    resolveConflict: jest.fn(),
  };

  const mockChecksumService = {
    calculateForList: jest.fn().mockReturnValue('checksum-list-123'),
    calculateForItem: jest.fn().mockReturnValue('checksum-item-456'),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        InboundSyncProcessor,
        {
          provide: TodoListService,
          useValue: mockTodoListService,
        },
        {
          provide: TodoItemService,
          useValue: mockTodoItemService,
        },
        {
          provide: SyncMappingRepository,
          useValue: mockSyncMappingRepository,
        },
        {
          provide: ConflictResolutionService,
          useValue: mockConflictResolutionService,
        },
        {
          provide: ChecksumService,
          useValue: mockChecksumService,
        },
      ],
    }).compile();

    processor = module.get<InboundSyncProcessor>(InboundSyncProcessor);
    todoListsService = module.get(TodoListService);
    todoItemService = module.get(TodoItemService);
    syncMappingRepository = module.get(SyncMappingRepository);

    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(processor).toBeDefined();
  });

  describe('CREATE_LOCAL_LIST', () => {
    it('should create a new list with items', async () => {
      const externalList: ExternalTodoList = {
        id: 'ext-1',
        source_id: 'source-1',
        name: 'Test List',
        created_at: '2025-01-01T00:00:00Z',
        updated_at: '2025-01-01T00:00:00Z',
        items: [
          {
            id: 'item-1',
            source_id: 'item-source-1',
            description: 'Test Item',
            completed: false,
            created_at: '2025-01-01T00:00:00Z',
            updated_at: '2025-01-01T00:00:00Z',
          },
        ],
      };

      const jobData: InboundJob = {
        type: 'CREATE_LOCAL_LIST',
        externalData: externalList,
        externalId: 'ext-1',
        timestamp: new Date(),
      };

      const mockJob = {
        data: jobData,
      } as Job<InboundJob>;

      syncMappingRepository.findLocalIdByExternalId.mockResolvedValue(null);

      const createdList: Partial<TodoList> = {
        id: 1,
        name: 'Test List',
        created_at: new Date(),
        updated_at: new Date(),
        deleted_at: null,
        todoItems: [],
      };

      todoListsService.create.mockResolvedValue(createdList as TodoList);

      const createdItem: Partial<TodoItem> = {
        id: 1,
        title: 'Test Item',
        description: '',
        done: false,
        todoListId: 1,
      };

      todoItemService.create.mockResolvedValue(createdItem as TodoItem);

      const findLocalIdSpy = jest.spyOn(
        syncMappingRepository,
        'findLocalIdByExternalId',
      );
      const createListSpy = jest.spyOn(todoListsService, 'create');
      const upsertSpy = jest.spyOn(syncMappingRepository, 'upsert');
      const createItemSpy = jest.spyOn(todoItemService, 'create');

      await processor.handleInboundJob(mockJob);

      expect(findLocalIdSpy).toHaveBeenCalledWith('ext-1', 'TodoList');
      expect(createListSpy).toHaveBeenCalledWith({
        name: 'Test List',
      });
      expect(upsertSpy).toHaveBeenCalledWith(
        1,
        'ext-1',
        'TodoList',
        'external-api',
        expect.any(String), // checksum
      );
      expect(createItemSpy).toHaveBeenCalledWith({
        title: 'Test Item',
        description: 'Test Item',
        done: false,
        todoListId: 1,
      });
      // Verifica que se llamó para el item también
      expect(upsertSpy).toHaveBeenNthCalledWith(
        2, // Segunda llamada (primera es para la lista)
        1, // ID del item creado
        'item-1',
        'TodoItem',
        'external-api',
        'checksum-item-456',
      );
    });

    it('should not create list if it already exists', async () => {
      const externalList: ExternalTodoList = {
        id: 'ext-1',
        source_id: 'source-1',
        name: 'Test List',
        created_at: '2025-01-01T00:00:00Z',
        updated_at: '2025-01-01T00:00:00Z',
        items: [],
      };

      const jobData: InboundJob = {
        type: 'CREATE_LOCAL_LIST',
        externalData: externalList,
        externalId: 'ext-1',
        timestamp: new Date(),
      };

      const mockJob = {
        data: jobData,
      } as Job<InboundJob>;

      syncMappingRepository.findLocalIdByExternalId.mockResolvedValue(1);

      const findLocalIdSpy = jest.spyOn(
        syncMappingRepository,
        'findLocalIdByExternalId',
      );
      const createListSpy = jest.spyOn(todoListsService, 'create');

      await processor.handleInboundJob(mockJob);

      expect(findLocalIdSpy).toHaveBeenCalledWith('ext-1', 'TodoList');
      expect(createListSpy).not.toHaveBeenCalled();
    });
  });

  describe('UPDATE_LOCAL_LIST', () => {
    it('should update an existing list', async () => {
      const externalList: ExternalTodoList = {
        id: 'ext-1',
        source_id: 'source-1',
        name: 'Updated List',
        created_at: '2025-01-01T00:00:00Z',
        updated_at: '2025-01-01T00:00:00Z',
        items: [],
      };

      const jobData: InboundJob = {
        type: 'UPDATE_LOCAL_LIST',
        externalData: externalList,
        externalId: 'ext-1',
        timestamp: new Date(),
      };

      const mockJob = {
        data: jobData,
      } as Job<InboundJob>;

      // Mock para encontrar la lista local
      syncMappingRepository.findLocalIdByExternalId.mockResolvedValue(1);

      // Mock para obtener la lista local
      const existingList: Partial<TodoList> = {
        id: 1,
        name: 'Old List',
        created_at: new Date('2024-12-01T00:00:00Z'),
        updated_at: new Date('2024-12-01T00:00:00Z'),
        deleted_at: null,
        todoItems: [],
      };

      todoListsService.get.mockResolvedValue(existingList as TodoList);

      // Mock para obtener el sync register
      const existingRegister: Partial<SyncMapping> = {
        id: 1,
        todoListId: 1,
        todoItemId: null,
        externalId: 'ext-1',
        externalSystem: 'external-api',
        lastSyncedAt: new Date('2024-11-01T00:00:00Z'),
        syncStatus: 'synced',
        checkSync: null,
        errorMessage: null,
        retryCount: 0,
      };

      syncMappingRepository.findByLocalId.mockResolvedValue(
        existingRegister as SyncMapping,
      );

      // Mock para indicar que no hay conflicto
      mockConflictResolutionService.hasConflict.mockReturnValue(false);

      const updateListSpy = jest.spyOn(todoListsService, 'update');

      await processor.handleInboundJob(mockJob);

      expect(updateListSpy).toHaveBeenCalledWith(1, {
        name: 'Updated List',
      });
    });
  });

  describe('DELETE_LOCAL_LIST', () => {
    it('should delete an existing list', async () => {
      const externalList: ExternalTodoList = {
        id: 'ext-1',
        source_id: 'source-1',
        name: 'Test List',
        created_at: '2025-01-01T00:00:00Z',
        updated_at: '2025-01-01T00:00:00Z',
        items: [],
      };

      const jobData: InboundJob = {
        type: 'DELETE_LOCAL_LIST',
        externalData: externalList,
        externalId: 'ext-1',
        timestamp: new Date(),
      };

      const mockJob = {
        data: jobData,
      } as Job<InboundJob>;

      syncMappingRepository.findLocalIdByExternalId.mockResolvedValue(1);

      const deleteListSpy = jest.spyOn(todoListsService, 'delete');
      const deleteByLocalIdSpy = jest.spyOn(
        syncMappingRepository,
        'deleteByLocalId',
      );

      await processor.handleInboundJob(mockJob);

      expect(deleteListSpy).toHaveBeenCalledWith(1);
      expect(deleteByLocalIdSpy).toHaveBeenCalledWith(1, 'TodoList');
    });
  });

  describe('UPDATE_LOCAL_ITEM', () => {
    it('should update an existing item', async () => {
      const externalItem: ExternalTodoItem = {
        id: 'item-1',
        source_id: 'item-source-1',
        description: 'Updated Item',
        completed: true,
        created_at: '2025-01-01T00:00:00Z',
        updated_at: '2025-01-01T00:00:00Z',
      };

      const jobData: InboundJob = {
        type: 'UPDATE_LOCAL_ITEM',
        externalData: externalItem,
        externalId: 'item-1',
        timestamp: new Date(),
      };

      const mockJob = {
        data: jobData,
      } as Job<InboundJob>;

      syncMappingRepository.findLocalIdByExternalId.mockResolvedValue(1);

      const updateItemSpy = jest.spyOn(todoItemService, 'update');

      await processor.handleInboundJob(mockJob);

      expect(updateItemSpy).toHaveBeenCalledWith(1, {
        title: 'Updated Item',
        description: 'Updated Item',
        done: true,
      });
    });
  });

  describe('DELETE_LOCAL_ITEM', () => {
    it('should delete an existing item', async () => {
      const externalItem: ExternalTodoItem = {
        id: 'item-1',
        source_id: 'item-source-1',
        description: 'Test Item',
        completed: false,
        created_at: '2025-01-01T00:00:00Z',
        updated_at: '2025-01-01T00:00:00Z',
      };

      const jobData: InboundJob = {
        type: 'DELETE_LOCAL_ITEM',
        externalData: externalItem,
        externalId: 'item-1',
        timestamp: new Date(),
      };

      const mockJob = {
        data: jobData,
      } as Job<InboundJob>;

      syncMappingRepository.findLocalIdByExternalId.mockResolvedValue(1);

      const deleteItemSpy = jest.spyOn(todoItemService, 'delete');
      const deleteByLocalIdSpy = jest.spyOn(
        syncMappingRepository,
        'deleteByLocalId',
      );

      await processor.handleInboundJob(mockJob);

      expect(deleteItemSpy).toHaveBeenCalledWith(1);
      expect(deleteByLocalIdSpy).toHaveBeenCalledWith(1, 'TodoItem');
    });
  });

  describe('UPDATE_LOCAL_LIST with conflict resolution', () => {
    it('should resolve conflict using use_external strategy', async () => {
      const externalList: ExternalTodoList = {
        id: 'ext-1',
        source_id: 'source-1',
        name: 'External Updated Name',
        created_at: '2025-01-01T00:00:00Z',
        updated_at: '2025-01-02T12:00:00Z', // Newer
        items: [],
      };

      const jobData: InboundJob = {
        type: 'UPDATE_LOCAL_LIST',
        externalData: externalList,
        externalId: 'ext-1',
        timestamp: new Date(),
      };

      const mockJob = {
        data: jobData,
      } as Job<InboundJob>;

      syncMappingRepository.findLocalIdByExternalId.mockResolvedValue(1);

      const existingList: Partial<TodoList> = {
        id: 1,
        name: 'Local Updated Name',
        created_at: new Date('2024-12-01T00:00:00Z'),
        updated_at: new Date('2025-01-02T10:00:00Z'), // Older
        deleted_at: null,
        todoItems: [],
      };

      todoListsService.get.mockResolvedValue(existingList as TodoList);

      const existingRegister: Partial<SyncMapping> = {
        id: 1,
        todoListId: 1,
        todoItemId: null,
        externalId: 'ext-1',
        externalSystem: 'external-api',
        lastSyncedAt: new Date('2025-01-01T00:00:00Z'),
        syncStatus: 'synced',
        checkSync: 'old-checksum',
        errorMessage: null,
        retryCount: 0,
      };

      syncMappingRepository.findByLocalId.mockResolvedValue(
        existingRegister as SyncMapping,
      );

      // Has conflict (both modified after last sync)
      mockConflictResolutionService.hasConflict.mockReturnValue(true);
      // Resolve to use external (external is newer)
      mockConflictResolutionService.resolveConflict.mockReturnValue(
        'use_external',
      );

      const hasConflictSpy = jest.spyOn(
        mockConflictResolutionService,
        'hasConflict',
      );
      const resolveConflictSpy = jest.spyOn(
        mockConflictResolutionService,
        'resolveConflict',
      );
      const updateListSpy = jest.spyOn(todoListsService, 'update');

      await processor.handleInboundJob(mockJob);

      expect(hasConflictSpy).toHaveBeenCalled();
      expect(resolveConflictSpy).toHaveBeenCalled();
      expect(updateListSpy).toHaveBeenCalledWith(1, {
        name: 'External Updated Name',
      });
    });

    it('should resolve conflict using keep_local strategy', async () => {
      const externalList: ExternalTodoList = {
        id: 'ext-1',
        source_id: 'source-1',
        name: 'External Updated Name',
        created_at: '2025-01-01T00:00:00Z',
        updated_at: '2025-01-02T10:00:00Z', // Older
        items: [],
      };

      const jobData: InboundJob = {
        type: 'UPDATE_LOCAL_LIST',
        externalData: externalList,
        externalId: 'ext-1',
        timestamp: new Date(),
      };

      const mockJob = {
        data: jobData,
      } as Job<InboundJob>;

      syncMappingRepository.findLocalIdByExternalId.mockResolvedValue(1);

      const existingList: Partial<TodoList> = {
        id: 1,
        name: 'Local Updated Name',
        created_at: new Date('2024-12-01T00:00:00Z'),
        updated_at: new Date('2025-01-02T12:00:00Z'), // Newer
        deleted_at: null,
        todoItems: [],
      };

      todoListsService.get.mockResolvedValue(existingList as TodoList);

      const existingRegister: Partial<SyncMapping> = {
        id: 1,
        todoListId: 1,
        externalId: 'ext-1',
        externalSystem: 'external-api',
        lastSyncedAt: new Date('2025-01-01T00:00:00Z'),
        syncStatus: 'synced',
        checkSync: 'old-checksum',
      };

      syncMappingRepository.findByLocalId.mockResolvedValue(
        existingRegister as SyncMapping,
      );

      // Has conflict
      mockConflictResolutionService.hasConflict.mockReturnValue(true);
      // Resolve to keep local (local is newer)
      mockConflictResolutionService.resolveConflict.mockReturnValue(
        'keep_local',
      );

      const hasConflictSpy = jest.spyOn(
        mockConflictResolutionService,
        'hasConflict',
      );
      const resolveConflictSpy = jest.spyOn(
        mockConflictResolutionService,
        'resolveConflict',
      );
      const updateListSpy = jest.spyOn(todoListsService, 'update');
      const upsertSpy = jest.spyOn(syncMappingRepository, 'upsert');

      await processor.handleInboundJob(mockJob);

      expect(hasConflictSpy).toHaveBeenCalled();
      expect(resolveConflictSpy).toHaveBeenCalled();
      // Should NOT update local list
      expect(updateListSpy).not.toHaveBeenCalled();
      // Should update sync register to mark as synced
      expect(upsertSpy).toHaveBeenCalledWith(
        1,
        'ext-1',
        'TodoList',
        'external-api',
        expect.any(String),
      );
    });

    it('should mark as error when conflict requires manual_review', async () => {
      const externalList: ExternalTodoList = {
        id: 'ext-1',
        source_id: 'source-1',
        name: 'External Name',
        created_at: '2025-01-01T00:00:00Z',
        updated_at: 'invalid-date', // Invalid date causes manual review
        items: [],
      };

      const jobData: InboundJob = {
        type: 'UPDATE_LOCAL_LIST',
        externalData: externalList,
        externalId: 'ext-1',
        timestamp: new Date(),
      };

      const mockJob = {
        data: jobData,
      } as Job<InboundJob>;

      syncMappingRepository.findLocalIdByExternalId.mockResolvedValue(1);

      const existingList: Partial<TodoList> = {
        id: 1,
        name: 'Local Name',
        created_at: new Date('2024-12-01T00:00:00Z'),
        updated_at: new Date('2025-01-02T12:00:00Z'),
        deleted_at: null,
        todoItems: [],
      };

      todoListsService.get.mockResolvedValue(existingList as TodoList);

      const existingRegister: Partial<SyncMapping> = {
        id: 1,
        todoListId: 1,
        externalId: 'ext-1',
        externalSystem: 'external-api',
        lastSyncedAt: new Date('2025-01-01T00:00:00Z'),
        syncStatus: 'synced',
      };

      syncMappingRepository.findByLocalId.mockResolvedValue(
        existingRegister as SyncMapping,
      );

      mockConflictResolutionService.hasConflict.mockReturnValue(true);
      mockConflictResolutionService.resolveConflict.mockReturnValue(
        'manual_review',
      );

      const resolveConflictSpy = jest.spyOn(
        mockConflictResolutionService,
        'resolveConflict',
      );
      const updateListSpy = jest.spyOn(todoListsService, 'update');
      const markAsErrorSpy = jest.spyOn(syncMappingRepository, 'markAsError');

      await processor.handleInboundJob(mockJob);

      expect(resolveConflictSpy).toHaveBeenCalled();
      expect(updateListSpy).not.toHaveBeenCalled();
      expect(markAsErrorSpy).toHaveBeenCalledWith(
        1,
        'TodoList',
        'Conflict requires manual review',
      );
    });

    it('should create list if local list not found during update', async () => {
      const externalList: ExternalTodoList = {
        id: 'ext-1',
        source_id: 'source-1',
        name: 'List Name',
        created_at: '2025-01-01T00:00:00Z',
        updated_at: '2025-01-01T00:00:00Z',
        items: [],
      };

      const jobData: InboundJob = {
        type: 'UPDATE_LOCAL_LIST',
        externalData: externalList,
        externalId: 'ext-1',
        timestamp: new Date(),
      };

      const mockJob = {
        data: jobData,
      } as Job<InboundJob>;

      // First call returns localId, then get() returns null
      syncMappingRepository.findLocalIdByExternalId
        .mockResolvedValueOnce(1) // For UPDATE_LOCAL_LIST
        .mockResolvedValueOnce(null); // For CREATE_LOCAL_LIST fallback

      todoListsService.get.mockResolvedValue(null); // List not found

      const createdList: Partial<TodoList> = {
        id: 2,
        name: 'List Name',
        created_at: new Date(),
        updated_at: new Date(),
        deleted_at: null,
        todoItems: [],
      };

      todoListsService.create.mockResolvedValue(createdList as TodoList);

      const getListSpy = jest.spyOn(todoListsService, 'get');
      const createListSpy = jest.spyOn(todoListsService, 'create');

      await processor.handleInboundJob(mockJob);

      expect(getListSpy).toHaveBeenCalledWith(1);
      // Should fall back to creating the list
      expect(createListSpy).toHaveBeenCalledWith({
        name: 'List Name',
      });
    });

    it('should create list if localId not found during update', async () => {
      const externalList: ExternalTodoList = {
        id: 'ext-1',
        source_id: 'source-1',
        name: 'List Name',
        created_at: '2025-01-01T00:00:00Z',
        updated_at: '2025-01-01T00:00:00Z',
        items: [],
      };

      const jobData: InboundJob = {
        type: 'UPDATE_LOCAL_LIST',
        externalData: externalList,
        externalId: 'ext-1',
        timestamp: new Date(),
      };

      const mockJob = {
        data: jobData,
      } as Job<InboundJob>;

      // No local mapping found
      syncMappingRepository.findLocalIdByExternalId.mockResolvedValue(null);

      const createdList: Partial<TodoList> = {
        id: 2,
        name: 'List Name',
        created_at: new Date(),
        updated_at: new Date(),
        deleted_at: null,
        todoItems: [],
      };

      todoListsService.create.mockResolvedValue(createdList as TodoList);

      const createListSpy = jest.spyOn(todoListsService, 'create');

      await processor.handleInboundJob(mockJob);

      // Should fall back to creating the list
      expect(createListSpy).toHaveBeenCalledWith({
        name: 'List Name',
      });
    });
  });
});
