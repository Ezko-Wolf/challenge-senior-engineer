/* eslint-disable @typescript-eslint/no-unsafe-assignment */
/* eslint-disable @typescript-eslint/unbound-method */
import { Test, TestingModule } from '@nestjs/testing';
import { getQueueToken } from '@nestjs/bull';
import { Queue } from 'bull';
import { OutboundQueueService } from '../queue/outbound_queue.service';
import { QUEUE_NAMES } from '../interfaces/sync_job.interface';
import { TodoList } from '../../todo_list/entities/todo_list.entity';
import { TodoItem } from '../../todo_item/entities/todo_item.entity';

describe('OutboundQueueService', () => {
  let service: OutboundQueueService;
  let outboundQueue: jest.Mocked<Queue>;

  beforeEach(async () => {
    const mockQueue = {
      add: jest.fn().mockResolvedValue({}),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OutboundQueueService,
        {
          provide: getQueueToken(QUEUE_NAMES.OUTBOUND),
          useValue: mockQueue,
        },
      ],
    }).compile();

    service = module.get<OutboundQueueService>(OutboundQueueService);
    outboundQueue = module.get(getQueueToken(QUEUE_NAMES.OUTBOUND));

    jest.clearAllMocks();
  });

  describe('enqueueTodoListCreate', () => {
    it('should enqueue a TodoList creation job with correct configuration', async () => {
      const mockTodoList: TodoList = {
        id: 1,
        name: 'Shopping List',
        created_at: new Date(),
        updated_at: new Date(),
        deleted_at: null,
        todoItems: [],
      };

      await service.enqueueTodoListCreate(mockTodoList);

      expect(outboundQueue.add).toHaveBeenCalledWith(
        {
          type: 'PUSH_NEW_LIST',
          entityType: 'TodoList',
          localId: 1,
          localData: mockTodoList,
          timestamp: expect.any(Date),
        },
        {
          jobId: 'PUSH_NEW_LIST-TodoList-1',
          removeOnComplete: true,
          removeOnFail: false,
          attempts: 5,
          backoff: {
            type: 'exponential',
            delay: 2000,
          },
        },
      );
    });
  });

  describe('enqueueTodoListUpdate', () => {
    it('should enqueue a TodoList update job with correct configuration', async () => {
      const mockTodoList: TodoList = {
        id: 42,
        name: 'Updated Shopping List',
        created_at: new Date(),
        updated_at: new Date(),
        deleted_at: null,
        todoItems: [],
      };

      await service.enqueueTodoListUpdate(mockTodoList);

      expect(outboundQueue.add).toHaveBeenCalledWith(
        {
          type: 'PUSH_UPDATE_LIST',
          entityType: 'TodoList',
          localId: 42,
          localData: mockTodoList,
          timestamp: expect.any(Date),
        },
        {
          jobId: 'PUSH_UPDATE_LIST-TodoList-42',
          removeOnComplete: true,
          removeOnFail: false,
          attempts: 5,
          backoff: {
            type: 'exponential',
            delay: 2000,
          },
        },
      );
    });
  });

  describe('enqueueTodoListDelete', () => {
    it('should enqueue a TodoList deletion job with correct configuration', async () => {
      const mockTodoList: TodoList = {
        id: 10,
        name: 'List to Delete',
        created_at: new Date(),
        updated_at: new Date(),
        deleted_at: null,
        todoItems: [],
      };

      await service.enqueueTodoListDelete(mockTodoList);

      expect(outboundQueue.add).toHaveBeenCalledWith(
        {
          type: 'PUSH_DELETE_LIST',
          entityType: 'TodoList',
          localId: 10,
          localData: mockTodoList,
          timestamp: expect.any(Date),
        },
        {
          jobId: 'PUSH_DELETE_LIST-TodoList-10',
          removeOnComplete: true,
          removeOnFail: false,
          attempts: 5,
          backoff: {
            type: 'exponential',
            delay: 2000,
          },
        },
      );
    });
  });

  describe('enqueueTodoItemCreate', () => {
    it('should enqueue a TodoItem creation job with correct configuration', async () => {
      const mockTodoItem: TodoItem = {
        id: 5,
        title: 'Buy milk',
        description: 'Get 2% milk',
        done: false,
        created_at: new Date(),
        updated_at: new Date(),
        deleted_at: null,
        todoListId: 1,
      };

      await service.enqueueTodoItemCreate(mockTodoItem);

      expect(outboundQueue.add).toHaveBeenCalledWith(
        {
          type: 'PUSH_NEW_ITEM',
          entityType: 'TodoItem',
          localId: 5,
          localData: mockTodoItem,
          timestamp: expect.any(Date),
        },
        {
          jobId: 'PUSH_NEW_ITEM-TodoItem-5',
          removeOnComplete: true,
          removeOnFail: false,
          attempts: 5,
          backoff: {
            type: 'exponential',
            delay: 2000,
          },
        },
      );
    });
  });

  describe('enqueueTodoItemUpdate', () => {
    it('should enqueue a TodoItem update job with correct configuration', async () => {
      const mockTodoItem: TodoItem = {
        id: 15,
        title: 'Buy bread',
        description: 'Whole wheat',
        done: true,
        created_at: new Date(),
        updated_at: new Date(),
        deleted_at: null,
        todoListId: 1,
      };

      await service.enqueueTodoItemUpdate(mockTodoItem);

      expect(outboundQueue.add).toHaveBeenCalledWith(
        {
          type: 'PUSH_UPDATE_ITEM',
          entityType: 'TodoItem',
          localId: 15,
          localData: mockTodoItem,
          timestamp: expect.any(Date),
        },
        {
          jobId: 'PUSH_UPDATE_ITEM-TodoItem-15',
          removeOnComplete: true,
          removeOnFail: false,
          attempts: 5,
          backoff: {
            type: 'exponential',
            delay: 2000,
          },
        },
      );
    });
  });

  describe('enqueueTodoItemDelete', () => {
    it('should enqueue a TodoItem deletion job with correct configuration', async () => {
      const mockTodoItem: TodoItem = {
        id: 20,
        title: 'Item to delete',
        description: 'Description',
        done: false,
        created_at: new Date(),
        updated_at: new Date(),
        deleted_at: null,
        todoListId: 1,
      };

      await service.enqueueTodoItemDelete(mockTodoItem);

      expect(outboundQueue.add).toHaveBeenCalledWith(
        {
          type: 'PUSH_DELETE_ITEM',
          entityType: 'TodoItem',
          localId: 20,
          localData: mockTodoItem,
          timestamp: expect.any(Date),
        },
        {
          jobId: 'PUSH_DELETE_ITEM-TodoItem-20',
          removeOnComplete: true,
          removeOnFail: false,
          attempts: 5,
          backoff: {
            type: 'exponential',
            delay: 2000,
          },
        },
      );
    });
  });
});
