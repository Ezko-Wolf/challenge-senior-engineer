/* eslint-disable @typescript-eslint/unbound-method */

import { Test, TestingModule } from '@nestjs/testing';
import { InboundProcessor } from './inbound.processor';
import { TodoListsService } from '../../todo_lists/todo_lists.service';
import { TodoItemService } from '../../todo_item/todo_item.service';
import { SyncRegisterService } from '../sync_register.service';
import { Job } from 'bull';
import { InboundJob } from '../interfaces/job.interface';
import { ExternalTodoList } from '../../external-api/interfaces/external-todo-list.interface';
import { ExternalTodoItem } from '../../external-api/interfaces/external-todo-item.interface';

describe('InboundProcessor', () => {
  let processor: InboundProcessor;
  let todoListsService: jest.Mocked<TodoListsService>;
  let todoItemService: jest.Mocked<TodoItemService>;
  let syncRegisterService: jest.Mocked<SyncRegisterService>;

  const mockTodoListsService = {
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  };

  const mockTodoItemService = {
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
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
        InboundProcessor,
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

    processor = module.get<InboundProcessor>(InboundProcessor);
    todoListsService = module.get(TodoListsService);
    todoItemService = module.get(TodoItemService);
    syncRegisterService = module.get(SyncRegisterService);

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

      syncRegisterService.findLocalIdByExternalId.mockResolvedValue(null);
      todoListsService.create.mockResolvedValue({
        id: 1,
        name: 'Test List',
      } as any);
      todoItemService.create.mockResolvedValue({} as any);

      await processor.handleInboundJob(mockJob);

      expect(syncRegisterService.findLocalIdByExternalId).toHaveBeenCalledWith(
        'ext-1',
        'TodoList',
      );
      expect(todoListsService.create).toHaveBeenCalledWith({
        name: 'Test List',
      });
      expect(syncRegisterService.upsert).toHaveBeenCalledWith(
        1,
        'ext-1',
        'TodoList',
      );
      expect(todoItemService.create).toHaveBeenCalledWith({
        title: 'Test Item',
        description: 'Test Item',
        done: false,
        todoListId: 1,
      });
      expect(syncRegisterService.upsert).toHaveBeenCalledWith(
        undefined,
        'item-1',
        'TodoItem',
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

      syncRegisterService.findLocalIdByExternalId.mockResolvedValue(1);

      await processor.handleInboundJob(mockJob);

      expect(syncRegisterService.findLocalIdByExternalId).toHaveBeenCalledWith(
        'ext-1',
        'TodoList',
      );
      expect(todoListsService.create).not.toHaveBeenCalled();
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

      syncRegisterService.findLocalIdByExternalId.mockResolvedValue(1);

      await processor.handleInboundJob(mockJob);

      expect(todoListsService.update).toHaveBeenCalledWith(1, {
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

      syncRegisterService.findLocalIdByExternalId.mockResolvedValue(1);

      await processor.handleInboundJob(mockJob);

      expect(todoListsService.delete).toHaveBeenCalledWith(1);
      expect(syncRegisterService.deleteByLocalId).toHaveBeenCalledWith(
        1,
        'TodoList',
      );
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

      syncRegisterService.findLocalIdByExternalId.mockResolvedValue(1);

      await processor.handleInboundJob(mockJob);

      expect(todoItemService.update).toHaveBeenCalledWith(1, {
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

      syncRegisterService.findLocalIdByExternalId.mockResolvedValue(1);

      await processor.handleInboundJob(mockJob);

      expect(todoItemService.delete).toHaveBeenCalledWith(1);
      expect(syncRegisterService.deleteByLocalId).toHaveBeenCalledWith(
        1,
        'TodoItem',
      );
    });
  });
});
