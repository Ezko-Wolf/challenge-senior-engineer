import { Test, TestingModule } from '@nestjs/testing';
import { PullOrchestratorService } from '../services/pull_orchestrator.service';
import { ExternalApiService } from '../../external_api/services/external_api.service';
import { SyncMappingService } from '../services/sync_mapping.service';
import { ChecksumService } from '../services/checksum.service';
import { InboundQueueService } from '../queue/inbound_queue.service';
import { SyncMapping } from '../entities/sync_mapping.entity';

describe('PullOrchestratorService', () => {
  let service: PullOrchestratorService;
  let externalApiService: jest.Mocked<ExternalApiService>;
  let syncMappingService: jest.Mocked<SyncMappingService>;
  let checksumService: jest.Mocked<ChecksumService>;
  let inboundQueueService: jest.Mocked<InboundQueueService>;

  beforeEach(async () => {
    const mockExternalApiService = {
      getAllTodoLists: jest.fn(),
    };

    const mocksyncMappingService = {
      findByExternalId: jest.fn(),
    };

    const mockChecksumService = {
      calculateForList: jest.fn(),
      calculateForItem: jest.fn(),
    };

    const mockInboundQueueService = {
      enqueueCreateLocalList: jest.fn(),
      enqueueUpdateLocalList: jest.fn(),
      enqueueDeleteLocalList: jest.fn(),
      enqueueUpdateLocalItem: jest.fn(),
      enqueueDeleteLocalItem: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PullOrchestratorService,
        {
          provide: ExternalApiService,
          useValue: mockExternalApiService,
        },
        {
          provide: SyncMappingService,
          useValue: mocksyncMappingService,
        },
        {
          provide: ChecksumService,
          useValue: mockChecksumService,
        },
        {
          provide: InboundQueueService,
          useValue: mockInboundQueueService,
        },
      ],
    }).compile();

    service = module.get<PullOrchestratorService>(PullOrchestratorService);
    externalApiService = module.get(ExternalApiService);
    syncMappingService = module.get(SyncMappingService);
    checksumService = module.get(ChecksumService);
    inboundQueueService = module.get(InboundQueueService);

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
      syncMappingService.findByExternalId.mockResolvedValue(null);

      const getAllTodoListsSpy = jest.spyOn(
        externalApiService,
        'getAllTodoLists',
      );
      const enqueueSpy = jest.spyOn(
        inboundQueueService,
        'enqueueCreateLocalList',
      );

      await service.pullFromExternal();

      expect(getAllTodoListsSpy).toHaveBeenCalled();
      expect(enqueueSpy).toHaveBeenCalledWith(mockExternalLists[0]);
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

      syncMappingService.findByExternalId.mockResolvedValue(
        mockRegister as SyncMapping,
      );

      checksumService.calculateForList.mockReturnValue('new-checksum-456');

      const enqueueSpy = jest.spyOn(
        inboundQueueService,
        'enqueueUpdateLocalList',
      );

      await service.pullFromExternal();

      expect(enqueueSpy).toHaveBeenCalledWith(mockExternalLists[0]);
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

      syncMappingService.findByExternalId.mockResolvedValue(
        mockRegister as SyncMapping,
      );

      checksumService.calculateForList.mockReturnValue(sameChecksum);

      const enqueueSpy = jest.spyOn(
        inboundQueueService,
        'enqueueUpdateLocalList',
      );

      await service.pullFromExternal();

      expect(enqueueSpy).not.toHaveBeenCalled();
    });

    it('should handle errors gracefully', async () => {
      externalApiService.getAllTodoLists.mockRejectedValue(
        new Error('Network error'),
      );

      // Should not throw
      await expect(service.pullFromExternal()).resolves.not.toThrow();
    });
  });
});
