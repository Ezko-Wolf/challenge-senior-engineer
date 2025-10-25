import { Test, TestingModule } from '@nestjs/testing';
import { PullOrchestratorService } from '../services/pull_orchestrator.service';
import { ExternalApiService } from '../../external_api/services/external_api.service';
import { SyncMappingRepository } from '../services/sync_mapping.repository';
import { ChecksumService } from '../services/checksum.service';
import { SyncMapping } from '../entities/sync_mapping.entity';
import { getQueueToken } from '@nestjs/bull';
import { QUEUE_NAMES } from '../interfaces/sync_job.interface';
import { Queue } from 'bull';
import { TodoList } from '../../todo_list/entities/todo_list.entity';

describe('PullOrchestratorService', () => {
  let service: PullOrchestratorService;
  let externalApiService: jest.Mocked<ExternalApiService>;
  let syncMappingRepository: jest.Mocked<SyncMappingRepository>;
  let checksumService: jest.Mocked<ChecksumService>;
  let inboundQueue: jest.Mocked<Queue>;
  let outboundQueue: jest.Mocked<Queue>;

  beforeEach(async () => {
    const mockInboundQueue = {
      add: jest.fn(),
    };

    const mockOutboundQueue = {
      add: jest.fn(),
    };

    const mockExternalApiService = {
      getAllTodoLists: jest.fn(),
    };

    const mockSyncMappingRepository = {
      findByExternalId: jest.fn(),
    };

    const mockChecksumService = {
      calculateForList: jest.fn(),
      calculateForItem: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PullOrchestratorService,
        {
          provide: ExternalApiService,
          useValue: mockExternalApiService,
        },
        {
          provide: SyncMappingRepository,
          useValue: mockSyncMappingRepository,
        },
        {
          provide: ChecksumService,
          useValue: mockChecksumService,
        },
        {
          provide: getQueueToken(QUEUE_NAMES.INBOUND),
          useValue: mockInboundQueue,
        },
        {
          provide: getQueueToken(QUEUE_NAMES.OUTBOUND),
          useValue: mockOutboundQueue,
        },
      ],
    }).compile();

    service = module.get<PullOrchestratorService>(PullOrchestratorService);
    externalApiService = module.get(ExternalApiService);
    syncMappingRepository = module.get(SyncMappingRepository);
    checksumService = module.get(ChecksumService);
    inboundQueue = module.get(getQueueToken(QUEUE_NAMES.INBOUND));
    outboundQueue = module.get(getQueueToken(QUEUE_NAMES.OUTBOUND));

    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('pullFromExternal', () => {
    it('should fetch external lists and process them', async () => {
      const mockExternalLists = [
        {
          id: 'ext-1',
          source_id: 'source-1',
          name: 'Shopping',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          items: [],
        },
      ];

      externalApiService.getAllTodoLists.mockResolvedValue(mockExternalLists);
      syncMappingRepository.findByExternalId.mockResolvedValue(null);

      await service.pullFromExternal();

      // eslint-disable-next-line @typescript-eslint/unbound-method
      expect(externalApiService.getAllTodoLists).toHaveBeenCalled();
      // eslint-disable-next-line @typescript-eslint/unbound-method
      expect(inboundQueue.add).toHaveBeenCalledWith(
        'CREATE_LOCAL_LIST',
        expect.objectContaining({
          type: 'CREATE_LOCAL_LIST',
          externalData: mockExternalLists[0],
          externalId: 'ext-1',
        }),
      );
    });

    it('should enqueue UPDATE job if external list changed (checksum mismatch)', async () => {
      const pastDate = new Date('2023-01-01');
      const recentDate = new Date();

      const mockExternalLists = [
        {
          id: 'ext-1',
          source_id: 'source-1',
          name: 'Shopping',
          created_at: pastDate.toISOString(),
          updated_at: recentDate.toISOString(),
          items: [],
        },
      ];

      const mockRegister: Partial<SyncMapping> = {
        id: 1,
        todoListId: 1,
        todoItemId: null,
        externalId: 'ext-1',
        externalSystem: 'external-api',
        lastSyncedAt: pastDate,
        syncStatus: 'synced',
        checkSync: 'old-checksum-123',
        errorMessage: null,
        retryCount: 0,
      };

      externalApiService.getAllTodoLists.mockResolvedValue(mockExternalLists);

      syncMappingRepository.findByExternalId.mockResolvedValue(
        mockRegister as SyncMapping,
      );

      // Mock checksum service to return a different checksum (indicating change)
      checksumService.calculateForList.mockReturnValue('new-checksum-456');

      await service.pullFromExternal();

      // eslint-disable-next-line @typescript-eslint/unbound-method
      expect(inboundQueue.add).toHaveBeenCalledWith(
        'UPDATE_LOCAL_LIST',
        expect.objectContaining({
          type: 'UPDATE_LOCAL_LIST',
          externalId: 'ext-1',
        }),
      );
    });

    it('should skip unchanged lists (checksum match)', async () => {
      const pastDate = new Date('2023-01-01');
      const sameChecksum = 'checksum-123';

      const mockExternalLists = [
        {
          id: 'ext-1',
          source_id: 'source-1',
          name: 'Shopping',
          created_at: pastDate.toISOString(),
          updated_at: pastDate.toISOString(),
          items: [],
        },
      ];

      const mockRegister: Partial<SyncMapping> = {
        id: 1,
        todoListId: 1,
        todoItemId: null,
        externalId: 'ext-1',
        externalSystem: 'external-api',
        lastSyncedAt: new Date(),
        syncStatus: 'synced',
        checkSync: sameChecksum,
        errorMessage: null,
        retryCount: 0,
      };

      externalApiService.getAllTodoLists.mockResolvedValue(mockExternalLists);

      syncMappingRepository.findByExternalId.mockResolvedValue(
        mockRegister as SyncMapping,
      );

      // Mock checksum service to return the same checksum (indicating no change)
      checksumService.calculateForList.mockReturnValue(sameChecksum);

      await service.pullFromExternal();

      // eslint-disable-next-line @typescript-eslint/unbound-method
      expect(inboundQueue.add).not.toHaveBeenCalled();
    });

    it('should handle errors gracefully', async () => {
      externalApiService.getAllTodoLists.mockRejectedValue(
        new Error('Network error'),
      );

      // Should not throw
      await expect(service.pullFromExternal()).resolves.not.toThrow();
    });
  });

  describe('pushToExternal', () => {
    it('should enqueue outbound job with correct parameters', async () => {
      const mockTodoList: TodoList = {
        id: 1,
        name: 'Shopping',
        created_at: new Date(),
        updated_at: new Date(),
        deleted_at: null,
        version: 1,
        todoItems: [],
      };

      await service.pushToExternal('PUSH_NEW_LIST', 'TodoList', mockTodoList);

      // eslint-disable-next-line @typescript-eslint/unbound-method
      expect(outboundQueue.add).toHaveBeenCalledWith(
        'PUSH_NEW_LIST',
        {
          type: 'PUSH_NEW_LIST',
          entityType: 'TodoList',
          localId: 1,
          localData: mockTodoList,
          // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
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

    it('should use jobId for deduplication', async () => {
      const mockTodoList: TodoList = {
        id: 42,
        name: 'Shopping',
        created_at: new Date(),
        updated_at: new Date(),
        deleted_at: null,
        version: 1,
        todoItems: [],
      };

      await service.pushToExternal(
        'PUSH_UPDATE_LIST',
        'TodoList',
        mockTodoList,
      );

      // eslint-disable-next-line @typescript-eslint/unbound-method
      expect(outboundQueue.add).toHaveBeenCalledWith(
        'PUSH_UPDATE_LIST',
        expect.anything(),
        expect.objectContaining({
          jobId: 'PUSH_UPDATE_LIST-TodoList-42',
        }),
      );
    });
  });
});
