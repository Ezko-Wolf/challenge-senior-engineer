import { Module } from '@nestjs/common';
import { TodoItemController } from './controllers/todo_item.controller';
import { TodoItemService } from './services/todo_item.service';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TodoItem } from './entities/todo_item.entity';
import { TodoListModule } from '../todo_list/todo_list.module';
import { SynchronizationModule } from '../synchronization/synchronization.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([TodoItem]),
    TodoListModule,
    SynchronizationModule,
  ],
  controllers: [TodoItemController],
  providers: [TodoItemService],
  exports: [TodoItemService],
})
export class TodoItemModule {}
