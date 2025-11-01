/* eslint-disable @typescript-eslint/no-unsafe-assignment */
/* eslint-disable @typescript-eslint/no-unsafe-member-access */
/* eslint-disable @typescript-eslint/no-unsafe-call */
import { Test, TestingModule } from '@nestjs/testing';
import { getQueueToken } from '@nestjs/bull';
import { InboundQueueService } from '../queue/inbound_queue.service';
import { QUEUE_NAMES } from '../interfaces/sync_job.interface';
import { ExternalTodoList } from '../../external_api/interfaces/external_todo_list.interface';
import { ExternalTodoItem } from '../../external_api/interfaces/external_todo_item.interface';

describe('InboundQueueService', () => {
  let service: InboundQueueService;
  let mockQueue: any;

  beforeEach(async () => {
    mockQueue = {
      add: jest.fn().mockResolvedValue({}),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        InboundQueueService,
        {
          provide: getQueueToken(QUEUE_NAMES.INBOUND),
          useValue: mockQueue,
        },
      ],
    }).compile();

    service = module.get<InboundQueueService>(InboundQueueService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('enqueueCreateLocalList', () => {
    it('should enqueue CREATE_LOCAL_LIST job with correct configuration', async () => {
      const externalList: ExternalTodoList = {
        id: 'ext-list-1',
        source_id: 'source-1',
        name: 'Test List',
        items: [],
        created_at: '2024-01-01T00:00:00Z',
        updated_at: '2024-01-01T00:00:00Z',
      };

      await service.enqueueCreateLocalList(externalList);

      expect(mockQueue.add).toHaveBeenCalledTimes(1);
      expect(mockQueue.add).toHaveBeenCalledWith(
        {
          type: 'CREATE_LOCAL_LIST',
          externalData: externalList,
          externalId: 'ext-list-1',
          timestamp: expect.any(Date),
        },
        {
          jobId: 'CREATE_LOCAL_LIST-ext-list-1',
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

    it('should throw error if queue.add fails', async () => {
      const externalList: ExternalTodoList = {
        id: 'ext-list-1',
        source_id: 'source-1',
        name: 'Test List',
        items: [],
        created_at: '2024-01-01T00:00:00Z',
        updated_at: '2024-01-01T00:00:00Z',
      };

      mockQueue.add.mockRejectedValueOnce(new Error('Queue error'));

      await expect(
        service.enqueueCreateLocalList(externalList),
      ).rejects.toThrow('Queue error');
    });
  });

  describe('enqueueUpdateLocalList', () => {
    it('should enqueue UPDATE_LOCAL_LIST job with correct configuration', async () => {
      const externalList: ExternalTodoList = {
        id: 'ext-list-2',
        source_id: 'source-2',
        name: 'Updated List',
        items: [],
        created_at: '2024-01-01T00:00:00Z',
        updated_at: '2024-01-02T00:00:00Z',
      };

      await service.enqueueUpdateLocalList(externalList);

      expect(mockQueue.add).toHaveBeenCalledTimes(1);
      expect(mockQueue.add).toHaveBeenCalledWith(
        {
          type: 'UPDATE_LOCAL_LIST',
          externalData: externalList,
          externalId: 'ext-list-2',
          timestamp: expect.any(Date),
        },
        {
          jobId: 'UPDATE_LOCAL_LIST-ext-list-2',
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

  describe('enqueueDeleteLocalList', () => {
    it('should enqueue DELETE_LOCAL_LIST job with correct configuration', async () => {
      const externalList: ExternalTodoList = {
        id: 'ext-list-3',
        source_id: 'source-3',
        name: 'Deleted List',
        items: [],
        created_at: '2024-01-01T00:00:00Z',
        updated_at: '2024-01-03T00:00:00Z',
      };

      await service.enqueueDeleteLocalList(externalList);

      expect(mockQueue.add).toHaveBeenCalledTimes(1);
      expect(mockQueue.add).toHaveBeenCalledWith(
        {
          type: 'DELETE_LOCAL_LIST',
          externalData: externalList,
          externalId: 'ext-list-3',
          timestamp: expect.any(Date),
        },
        {
          jobId: 'DELETE_LOCAL_LIST-ext-list-3',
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

  describe('enqueueUpdateLocalItem', () => {
    it('should enqueue UPDATE_LOCAL_ITEM job with correct configuration', async () => {
      const externalItem: ExternalTodoItem = {
        id: 'ext-item-1',
        source_id: 'source-item-1',
        description: 'Test Item',
        completed: false,
        created_at: '2024-01-01T00:00:00Z',
        updated_at: '2024-01-01T00:00:00Z',
      };

      await service.enqueueUpdateLocalItem(externalItem);

      expect(mockQueue.add).toHaveBeenCalledTimes(1);
      expect(mockQueue.add).toHaveBeenCalledWith(
        {
          type: 'UPDATE_LOCAL_ITEM',
          externalData: externalItem,
          externalId: 'ext-item-1',
          timestamp: expect.any(Date),
        },
        {
          jobId: 'UPDATE_LOCAL_ITEM-ext-item-1',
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

  describe('enqueueDeleteLocalItem', () => {
    it('should enqueue DELETE_LOCAL_ITEM job with correct configuration', async () => {
      const externalItem: ExternalTodoItem = {
        id: 'ext-item-2',
        source_id: 'source-item-2',
        description: 'Deleted Item',
        completed: true,
        created_at: '2024-01-01T00:00:00Z',
        updated_at: '2024-01-02T00:00:00Z',
      };

      await service.enqueueDeleteLocalItem(externalItem);

      expect(mockQueue.add).toHaveBeenCalledTimes(1);
      expect(mockQueue.add).toHaveBeenCalledWith(
        {
          type: 'DELETE_LOCAL_ITEM',
          externalData: externalItem,
          externalId: 'ext-item-2',
          timestamp: expect.any(Date),
        },
        {
          jobId: 'DELETE_LOCAL_ITEM-ext-item-2',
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

  describe('job deduplication', () => {
    it('should use jobId for deduplication - same ID replaces existing job', async () => {
      const externalList: ExternalTodoList = {
        id: 'ext-list-1',
        source_id: 'source-1',
        name: 'Test List',
        items: [],
        created_at: '2024-01-01T00:00:00Z',
        updated_at: '2024-01-01T00:00:00Z',
      };

      // Enqueue same list twice
      await service.enqueueUpdateLocalList(externalList);
      await service.enqueueUpdateLocalList(externalList);

      expect(mockQueue.add).toHaveBeenCalledTimes(2);

      // Both calls should have the same jobId
      const firstCall = mockQueue.add.mock.calls[0];
      const secondCall = mockQueue.add.mock.calls[1];

      expect(firstCall[1].jobId).toBe('UPDATE_LOCAL_LIST-ext-list-1');
      expect(secondCall[1].jobId).toBe('UPDATE_LOCAL_LIST-ext-list-1');
    });
  });
});
