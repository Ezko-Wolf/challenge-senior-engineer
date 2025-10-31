import { Injectable, Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bull';
import { Queue } from 'bull';
import { ExternalApiService } from '../../external_api/services/external_api.service';
import { SyncMappingService } from './sync_mapping.service';
import { ChecksumService } from './checksum.service';
import { QUEUE_NAMES, OutboundJob } from '../interfaces/sync_job.interface';
import { TodoList } from '../../todo_list/entities/todo_list.entity';
import { TodoItem } from '../../todo_item/entities/todo_item.entity';
import { ExternalTodoList } from '../../external_api/interfaces/external_todo_list.interface';

@Injectable()
export class PullOrchestratorService {
  private readonly logger = new Logger(PullOrchestratorService.name);

  constructor(
    private readonly externalApiService: ExternalApiService,
    private readonly syncMappingService: SyncMappingService,
    private readonly checksumService: ChecksumService,
    @InjectQueue(QUEUE_NAMES.INBOUND) private readonly inboundQueue: Queue,
    @InjectQueue(QUEUE_NAMES.OUTBOUND) private readonly outboundQueue: Queue,
  ) {}

  /**
   * Pull changes from external API and enqueue sync jobs.
   * Called by PullScheduler (in workers) or manually for testing.
   * Jobs are enqueued without named types, handled by @Process() decorator.
   */
  async pullFromExternal(): Promise<void> {
    this.logger.debug('Starting pull from external API');

    try {
      const externalLists = await this.externalApiService.getAllTodoLists();

      this.logger.log(
        `Fetched ${externalLists.length} lists from external API`,
      );

      for (const externalList of externalLists) {
        await this.processExternalList(externalList);
      }

      this.logger.log('Pull completed successfully');
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error';
      const errorStack = error instanceof Error ? error.stack : undefined;
      this.logger.error(`Pull failed: ${errorMessage}`, errorStack);
    }
  }

  /**
   * Process a single external list and decide if we need to create/update
   */
  private async processExternalList(
    externalList: ExternalTodoList,
  ): Promise<void> {
    // 1. Check if list exists locally
    const register = await this.syncMappingService.findByExternalId(
      externalList.id,
      'TodoList',
    );

    if (!register) {
      // List doesn't exist locally, enqueue CREATE job
      this.logger.debug(
        `New external list found: ${externalList.id}, enqueueing CREATE job`,
      );

      await this.inboundQueue.add({
        type: 'CREATE_LOCAL_LIST',
        externalData: externalList,
        externalId: externalList.id,
        timestamp: new Date(),
      });
      return;
    }

    // 2. List exists, check if it changed using checksum
    const currentChecksum = this.checksumService.calculateForList(externalList);

    if (currentChecksum !== register.checkSync) {
      // List changed, enqueue UPDATE job
      this.logger.debug(
        `External list ${externalList.id} changed (checksum mismatch), enqueueing UPDATE job`,
        {
          oldChecksum: register.checkSync,
          newChecksum: currentChecksum,
        },
      );

      await this.inboundQueue.add({
        type: 'UPDATE_LOCAL_LIST',
        externalData: externalList,
        externalId: externalList.id,
        timestamp: new Date(),
      });
    } else {
      this.logger.debug(
        `List ${externalList.id} unchanged (checksum match), skipping`,
      );
    }
  }

  /**
   * Enqueue a job to push local changes to external API
   */
  async pushToExternal(
    operation: OutboundJob['type'],
    entityType: 'TodoList' | 'TodoItem',
    entity: TodoList | TodoItem,
  ): Promise<void> {
    const jobId = `${operation}-${entityType}-${entity.id}`;

    this.logger.debug(
      `Enqueueing outbound job: ${operation} for ${entityType} ${entity.id}`,
    );

    await this.outboundQueue.add(
      {
        type: operation,
        entityType: entityType,
        localId: entity.id,
        localData: entity,
        timestamp: new Date(),
      },
      {
        jobId: jobId, // Deduplication: Bull will replace existing job with same ID
        removeOnComplete: true,
        removeOnFail: false,
        attempts: 5,
        backoff: {
          type: 'exponential',
          delay: 2000, // 2s, 4s, 8s, 16s, 32s
        },
      },
    );

    this.logger.log(`Enqueued outbound job: ${jobId}`);
  }
}
