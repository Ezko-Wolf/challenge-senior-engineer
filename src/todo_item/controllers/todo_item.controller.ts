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
import { CreateTodoItemDto } from '../dtos/create_todo_item';
import { TodoItemService } from '../services/todo_item.service';
import { TodoItem } from '../../common/interfaces/todo_item.interface';
import { UpdateTodoItemDto } from '../dtos/update_todo_item';
import { OutboundQueueService } from '../../synchronization/queue/outbound_queue.service';

@Controller('api/todolists/:todoListId/items')
export class TodoItemController {
  constructor(
    private todoItemService: TodoItemService,
    private outboundQueueService: OutboundQueueService,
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
    const created = await this.todoItemService.create({
      ...dto,
      todoListId,
    });

    // Enqueue for synchronization with external API
    await this.outboundQueueService.enqueueTodoItemCreate(created);

    return created;
  }

  @Put('/:itemId')
  async update(
    @Param('todoListId') todoListId: number,
    @Param('itemId') itemId: number,
    @Body() dto: UpdateTodoItemDto,
  ): Promise<TodoItem> {
    const updated = await this.todoItemService.update(itemId, dto, todoListId);

    // Enqueue for synchronization with external API
    await this.outboundQueueService.enqueueTodoItemUpdate(updated);

    return updated;
  }

  @Delete('/:itemId')
  async delete(
    @Param('todoListId') todoListId: number,
    @Param('itemId') itemId: number,
  ): Promise<void> {
    const deleted = await this.todoItemService.delete(itemId, todoListId);

    // Enqueue for synchronization with external API
    await this.outboundQueueService.enqueueTodoItemDelete(deleted);
  }

  @Patch('/:itemId/complete')
  async completeTask(
    @Param('todoListId') todoListId: number,
    @Param('itemId') itemId: number,
  ): Promise<TodoItem> {
    const updated = await this.todoItemService.completeTask(itemId, todoListId);

    // Enqueue for synchronization with external API (complete is an update)
    await this.outboundQueueService.enqueueTodoItemUpdate(updated);

    return updated;
  }
}
