/* eslint-disable @typescript-eslint/unbound-method */

import { Test, TestingModule } from '@nestjs/testing';
import { OutboundSyncProcessor } from '../processors/outbound_sync.processor';
import { ExternalApiService } from '../../external_api/services/external_api.service';
import { TodoListService } from '../../todo_list/services/todo_list.service';
import { TodoItemService } from '../../todo_item/services/todo_item.service';
import { SyncMappingRepository } from '../services/sync_mapping.repository';
import { Job } from 'bull';
import { OutboundJob } from '../interfaces/sync_job.interface';
import { TodoList } from '../../todo_list/entities/todo_list.entity';
import { TodoItem } from '../../todo_item/entities/todo_item.entity';

describe('OutboundSyncProcessor', () => {
  let processor: OutboundSyncProcessor;
  let externalApiService: jest.Mocked<ExternalApiService>;
  let todoListsService: jest.Mocked<TodoListService>;
  let syncMappingRepository: jest.Mocked<SyncMappingRepository>;

  const mockExternalApiService = {
    createTodoList: jest.fn(),
    updateTodoList: jest.fn(),
    deleteTodoList: jest.fn(),
    getTodoList: jest.fn(),
  };

  const mockTodoListService = {
    update: jest.fn(),
    get: jest.fn(),
  };

  const mockTodoItemService = {
    get: jest.fn(),
  };

  const mockSyncMappingRepository = {
    findLocalIdByExternalId: jest.fn(),
    findExternalIdByLocalId: jest.fn(),
    upsert: jest.fn(),
    deleteByLocalId: jest.fn(),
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
          provide: SyncMappingRepository,
          useValue: mockSyncMappingRepository,
        },
      ],
    }).compile();

    processor = module.get<OutboundSyncProcessor>(OutboundSyncProcessor);
    externalApiService = module.get(ExternalApiService);
    todoListsService = module.get(TodoListService);
    syncMappingRepository = module.get(SyncMappingRepository);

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

      await processor.handleOutboundJob(mockJob);

      expect(externalApiService.createTodoList).toHaveBeenCalledWith({
        source_id: 'local-instance-1-list-1',
        name: 'Test List',
        items: [],
      });
      expect(syncMappingRepository.upsert).toHaveBeenCalledWith(
        1,
        'ext-1',
        'TodoList',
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

      syncMappingRepository.findExternalIdByLocalId.mockResolvedValue('ext-1');

      await processor.handleOutboundJob(mockJob);

      expect(externalApiService.updateTodoList).toHaveBeenCalledWith('ext-1', {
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

      syncMappingRepository.findExternalIdByLocalId.mockResolvedValue(null);

      await processor.handleOutboundJob(mockJob);

      expect(externalApiService.updateTodoList).not.toHaveBeenCalled();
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

      syncMappingRepository.findExternalIdByLocalId.mockResolvedValue('ext-1');

      await processor.handleOutboundJob(mockJob);

      expect(externalApiService.deleteTodoList).toHaveBeenCalledWith('ext-1');
      expect(syncMappingRepository.deleteByLocalId).toHaveBeenCalledWith(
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

      syncMappingRepository.findExternalIdByLocalId.mockResolvedValue(null);

      await processor.handleOutboundJob(mockJob);

      expect(externalApiService.deleteTodoList).not.toHaveBeenCalled();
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

      syncMappingRepository.findExternalIdByLocalId.mockResolvedValue(
        'ext-list-1',
      );

      await processor.handleOutboundJob(mockJob);

      // Verify it gets the parent list and checks for external ID
      expect(todoListsService.get).toHaveBeenCalledWith(1);
      expect(
        syncMappingRepository.findExternalIdByLocalId,
      ).toHaveBeenCalledWith(1, 'TodoList');
      // Note: The actual implementation logs a warning that the API doesn't support this operation
    });
  });
});
