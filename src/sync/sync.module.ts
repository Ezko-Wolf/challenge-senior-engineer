import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bull';
import { QUEUE_NAMES } from './interfaces/job.interface';

@Module({
  imports: [
    BullModule.registerQueue(
      {
        name: QUEUE_NAMES.INBOUND,
      },
      {
        name: QUEUE_NAMES.OUTBOUND,
      },
    ),
  ],
  providers: [],
  exports: [],
})
export class SyncModule {}
