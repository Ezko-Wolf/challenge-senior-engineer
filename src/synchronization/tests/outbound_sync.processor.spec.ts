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
  let externalApiServiceMock: jest.Mocked<
    Pick<
      ExternalApiService,
      | 'createTodoList'
      | 'updateTodoList'
      | 'deleteTodoList'
      | 'updateTodoItem'
      | 'deleteTodoItem'
    >
  >;
  let todoListServiceMock: jest.Mocked<Pick<TodoListService, 'update' | 'get'>>;
  let todoItemServiceMock: jest.Mocked<Pick<TodoItemService, 'get'>>;
  let syncMappingServiceMock: jest.Mocked<
    Pick<
      SyncMappingService,
      | 'findLocalIdByExternalId'
      | 'findExternalIdByLocalId'
      | 'create'
      | 'updateSync'
      | 'deleteByLocalId'
    >
  >;
  let checksumServiceMock: jest.Mocked<
    Pick<ChecksumService, 'calculateForList' | 'calculateForItem'>
  >;

  beforeEach(async () => {
    externalApiServiceMock = {
      createTodoList: jest.fn(),
      updateTodoList: jest.fn(),
      deleteTodoList: jest.fn(),
      updateTodoItem: jest.fn(),
      deleteTodoItem: jest.fn(),
    };

    todoListServiceMock = {
      update: jest.fn(),
      get: jest.fn(),
    };

    todoItemServiceMock = {
      get: jest.fn(),
    };

    syncMappingServiceMock = {
      findLocalIdByExternalId: jest.fn(),
      findExternalIdByLocalId: jest.fn(),
      create: jest.fn(),
      updateSync: jest.fn(),
      deleteByLocalId: jest.fn(),
    };

    checksumServiceMock = {
      calculateForList: jest.fn(),
      calculateForItem: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OutboundSyncProcessor,
        {
          provide: ExternalApiService,
          useValue: externalApiServiceMock,
        },
        {
          provide: TodoListService,
          useValue: todoListServiceMock,
        },
        {
          provide: TodoItemService,
          useValue: todoItemServiceMock,
        },
        {
          provide: SyncMappingService,
          useValue: syncMappingServiceMock,
        },
        {
          provide: ChecksumService,
          useValue: checksumServiceMock,
        },
      ],
    }).compile();

    processor = module.get<OutboundSyncProcessor>(OutboundSyncProcessor);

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

      checksumServiceMock.calculateForList.mockReturnValue('checksum-abc123');

      externalApiServiceMock.createTodoList.mockResolvedValue({
        id: 'ext-1',
        source_id: 'local-instance-1-list-1',
        name: 'Test List',
        created_at: '2025-01-01T00:00:00Z',
        updated_at: '2025-01-01T00:00:00Z',
        items: [],
      });

      await processor.handleOutboundJob(mockJob);

      expect(externalApiServiceMock.createTodoList).toHaveBeenCalledWith({
        source_id: 'local-instance-1-list-1',
        name: 'Test List',
        items: [],
      });
      expect(syncMappingServiceMock.create).toHaveBeenCalledWith(
        1,
        'ext-1',
        'TodoList',
        'external-api',
        'checksum-abc123',
      );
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

      syncMappingServiceMock.findExternalIdByLocalId.mockResolvedValue('ext-1');

      await processor.handleOutboundJob(mockJob);

      expect(externalApiServiceMock.updateTodoList).toHaveBeenCalledWith(
        'ext-1',
        {
          name: 'Updated List',
        },
      );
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

      syncMappingServiceMock.findExternalIdByLocalId.mockResolvedValue(null);

      await processor.handleOutboundJob(mockJob);

      expect(externalApiServiceMock.updateTodoList).not.toHaveBeenCalled();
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

      syncMappingServiceMock.findExternalIdByLocalId.mockResolvedValue('ext-1');

      await processor.handleOutboundJob(mockJob);

      expect(externalApiServiceMock.deleteTodoList).toHaveBeenCalledWith(
        'ext-1',
      );
      expect(syncMappingServiceMock.deleteByLocalId).toHaveBeenCalledWith(
        1,
        'TodoList',
      );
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

      syncMappingServiceMock.findExternalIdByLocalId.mockResolvedValue(null);

      await processor.handleOutboundJob(mockJob);

      expect(externalApiServiceMock.deleteTodoList).not.toHaveBeenCalled();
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

      // Mock external IDs - processor first checks item, then parent list
      syncMappingServiceMock.findExternalIdByLocalId
        .mockResolvedValueOnce('ext-item-5') // First call for item
        .mockResolvedValueOnce('ext-list-1'); // Second call for parent list

      await processor.handleOutboundJob(mockJob);

      expect(
        syncMappingServiceMock.findExternalIdByLocalId,
      ).toHaveBeenCalledWith(5, 'TodoItem');
      expect(
        syncMappingServiceMock.findExternalIdByLocalId,
      ).toHaveBeenCalledWith(1, 'TodoList');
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

      todoListServiceMock.get.mockResolvedValue({
        id: 1,
      } as TodoList);

      syncMappingServiceMock.findExternalIdByLocalId
        .mockResolvedValueOnce('ext-list-1')
        .mockResolvedValueOnce(null); // No external ID for item

      externalApiServiceMock.updateTodoItem = jest.fn();

      await processor.handleOutboundJob(mockJob);

      expect(externalApiServiceMock.updateTodoItem).not.toHaveBeenCalled();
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

      syncMappingServiceMock.findExternalIdByLocalId.mockResolvedValue(
        'ext-item-5',
      );

      await processor.handleOutboundJob(mockJob);

      expect(
        syncMappingServiceMock.findExternalIdByLocalId,
      ).toHaveBeenCalledWith(5, 'TodoItem');
      // Should delete sync register
      expect(syncMappingServiceMock.deleteByLocalId).toHaveBeenCalledWith(
        5,
        'TodoItem',
      );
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

      todoListServiceMock.get.mockResolvedValue({
        id: 1,
      } as TodoList);

      syncMappingServiceMock.findExternalIdByLocalId
        .mockResolvedValueOnce('ext-list-1')
        .mockResolvedValueOnce(null); // No external ID for item

      externalApiServiceMock.deleteTodoItem = jest.fn();

      await processor.handleOutboundJob(mockJob);

      expect(externalApiServiceMock.deleteTodoItem).not.toHaveBeenCalled();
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

      externalApiServiceMock.createTodoList.mockRejectedValue(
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
      syncMappingServiceMock.findExternalIdByLocalId.mockReset();
      syncMappingServiceMock.findExternalIdByLocalId.mockResolvedValue('ext-1');

      externalApiServiceMock.updateTodoList.mockReset();
      externalApiServiceMock.updateTodoList.mockRejectedValue(
        new Error('API unavailable'),
      );

      await expect(processor.handleOutboundJob(mockJob)).rejects.toThrow(
        'API unavailable',
      );
    });
  });
});
