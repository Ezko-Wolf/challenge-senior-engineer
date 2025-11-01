import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bull';
import { TypeOrmModule } from '@nestjs/typeorm';
import { QUEUE_NAMES } from './interfaces/sync_job.interface';
import { SyncMappingService } from './services/sync_mapping.service';
import { PullOrchestratorService } from './services/pull_orchestrator.service';
import { ConflictResolutionService } from './services/conflict_resolution.service';
import { ChecksumService } from './services/checksum.service';
import { OutboundQueueService } from './queue/outbound_queue.service';
import { InboundQueueService } from './queue/inbound_queue.service';
import { SyncMapping } from './entities/sync_mapping.entity';
import { ExternalApiModule } from '../external_api/external_api.module';

/**
 * Base Sync module for queue registration and sync services.
 *
 * Architecture:
 * - Registers Bull queues (inbound and outbound)
 * - Provides sync services for enqueuing jobs
 * - Does NOT include processors (use ProcessorsModule for workers)
 * - Does NOT import TodoListModule/TodoItemModule to avoid circular dependency
 *
 * Usage:
 * - Imported by TodoListModule and TodoItemModule (they need OutboundQueueService)
 * - Workers import this + ProcessorsModule
 */

const bullQueues = BullModule.registerQueue(
  {
    name: QUEUE_NAMES.INBOUND,
  },
  {
    name: QUEUE_NAMES.OUTBOUND,
  },
);
@Module({
  imports: [
    TypeOrmModule.forFeature([SyncMapping]),
    bullQueues,
    ExternalApiModule,
  ],
  providers: [
    SyncMappingService,
    PullOrchestratorService,
    ConflictResolutionService,
    ChecksumService,
    OutboundQueueService,
    InboundQueueService,
  ],
  exports: [
    bullQueues,
    SyncMappingService,
    PullOrchestratorService,
    ConflictResolutionService,
    ChecksumService,
    OutboundQueueService,
    InboundQueueService,
  ],
})
export class SynchronizationModule {}
