import { Injectable, Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bull';
import { Queue } from 'bull';
import { QUEUE_NAMES, OutboundJob } from '../interfaces/sync_job.interface';
import { TodoList } from '../../todo_list/entities/todo_list.entity';
import { TodoItem } from '../../todo_item/entities/todo_item.entity';

/**
 * Service responsible for enqueueing outbound synchronization jobs.
 * Centralizes the logic for adding jobs to the outbound queue with consistent configuration.
 */
@Injectable()
export class OutboundQueueService {
  private readonly logger = new Logger(OutboundQueueService.name);

  constructor(
    @InjectQueue(QUEUE_NAMES.OUTBOUND)
    private readonly outboundQueue: Queue<OutboundJob>,
  ) {}

  /**
   * Enqueues a TodoList creation to the outbound sync queue
   */
  async enqueueTodoListCreate(entity: TodoList): Promise<void> {
    await this.enqueueOutboundSync('PUSH_NEW_LIST', 'TodoList', entity);
  }

  /**
   * Enqueues a TodoList update to the outbound sync queue
   */
  async enqueueTodoListUpdate(entity: TodoList): Promise<void> {
    await this.enqueueOutboundSync('PUSH_UPDATE_LIST', 'TodoList', entity);
  }

  /**
   * Enqueues a TodoList deletion to the outbound sync queue
   */
  async enqueueTodoListDelete(entity: TodoList): Promise<void> {
    await this.enqueueOutboundSync('PUSH_DELETE_LIST', 'TodoList', entity);
  }

  /**
   * Enqueues a TodoItem creation to the outbound sync queue
   */
  async enqueueTodoItemCreate(entity: TodoItem): Promise<void> {
    await this.enqueueOutboundSync('PUSH_NEW_ITEM', 'TodoItem', entity);
  }

  /**
   * Enqueues a TodoItem update to the outbound sync queue
   */
  async enqueueTodoItemUpdate(entity: TodoItem): Promise<void> {
    await this.enqueueOutboundSync('PUSH_UPDATE_ITEM', 'TodoItem', entity);
  }

  /**
   * Enqueues a TodoItem deletion to the outbound sync queue
   */
  async enqueueTodoItemDelete(entity: TodoItem): Promise<void> {
    await this.enqueueOutboundSync('PUSH_DELETE_ITEM', 'TodoItem', entity);
  }

  /**
   * Internal helper to enqueue outbound sync jobs.
   * Only called from controller endpoints (user-initiated actions),
   * NOT called when InboundSyncProcessor syncs from external API.
   */
  private async enqueueOutboundSync(
    operation: OutboundJob['type'],
    entityType: 'TodoList' | 'TodoItem',
    entity: TodoList | TodoItem,
  ): Promise<void> {
    const jobId = `${operation}-${entityType}-${entity.id}`;

    try {
      await this.outboundQueue.add(
        {
          type: operation,
          entityType,
          localId: entity.id,
          localData: entity,
          timestamp: new Date(),
        },
        {
          jobId: jobId,
          removeOnComplete: true,
          removeOnFail: false,
          attempts: 5,
          backoff: {
            type: 'exponential',
            delay: 2000,
          },
        },
      );

      this.logger.log(
        `Successfully enqueued ${operation} for ${entityType} ID: ${entity.id}`,
      );
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      const errorStack = error instanceof Error ? error.stack : undefined;

      this.logger.error(
        `Failed to enqueue ${operation} for ${entityType} ID: ${entity.id} - ${errorMessage}`,
        errorStack,
      );

      // Re-throw so the controller can handle it appropriately
      throw error;
    }
  }
}
