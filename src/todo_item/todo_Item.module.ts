import { Module } from '@nestjs/common';
import { TodoItemController } from './todo_item.controller';
import { TodoItemService } from './todo_item.service';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TodoItem } from './todo_item.entity';
import { TodoListsModule } from '../todo_lists/todo_lists.module';
import { BullModule } from '@nestjs/bull';
import { QUEUE_NAMES } from '../sync/interfaces/job.interface';

@Module({
  imports: [
    TypeOrmModule.forFeature([TodoItem]),
    TodoListsModule,
    BullModule.registerQueue({
      name: QUEUE_NAMES.OUTBOUND,
    }),
  ],
  controllers: [TodoItemController],
  providers: [TodoItemService],
  exports: [TodoItemService],
})
export class TodoItemModule {}
