import { Module } from '@nestjs/common';
import { TodoListController } from './controllers/todo_list.controller';
import { TodoListService } from './services/todo_list.service';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TodoList } from './entities/todo_list.entity';
import { SynchronizationModule } from '../synchronization/synchronization.module';

@Module({
  imports: [TypeOrmModule.forFeature([TodoList]), SynchronizationModule],
  controllers: [TodoListController],
  providers: [TodoListService],
  exports: [TodoListService],
})
export class TodoListModule {}
