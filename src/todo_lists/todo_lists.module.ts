import { Module } from '@nestjs/common';
import { TodoListsController } from './todo_lists.controller';
import { TodoListsService } from './todo_lists.service';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TodoList } from './todo_list.entity';
import { BullModule } from '@nestjs/bull';
import { QUEUE_NAMES } from '../sync/interfaces/job.interface';

@Module({
  imports: [
    TypeOrmModule.forFeature([TodoList]),
    BullModule.registerQueue({
      name: QUEUE_NAMES.OUTBOUND,
    }),
  ],
  controllers: [TodoListsController],
  providers: [TodoListsService],
  exports: [TodoListsService],
})
export class TodoListsModule {}
