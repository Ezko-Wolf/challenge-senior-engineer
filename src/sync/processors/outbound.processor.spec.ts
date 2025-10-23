/* eslint-disable @typescript-eslint/unbound-method */

import { Test, TestingModule } from '@nestjs/testing';
import { OutboundProcessor } from './outbound.processor';
import { ExternalApiService } from '../../external-api/external-api.service';
import { TodoListsService } from '../../todo_lists/todo_lists.service';
import { TodoItemService } from '../../todo_item/todo_item.service';
import { SyncRegisterService } from '../sync_register.service';
import { Job } from 'bull';
import { OutboundJob } from '../interfaces/job.interface';
import { TodoList } from '../../todo_lists/todo_list.entity';
import { TodoItem } from '../../todo_item/todo_item.entity';

describe('OutboundProcessor', () => {
  let processor: OutboundProcessor;
  let externalApiService: jest.Mocked<ExternalApiService>;
  let todoListsService: jest.Mocked<TodoListsService>;
  let syncRegisterService: jest.Mocked<SyncRegisterService>;

  const mockExternalApiService = {
    createTodoList: jest.fn(),
    updateTodoList: jest.fn(),
    deleteTodoList: jest.fn(),
    getTodoList: jest.fn(),
  };

  const mockTodoListsService = {
    update: jest.fn(),
    get: jest.fn(),
  };

  const mockTodoItemService = {
    get: jest.fn(),
  };

  const mockSyncRegisterService = {
    findLocalIdByExternalId: jest.fn(),
    findExternalIdByLocalId: jest.fn(),
    upsert: jest.fn(),
    deleteByLocalId: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OutboundProcessor,
        {
          provide: ExternalApiService,
          useValue: mockExternalApiService,
        },
        {
          provide: TodoListsService,
          useValue: mockTodoListsService,
        },
        {
          provide: TodoItemService,
          useValue: mockTodoItemService,
        },
        {
          provide: SyncRegisterService,
          useValue: mockSyncRegisterService,
        },
      ],
    }).compile();

    processor = module.get<OutboundProcessor>(OutboundProcessor);
    externalApiService = module.get(ExternalApiService);
    todoListsService = module.get(TodoListsService);
    syncRegisterService = module.get(SyncRegisterService);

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
      expect(syncRegisterService.upsert).toHaveBeenCalledWith(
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

      syncRegisterService.findExternalIdByLocalId.mockResolvedValue('ext-1');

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

      syncRegisterService.findExternalIdByLocalId.mockResolvedValue(null);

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

      syncRegisterService.findExternalIdByLocalId.mockResolvedValue('ext-1');

      await processor.handleOutboundJob(mockJob);

      expect(externalApiService.deleteTodoList).toHaveBeenCalledWith('ext-1');
      expect(syncRegisterService.deleteByLocalId).toHaveBeenCalledWith(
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

      syncRegisterService.findExternalIdByLocalId.mockResolvedValue(null);

      await processor.handleOutboundJob(mockJob);

      expect(externalApiService.deleteTodoList).not.toHaveBeenCalled();
    });
  });

  describe('PUSH_NEW_ITEM', () => {
    it('should push a new item to external API', async () => {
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

      syncRegisterService.findExternalIdByLocalId.mockResolvedValue(
        'ext-list-1',
      );

      externalApiService.getTodoList.mockResolvedValue({
        id: 'ext-list-1',
        source_id: 'source-1',
        name: 'Test List',
        created_at: '2025-01-01T00:00:00Z',
        updated_at: '2025-01-01T00:00:00Z',
        items: [],
      });

      await processor.handleOutboundJob(mockJob);

      expect(todoListsService.get).toHaveBeenCalledWith(1);
      expect(externalApiService.getTodoList).toHaveBeenCalledWith('ext-list-1');
    });
  });
});
