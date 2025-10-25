import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bull';
import { TypeOrmModule } from '@nestjs/typeorm';
import { QUEUE_NAMES } from './interfaces/sync_job.interface';
import { SyncMappingRepository } from './services/sync_mapping.repository';
import { PullOrchestratorService } from './services/pull_orchestrator.service';
import { ConflictResolutionService } from './services/conflict_resolution.service';
import { ChecksumService } from './services/checksum.service';
import { OutboundQueueService } from './queue/outbound_queue.service';
import { SyncMapping } from './entities/sync_mapping.entity';
import { TodoListModule } from '../todo_list/todo_list.module';
import { TodoItemModule } from '../todo_item/todo_item.module';
import { ExternalApiModule } from '../external_api/external_api.module';

/**
 * Base Sync module for queue registration and sync services.
 *
 * Architecture:
 * - Registers Bull queues (inbound and outbound)
 * - Provides sync services for enqueuing jobs
 * - Does NOT include processors (use SynchronizationProcessorsModule for workers)
 *
 * Usage:
 * - Imported by both API and Workers
 * - API uses this to enqueue jobs
 * - Workers import SynchronizationProcessorsModule separately to process jobs
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([SyncMapping]),
    BullModule.registerQueue(
      {
        name: QUEUE_NAMES.INBOUND,
      },
      {
        name: QUEUE_NAMES.OUTBOUND,
      },
    ),
    TodoListModule,
    TodoItemModule,
    ExternalApiModule,
  ],
  providers: [
    // Note: Processors (InboundSyncProcessor, OutboundSyncProcessor) are NOT here
    // They are in SynchronizationProcessorsModule which is imported only by Workers
    SyncMappingRepository,
    PullOrchestratorService,
    ConflictResolutionService,
    ChecksumService,
    OutboundQueueService,
  ],
  exports: [
    BullModule,
    SyncMappingRepository,
    PullOrchestratorService,
    ConflictResolutionService,
    ChecksumService,
    OutboundQueueService,
  ],
})
export class SynchronizationModule {}
