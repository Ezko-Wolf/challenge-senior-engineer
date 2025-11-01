import { Injectable, Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bull';
import { Queue } from 'bull';
import { QUEUE_NAMES, InboundJob } from '../interfaces/sync_job.interface';
import { ExternalTodoList } from '../../external_api/interfaces/external_todo_list.interface';
import { ExternalTodoItem } from '../../external_api/interfaces/external_todo_item.interface';

/**
 * Service responsible for enqueueing inbound synchronization jobs.
 * Centralizes the logic for adding jobs to the inbound queue with consistent configuration.
 */
@Injectable()
export class InboundQueueService {
  private readonly logger = new Logger(InboundQueueService.name);

  constructor(
    @InjectQueue(QUEUE_NAMES.INBOUND)
    private readonly inboundQueue: Queue<InboundJob>,
  ) {}

  /**
   * Enqueues a job to create a local TodoList from an external list
   */
  async enqueueCreateLocalList(externalList: ExternalTodoList): Promise<void> {
    await this.enqueueInboundSync('CREATE_LOCAL_LIST', externalList);
  }

  /**
   * Enqueues a job to update a local TodoList from an external list
   */
  async enqueueUpdateLocalList(externalList: ExternalTodoList): Promise<void> {
    await this.enqueueInboundSync('UPDATE_LOCAL_LIST', externalList);
  }

  /**
   * Enqueues a job to delete a local TodoList from an external list
   */
  async enqueueDeleteLocalList(externalList: ExternalTodoList): Promise<void> {
    await this.enqueueInboundSync('DELETE_LOCAL_LIST', externalList);
  }

  /**
   * Enqueues a job to update a local TodoItem from an external item
   */
  async enqueueUpdateLocalItem(externalItem: ExternalTodoItem): Promise<void> {
    await this.enqueueInboundSync('UPDATE_LOCAL_ITEM', externalItem);
  }

  /**
   * Enqueues a job to delete a local TodoItem from an external item
   */
  async enqueueDeleteLocalItem(externalItem: ExternalTodoItem): Promise<void> {
    await this.enqueueInboundSync('DELETE_LOCAL_ITEM', externalItem);
  }

  /**
   * Private method to enqueue inbound sync jobs with consistent configuration
   */
  private async enqueueInboundSync(
    operation: InboundJob['type'],
    externalData: ExternalTodoList | ExternalTodoItem,
  ): Promise<void> {
    const jobId = `${operation}-${externalData.id}`;

    try {
      await this.inboundQueue.add(
        {
          type: operation,
          externalData: externalData,
          externalId: externalData.id,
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

      this.logger.log(
        `Successfully enqueued ${operation} for external ID: ${externalData.id}`,
      );
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      const errorStack = error instanceof Error ? error.stack : undefined;

      this.logger.error(
        `Failed to enqueue ${operation} for external ID: ${externalData.id} - ${errorMessage}`,
        errorStack,
      );

      // Re-throw so the caller can handle it appropriately
      throw error;
    }
  }
}
