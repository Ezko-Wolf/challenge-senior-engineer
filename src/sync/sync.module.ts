import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bull';
import { TypeOrmModule } from '@nestjs/typeorm';
import { QUEUE_NAMES } from './interfaces/job.interface';
import { SyncRegisterService } from './sync_register.service';
import { SyncService } from './sync.service';
import { ConflictResolutionService } from './strategies/conflict-resolution.service';
import { ChecksumService } from './strategies/checksum.service';
import { SyncRegister } from './sync_register.entity';
import { TodoListsModule } from '../todo_lists/todo_lists.module';
import { TodoItemModule } from '../todo_item/todo_Item.module';
import { ExternalApiModule } from '../external-api/external-api.module';

/**
 * Base Sync module for queue registration and sync services.
 *
 * Architecture:
 * - Registers Bull queues (inbound and outbound)
 * - Provides sync services for enqueuing jobs
 * - Does NOT include processors (use SyncProcessorsModule for workers)
 *
 * Usage:
 * - Imported by both API and Workers
 * - API uses this to enqueue jobs
 * - Workers import SyncProcessorsModule separately to process jobs
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([SyncRegister]),
    BullModule.registerQueue(
      {
        name: QUEUE_NAMES.INBOUND,
      },
      {
        name: QUEUE_NAMES.OUTBOUND,
      },
    ),
    TodoListsModule,
    TodoItemModule,
    ExternalApiModule,
  ],
  providers: [
    // Note: Processors (InboundProcessor, OutboundProcessor) are NOT here
    // They are in SyncProcessorsModule which is imported only by Workers
    SyncRegisterService,
    SyncService,
    ConflictResolutionService,
    ChecksumService,
  ],
  exports: [
    BullModule,
    SyncRegisterService,
    SyncService,
    ConflictResolutionService,
    ChecksumService,
  ],
})
export class SyncModule {}
