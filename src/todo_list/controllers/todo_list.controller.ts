import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
} from '@nestjs/common';
import { CreateTodoListDto } from '../dtos/create_todo_list';
import { UpdateTodoListDto } from '../dtos/update_todo_list';
import { TodoList } from '../../common/interfaces/todo_list.interface';
import { TodoListService } from '../services/todo_list.service';
import { OutboundQueueService } from '../../synchronization/queue/outbound_queue.service';

@Controller('api/todolists')
export class TodoListController {
  constructor(
    private todoListsService: TodoListService,
    private outboundQueueService: OutboundQueueService,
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
    await this.outboundQueueService.enqueueTodoListCreate(created);

    return created;
  }

  @Put('/:todoListId')
  async update(
    @Param() param: { todoListId: string },
    @Body() dto: UpdateTodoListDto,
  ): Promise<TodoList> {
    const updated = await this.todoListsService.update(
      Number(param.todoListId),
      dto,
    );

    // Enqueue for synchronization with external API
    await this.outboundQueueService.enqueueTodoListUpdate(updated);

    return updated;
  }

  @Delete('/:todoListId')
  async delete(@Param() param: { todoListId: number }): Promise<void> {
    const deleted = await this.todoListsService.delete(param.todoListId);

    // Enqueue for synchronization with external API
    await this.outboundQueueService.enqueueTodoListDelete(deleted);
  }
}
