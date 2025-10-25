import { Module } from '@nestjs/common';
import { InboundSyncProcessor } from './processors/inbound_sync.processor';
import { OutboundSyncProcessor } from './processors/outbound_sync.processor';
import { SynchronizationModule } from './synchronization.module';
import { TodoListModule } from '../todo_list/todo_list.module';
import { TodoItemModule } from '../todo_item/todo_item.module';
import { ExternalApiModule } from '../external_api/external_api.module';

/**
 * Module containing ONLY the Bull processors for queue processing.
 *
 * Architecture:
 * - This module should be imported ONLY by Workers (worker-app.module.ts)
 * - API (app.module.ts) should NOT import this module
 *
 * Purpose:
 * - Ensures only workers process jobs from queues
 * - API enqueues jobs but doesn't process them
 * - Prevents duplicate job processing
 *
 * Dependencies:
 * - Imports SynchronizationModule for sync services and queue registration
 * - Imports TodoListModule, TodoItemModule, ExternalApiModule for processors' dependencies
 */
@Module({
  imports: [
    SynchronizationModule,
    TodoListModule,
    TodoItemModule,
    ExternalApiModule,
  ],
  providers: [InboundSyncProcessor, OutboundSyncProcessor],
})
export class SynchronizationProcessorsModule {}
