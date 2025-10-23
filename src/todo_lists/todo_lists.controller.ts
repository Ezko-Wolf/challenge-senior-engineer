import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
} from '@nestjs/common';
import { CreateTodoListDto } from './dtos/create-todo_list';
import { UpdateTodoListDto } from './dtos/update-todo_list';
import { TodoList } from '../interfaces/todo_list.interface';
import { TodoListsService } from './todo_lists.service';
import { SyncService } from '../sync/sync.service';

@Controller('api/todolists')
export class TodoListsController {
  constructor(
    private todoListsService: TodoListsService,
    private syncService: SyncService,
  ) {}

  @Get()
  index(): Promise<TodoList[]> {
    return this.todoListsService.all();
  }

  @Get('/:todoListId')
  show(@Param() param: { todoListId: number }): Promise<TodoList | null> {
    return this.todoListsService.get(param.todoListId);
  }

  @Post()
  async create(@Body() dto: CreateTodoListDto): Promise<TodoList> {
    const todoList = await this.todoListsService.create(dto);

    // Hook: Enqueue for synchronization with external API
    await this.syncService.pushToExternal(
      'PUSH_NEW_LIST',
      'TodoList',
      todoList,
    );

    return todoList;
  }

  @Put('/:todoListId')
  async update(
    @Param() param: { todoListId: string },
    @Body() dto: UpdateTodoListDto,
  ): Promise<TodoList> {
    const todoList = await this.todoListsService.update(
      Number(param.todoListId),
      dto,
    );

    // Hook: Enqueue for synchronization with external API
    await this.syncService.pushToExternal(
      'PUSH_UPDATE_LIST',
      'TodoList',
      todoList,
    );

    return todoList;
  }

  @Delete('/:todoListId')
  async delete(@Param() param: { todoListId: number }): Promise<void> {
    // Get the entity before deleting (needed for sync)
    const todoList = await this.todoListsService.get(param.todoListId);

    if (!todoList) {
      throw new Error('TodoList not found');
    }

    await this.todoListsService.delete(param.todoListId);

    // Hook: Enqueue for synchronization with external API
    await this.syncService.pushToExternal(
      'PUSH_DELETE_LIST',
      'TodoList',
      todoList,
    );
  }
}
