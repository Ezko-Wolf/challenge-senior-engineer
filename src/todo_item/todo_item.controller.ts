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
import { InjectQueue } from '@nestjs/bull';
import { Queue } from 'bull';
import { QUEUE_NAMES } from '../sync/interfaces/job.interface';

@Controller('api/todolists/:todoListId/items')
export class TodoItemController {
  constructor(
    private todoItemService: TodoItemService,
    @InjectQueue(QUEUE_NAMES.OUTBOUND) private readonly outboundQueue: Queue,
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
    await this.enqueueOutboundSync('PUSH_NEW_ITEM', created);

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
    await this.enqueueOutboundSync('PUSH_UPDATE_ITEM', updated);

    return updated;
  }

  @Delete('/:itemId')
  async delete(
    @Param('todoListId') todoListId: number,
    @Param('itemId') itemId: number,
  ): Promise<void> {
    const deleted = await this.todoItemService.delete(itemId, todoListId);

    // Enqueue for synchronization with external API
    await this.enqueueOutboundSync('PUSH_DELETE_ITEM', deleted);
  }

  @Patch('/:itemId/complete')
  async completeTask(
    @Param('todoListId') todoListId: number,
    @Param('itemId') itemId: number,
  ): Promise<TodoItem> {
    const updated = await this.todoItemService.completeTask(itemId, todoListId);

    // Enqueue for synchronization with external API (complete is an update)
    await this.enqueueOutboundSync('PUSH_UPDATE_ITEM', updated);

    return updated;
  }

  /**
   * Helper to enqueue outbound sync jobs.
   * Only called from controller endpoints (user-initiated actions),
   * NOT called when InboundProcessor syncs from external API.
   */
  private async enqueueOutboundSync(
    operation: 'PUSH_NEW_ITEM' | 'PUSH_UPDATE_ITEM' | 'PUSH_DELETE_ITEM',
    entity: TodoItem,
  ): Promise<void> {
    const jobId = `${operation}-TodoItem-${entity.id}`;

    await this.outboundQueue.add(
      operation,
      {
        type: operation,
        entityType: 'TodoItem',
        localId: entity.id,
        localData: entity,
        timestamp: new Date(),
      },
      {
        jobId: jobId,
        removeOnComplete: true,
        removeOnFail: false,
        attempts: 5,
        backoff: {
          type: 'exponential',
          delay: 2000,
        },
      },
    );
  }
}
