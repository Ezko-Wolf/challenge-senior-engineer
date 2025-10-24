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
import { InjectQueue } from '@nestjs/bull';
import { Queue } from 'bull';
import { QUEUE_NAMES } from '../sync/interfaces/job.interface';

@Controller('api/todolists')
export class TodoListsController {
  constructor(
    private todoListsService: TodoListsService,
    @InjectQueue(QUEUE_NAMES.OUTBOUND) private readonly outboundQueue: Queue,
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
    const created = await this.todoListsService.create(dto);

    // Enqueue for synchronization with external API
    await this.enqueueOutboundSync('PUSH_NEW_LIST', created);

    return created;
  }

  @Put('/:todoListId')
  async update(
    @Param() param: { todoListId: string },
    @Body() dto: UpdateTodoListDto,
  ): Promise<TodoList> {
    const updated = await this.todoListsService.update(Number(param.todoListId), dto);

    // Enqueue for synchronization with external API
    await this.enqueueOutboundSync('PUSH_UPDATE_LIST', updated);

    return updated;
  }

  @Delete('/:todoListId')
  async delete(@Param() param: { todoListId: number }): Promise<void> {
    const deleted = await this.todoListsService.delete(param.todoListId);

    // Enqueue for synchronization with external API
    await this.enqueueOutboundSync('PUSH_DELETE_LIST', deleted);
  }

  /**
   * Helper to enqueue outbound sync jobs.
   * Only called from controller endpoints (user-initiated actions),
   * NOT called when InboundProcessor syncs from external API.
   */
  private async enqueueOutboundSync(
    operation: 'PUSH_NEW_LIST' | 'PUSH_UPDATE_LIST' | 'PUSH_DELETE_LIST',
    entity: TodoList,
  ): Promise<void> {
    const jobId = `${operation}-TodoList-${entity.id}`;

    await this.outboundQueue.add(
      operation,
      {
        type: operation,
        entityType: 'TodoList',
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
