import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bull';
import { TypeOrmModule } from '@nestjs/typeorm';
import { QUEUE_NAMES } from './interfaces/job.interface';
import { InboundProcessor } from './processors/inbound.processor';
import { OutboundProcessor } from './processors/outbound.processor';
import { SyncRegisterService } from './sync_register.service';
import { SyncService } from './sync.service';
import { ConflictResolutionService } from './strategies/conflict-resolution.service';
import { ChecksumService } from './strategies/checksum.service';
import { SyncRegister } from './sync_register.entity';
import { TodoListsModule } from '../todo_lists/todo_lists.module';
import { TodoItemModule } from '../todo_item/todo_Item.module';
import { ExternalApiModule } from '../external-api/external-api.module';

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
    InboundProcessor,
    OutboundProcessor,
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
