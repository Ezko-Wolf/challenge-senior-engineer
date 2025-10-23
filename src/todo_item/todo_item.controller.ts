import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
} from '@nestjs/common';
import { CreateTodoItemDto } from './dtos/create_todo_item';
import { TodoItemService } from './todo_item.service';
import { TodoItem } from '../interfaces/todo_item.interface';
import { UpdateTodoItemDto } from './dtos/update_todo_item';
import { SyncService } from '../sync/sync.service';

@Controller('api/todolists/:todoListId/items')
export class TodoItemController {
  constructor(
    private todoItemService: TodoItemService,
    private syncService: SyncService,
  ) {}

  @Get()
  index(@Param('todoListId') todoListId: number): Promise<TodoItem[]> {
    return this.todoItemService.all(todoListId);
  }

  @Get('/:itemId')
  show(
    @Param('todoListId') todoListId: number,
    @Param('itemId') itemId: number,
  ): Promise<TodoItem | null> {
    return this.todoItemService.get(itemId, todoListId);
  }

  @Post()
  async create(
    @Param('todoListId') todoListId: number,
    @Body() dto: CreateTodoItemDto,
  ): Promise<TodoItem> {
    const todoItem = await this.todoItemService.create({
      ...dto,
      todoListId,
    });

    // Hook: Enqueue for synchronization with external API
    await this.syncService.pushToExternal(
      'PUSH_NEW_ITEM',
      'TodoItem',
      todoItem,
    );

    return todoItem;
  }

  @Put('/:itemId')
  async update(
    @Param('todoListId') todoListId: number,
    @Param('itemId') itemId: number,
    @Body() dto: UpdateTodoItemDto,
  ): Promise<TodoItem> {
    const todoItem = await this.todoItemService.update(itemId, dto, todoListId);

    // Hook: Enqueue for synchronization with external API
    await this.syncService.pushToExternal(
      'PUSH_UPDATE_ITEM',
      'TodoItem',
      todoItem,
    );

    return todoItem;
  }

  @Delete('/:itemId')
  async delete(
    @Param('todoListId') todoListId: number,
    @Param('itemId') itemId: number,
  ): Promise<void> {
    // Get the entity before deleting (needed for sync)
    const todoItem = await this.todoItemService.get(itemId, todoListId);

    if (!todoItem) {
      throw new Error('TodoItem not found');
    }

    await this.todoItemService.delete(itemId, todoListId);

    // Hook: Enqueue for synchronization with external API
    await this.syncService.pushToExternal(
      'PUSH_DELETE_ITEM',
      'TodoItem',
      todoItem,
    );
  }

  @Patch('/:itemId/complete')
  async completeTask(
    @Param('todoListId') todoListId: number,
    @Param('itemId') itemId: number,
  ): Promise<TodoItem> {
    const todoItem = await this.todoItemService.completeTask(
      itemId,
      todoListId,
    );

    // Hook: Enqueue for synchronization with external API (complete is an update)
    await this.syncService.pushToExternal(
      'PUSH_UPDATE_ITEM',
      'TodoItem',
      todoItem,
    );

    return todoItem;
  }
}
