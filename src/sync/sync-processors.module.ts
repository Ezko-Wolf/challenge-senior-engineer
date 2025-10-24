import { Module } from '@nestjs/common';
import { InboundProcessor } from './processors/inbound.processor';
import { OutboundProcessor } from './processors/outbound.processor';
import { SyncModule } from './sync.module';
import { TodoListsModule } from '../todo_lists/todo_lists.module';
import { TodoItemModule } from '../todo_item/todo_Item.module';
import { ExternalApiModule } from '../external-api/external-api.module';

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
 * - Imports SyncModule for sync services and queue registration
 * - Imports TodoListsModule, TodoItemModule, ExternalApiModule for processors' dependencies
 */
@Module({
  imports: [SyncModule, TodoListsModule, TodoItemModule, ExternalApiModule],
  providers: [InboundProcessor, OutboundProcessor],
})
export class SyncProcessorsModule {}
