import { Test, TestingModule } from '@nestjs/testing';
import { OutboundSyncProcessor } from '../processors/outbound_sync.processor';
import { ExternalApiService } from '../../external_api/services/external_api.service';
import { TodoListService } from '../../todo_list/services/todo_list.service';
import { TodoItemService } from '../../todo_item/services/todo_item.service';
import { SyncMappingService } from '../services/sync_mapping.service';
import { ChecksumService } from '../services/checksum.service';
import { Job } from 'bull';
import { OutboundJob } from '../interfaces/sync_job.interface';
import { TodoList } from '../../todo_list/entities/todo_list.entity';
import { TodoItem } from '../../todo_item/entities/todo_item.entity';

describe('OutboundSyncProcessor', () => {
  let processor: OutboundSyncProcessor;
  let externalApiService: jest.Mocked<ExternalApiService>;
  let todoListsService: jest.Mocked<TodoListService>;
  let syncMappingService: jest.Mocked<SyncMappingService>;

  const mockExternalApiService = {
    createTodoList: jest.fn(),
    updateTodoList: jest.fn(),
    deleteTodoList: jest.fn(),
    getTodoList: jest.fn(),
    updateTodoItem: jest.fn(),
    deleteTodoItem: jest.fn(),
  };

  const mockTodoListService = {
    update: jest.fn(),
    get: jest.fn(),
  };

  const mockTodoItemService = {
    get: jest.fn(),
  };

  const mocksyncMappingService = {
    findLocalIdByExternalId: jest.fn(),
    findExternalIdByLocalId: jest.fn(),
    create: jest.fn(),
    updateSync: jest.fn(),
    deleteByLocalId: jest.fn(),
  };

  const mockChecksumService = {
    calculateForList: jest.fn(),
    calculateForItem: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OutboundSyncProcessor,
        {
          provide: ExternalApiService,
          useValue: mockExternalApiService,
        },
        {
          provide: TodoListService,
          useValue: mockTodoListService,
        },
        {
          provide: TodoItemService,
          useValue: mockTodoItemService,
        },
        {
          provide: SyncMappingService,
          useValue: mocksyncMappingService,
        },
        {
          provide: ChecksumService,
          useValue: mockChecksumService,
        },
      ],
    }).compile();

    processor = module.get<OutboundSyncProcessor>(OutboundSyncProcessor);
    externalApiService = module.get(ExternalApiService);
    todoListsService = module.get(TodoListService);
    syncMappingService = module.get(SyncMappingService);

    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(processor).toBeDefined();
  });

  describe('PUSH_NEW_LIST', () => {
    it('should push a new list to external API', async () => {
      const localList = {
        id: 1,
        name: 'Test List',
      } as TodoList;

      const jobData: OutboundJob = {
        type: 'PUSH_NEW_LIST',
        entityType: 'TodoList',
        localId: 1,
        localData: localList,
        timestamp: new Date(),
      };

      const mockJob = {
        data: jobData,
      } as Job<OutboundJob>;

      externalApiService.createTodoList.mockResolvedValue({
        id: 'ext-1',
        source_id: 'local-instance-1-list-1',
        name: 'Test List',
        created_at: '2025-01-01T00:00:00Z',
        updated_at: '2025-01-01T00:00:00Z',
        items: [],
      });

      const createTodoListSpy = jest.spyOn(
        externalApiService,
        'createTodoList',
      );
      const createSyncSpy = jest.spyOn(syncMappingService, 'create');

      await processor.handleOutboundJob(mockJob);

      expect(createTodoListSpy).toHaveBeenCalledWith({
        source_id: 'local-instance-1-list-1',
        name: 'Test List',
        items: [],
      });
      expect(createSyncSpy).toHaveBeenCalledWith(1, 'ext-1', 'TodoList');
    });
  });

  describe('PUSH_UPDATE_LIST', () => {
    it('should update a list in external API', async () => {
      const localList = {
        id: 1,
        name: 'Updated List',
      } as TodoList;

      const jobData: OutboundJob = {
        type: 'PUSH_UPDATE_LIST',
        entityType: 'TodoList',
        localId: 1,
        localData: localList,
        timestamp: new Date(),
      };

      const mockJob = {
        data: jobData,
      } as Job<OutboundJob>;

      syncMappingService.findExternalIdByLocalId.mockResolvedValue('ext-1');

      const updateTodoListSpy = jest.spyOn(
        externalApiService,
        'updateTodoList',
      );

      await processor.handleOutboundJob(mockJob);

      expect(updateTodoListSpy).toHaveBeenCalledWith('ext-1', {
        name: 'Updated List',
      });
    });

    it('should not update if list has no external_id', async () => {
      const localList = {
        id: 1,
        name: 'Test List',
      } as TodoList;

      const jobData: OutboundJob = {
        type: 'PUSH_UPDATE_LIST',
        entityType: 'TodoList',
        localId: 1,
        localData: localList,
        timestamp: new Date(),
      };

      const mockJob = {
        data: jobData,
      } as Job<OutboundJob>;

      syncMappingService.findExternalIdByLocalId.mockResolvedValue(null);

      const updateTodoListSpy = jest.spyOn(
        externalApiService,
        'updateTodoList',
      );

      await processor.handleOutboundJob(mockJob);

      expect(updateTodoListSpy).not.toHaveBeenCalled();
    });
  });

  describe('PUSH_DELETE_LIST', () => {
    it('should delete a list from external API', async () => {
      const localList = {
        id: 1,
        name: 'Test List',
      } as TodoList;

      const jobData: OutboundJob = {
        type: 'PUSH_DELETE_LIST',
        entityType: 'TodoList',
        localId: 1,
        localData: localList,
        timestamp: new Date(),
      };

      const mockJob = {
        data: jobData,
      } as Job<OutboundJob>;

      syncMappingService.findExternalIdByLocalId.mockResolvedValue('ext-1');

      const deleteTodoListSpy = jest.spyOn(
        externalApiService,
        'deleteTodoList',
      );
      const deleteByLocalIdSpy = jest.spyOn(
        syncMappingService,
        'deleteByLocalId',
      );

      await processor.handleOutboundJob(mockJob);

      expect(deleteTodoListSpy).toHaveBeenCalledWith('ext-1');
      expect(deleteByLocalIdSpy).toHaveBeenCalledWith(1, 'TodoList');
    });

    it('should not delete if list has no external_id', async () => {
      const localList = {
        id: 1,
        name: 'Test List',
      } as TodoList;

      const jobData: OutboundJob = {
        type: 'PUSH_DELETE_LIST',
        entityType: 'TodoList',
        localId: 1,
        localData: localList,
        timestamp: new Date(),
      };

      const mockJob = {
        data: jobData,
      } as Job<OutboundJob>;

      syncMappingService.findExternalIdByLocalId.mockResolvedValue(null);

      const deleteTodoListSpy = jest.spyOn(
        externalApiService,
        'deleteTodoList',
      );

      await processor.handleOutboundJob(mockJob);

      expect(deleteTodoListSpy).not.toHaveBeenCalled();
    });
  });

  describe('PUSH_NEW_ITEM', () => {
    it('should log warning - external API does not support adding items directly', async () => {
      const localItem = {
        id: 1,
        title: 'Test Item',
        description: 'Test Description',
        done: false,
        todoListId: 1,
      } as TodoItem;

      const jobData: OutboundJob = {
        type: 'PUSH_NEW_ITEM',
        entityType: 'TodoItem',
        localId: 1,
        localData: localItem,
        timestamp: new Date(),
      };

      const mockJob = {
        data: jobData,
      } as Job<OutboundJob>;

      todoListsService.get.mockResolvedValue({
        id: 1,
      } as TodoList);

      syncMappingService.findExternalIdByLocalId.mockResolvedValue(
        'ext-list-1',
      );

      const getListSpy = jest.spyOn(todoListsService, 'get');
      const findExternalIdSpy = jest.spyOn(
        syncMappingService,
        'findExternalIdByLocalId',
      );

      await processor.handleOutboundJob(mockJob);

      // Verify it gets the parent list and checks for external ID
      expect(getListSpy).toHaveBeenCalledWith(1);
      expect(findExternalIdSpy).toHaveBeenCalledWith(1, 'TodoList');
      // Note: The actual implementation logs a warning that the API doesn't support this operation
    });
  });

  describe('PUSH_UPDATE_ITEM', () => {
    it('should log item update (external API does not support direct item updates)', async () => {
      const localItem: TodoItem = {
        id: 5,
        title: 'Updated Item',
        description: 'Updated Description',
        done: true,
        todoListId: 1,
        created_at: new Date(),
        updated_at: new Date(),
        deleted_at: null,
        version: 2,
      };

      const jobData: OutboundJob = {
        type: 'PUSH_UPDATE_ITEM',
        entityType: 'TodoItem',
        localId: 5,
        localData: localItem,
        timestamp: new Date(),
      };

      const mockJob = {
        data: jobData,
      } as Job<OutboundJob>;

      // Mock to get parent list
      todoListsService.get.mockResolvedValue({
        id: 1,
        name: 'Parent List',
      } as TodoList);

      // Mock external IDs - processor first checks item, then parent list
      syncMappingService.findExternalIdByLocalId
        .mockResolvedValueOnce('ext-item-5') // First call for item
        .mockResolvedValueOnce('ext-list-1'); // Second call for parent list

      const findExternalIdSpy = jest.spyOn(
        syncMappingService,
        'findExternalIdByLocalId',
      );
      const getListSpy = jest.spyOn(todoListsService, 'get');

      await processor.handleOutboundJob(mockJob);

      expect(findExternalIdSpy).toHaveBeenCalledWith(5, 'TodoItem');
      expect(getListSpy).toHaveBeenCalledWith(1);
      expect(findExternalIdSpy).toHaveBeenCalledWith(1, 'TodoList');
      // Note: External API doesn't support direct item updates
      // The processor only logs this operation
    });

    it('should not update if item has no external_id', async () => {
      const localItem: TodoItem = {
        id: 5,
        title: 'Item',
        description: 'Description',
        done: false,
        todoListId: 1,
        created_at: new Date(),
        updated_at: new Date(),
        deleted_at: null,
        version: 1,
      };

      const jobData: OutboundJob = {
        type: 'PUSH_UPDATE_ITEM',
        entityType: 'TodoItem',
        localId: 5,
        localData: localItem,
        timestamp: new Date(),
      };

      const mockJob = {
        data: jobData,
      } as Job<OutboundJob>;

      todoListsService.get.mockResolvedValue({
        id: 1,
      } as TodoList);

      syncMappingService.findExternalIdByLocalId
        .mockResolvedValueOnce('ext-list-1')
        .mockResolvedValueOnce(null); // No external ID for item

      mockExternalApiService.updateTodoItem = jest.fn();

      const updateTodoItemSpy = jest.spyOn(
        mockExternalApiService,
        'updateTodoItem',
      );

      await processor.handleOutboundJob(mockJob);

      expect(updateTodoItemSpy).not.toHaveBeenCalled();
    });
  });

  describe('PUSH_DELETE_ITEM', () => {
    it('should delete sync register (external API does not support direct item deletes)', async () => {
      const localItem: TodoItem = {
        id: 5,
        title: 'Item to delete',
        description: 'Description',
        done: false,
        todoListId: 1,
        created_at: new Date(),
        updated_at: new Date(),
        deleted_at: null,
        version: 1,
      };

      const jobData: OutboundJob = {
        type: 'PUSH_DELETE_ITEM',
        entityType: 'TodoItem',
        localId: 5,
        localData: localItem,
        timestamp: new Date(),
      };

      const mockJob = {
        data: jobData,
      } as Job<OutboundJob>;

      syncMappingService.findExternalIdByLocalId.mockResolvedValue(
        'ext-item-5',
      );

      const findExternalIdSpy = jest.spyOn(
        syncMappingService,
        'findExternalIdByLocalId',
      );
      const deleteByLocalIdSpy = jest.spyOn(
        syncMappingService,
        'deleteByLocalId',
      );

      await processor.handleOutboundJob(mockJob);

      expect(findExternalIdSpy).toHaveBeenCalledWith(5, 'TodoItem');
      // Should delete sync register
      expect(deleteByLocalIdSpy).toHaveBeenCalledWith(5, 'TodoItem');
      // Note: External API doesn't support direct item deletes
      // The processor only logs this operation and removes sync register
    });

    it('should not delete if item has no external_id', async () => {
      const localItem: TodoItem = {
        id: 5,
        title: 'Item',
        description: 'Description',
        done: false,
        todoListId: 1,
        created_at: new Date(),
        updated_at: new Date(),
        deleted_at: null,
        version: 1,
      };

      const jobData: OutboundJob = {
        type: 'PUSH_DELETE_ITEM',
        entityType: 'TodoItem',
        localId: 5,
        localData: localItem,
        timestamp: new Date(),
      };

      const mockJob = {
        data: jobData,
      } as Job<OutboundJob>;

      todoListsService.get.mockResolvedValue({
        id: 1,
      } as TodoList);

      syncMappingService.findExternalIdByLocalId
        .mockResolvedValueOnce('ext-list-1')
        .mockResolvedValueOnce(null); // No external ID for item

      mockExternalApiService.deleteTodoItem = jest.fn();

      const deleteTodoItemSpy = jest.spyOn(
        mockExternalApiService,
        'deleteTodoItem',
      );

      await processor.handleOutboundJob(mockJob);

      expect(deleteTodoItemSpy).not.toHaveBeenCalled();
    });
  });

  describe('Error handling', () => {
    it('should handle errors gracefully when creating list fails', async () => {
      const localList = {
        id: 1,
        name: 'Test List',
      } as TodoList;

      const jobData: OutboundJob = {
        type: 'PUSH_NEW_LIST',
        entityType: 'TodoList',
        localId: 1,
        localData: localList,
        timestamp: new Date(),
      };

      const mockJob = {
        data: jobData,
        attemptsMade: 1,
      } as Job<OutboundJob>;

      externalApiService.createTodoList.mockRejectedValue(
        new Error('Network error'),
      );

      await expect(processor.handleOutboundJob(mockJob)).rejects.toThrow(
        'Network error',
      );
    });

    it('should handle errors when updating list fails', async () => {
      const localList = {
        id: 1,
        name: 'Test List',
      } as TodoList;

      const jobData: OutboundJob = {
        type: 'PUSH_UPDATE_LIST',
        entityType: 'TodoList',
        localId: 1,
        localData: localList,
        timestamp: new Date(),
      };

      const mockJob = {
        data: jobData,
        attemptsMade: 2,
      } as Job<OutboundJob>;

      // Reset and reconfigure mocks to avoid test interference
      syncMappingService.findExternalIdByLocalId.mockReset();
      syncMappingService.findExternalIdByLocalId.mockResolvedValue('ext-1');

      externalApiService.updateTodoList.mockReset();
      externalApiService.updateTodoList.mockRejectedValue(
        new Error('API unavailable'),
      );

      await expect(processor.handleOutboundJob(mockJob)).rejects.toThrow(
        'API unavailable',
      );
    });
  });
});
