import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TodoItem } from './todo_item.entity';
import { CreateTodoItemDto } from './dtos/create_todo_item';
import { UpdateTodoItemDto } from './dtos/update_todo_item';
import { TodoListsService } from '../todo_lists/todo_lists.service';
import { InjectQueue } from '@nestjs/bull';
import { Queue } from 'bull';

@Injectable()
export class TodoItemService {
  private readonly logger = new Logger(TodoItemService.name);

  constructor(
    @InjectRepository(TodoItem)
    private readonly todoItemRepository: Repository<TodoItem>,
    private readonly todoListsService: TodoListsService,
    @InjectQueue('outbound') private readonly outboundQueue: Queue,
  ) {}

  async all(listId: number): Promise<TodoItem[]> {
    return await this.todoItemRepository.find({
      where: { todoListId: listId },
    });
  }

  async get(id: number, todoListId?: number): Promise<TodoItem | null> {
    return await this.todoItemRepository.findOneBy({ id, todoListId });
  }

  async create(dto: CreateTodoItemDto): Promise<TodoItem> {
    const list = await this.todoListsService.get(dto.todoListId);
    if (!list) {
      throw new Error('TodoList not found');
    }

    const todoItem = this.todoItemRepository.create(dto);
    const saved = await this.todoItemRepository.save(todoItem);

    // Enqueue for synchronization with external API
    await this.enqueueSyncJob('PUSH_NEW_ITEM', saved);

    return saved;
  }

  async update(
    id: number,
    dto: UpdateTodoItemDto,
    todoListId?: number,
  ): Promise<TodoItem> {
    const item = await this.get(id, todoListId);
    if (!item) {
      throw new Error('Item not found');
    }
    const updated = await this.todoItemRepository.save({ ...item, ...dto });

    // Enqueue for synchronization with external API
    await this.enqueueSyncJob('PUSH_UPDATE_ITEM', updated);

    return updated;
  }

  async delete(id: number, todoListId?: number): Promise<void> {
    const item = await this.get(id, todoListId);
    if (!item) {
      throw new Error('Item not found');
    }
    await this.todoItemRepository.softDelete(id);

    // Enqueue for synchronization with external API
    await this.enqueueSyncJob('PUSH_DELETE_ITEM', item);
  }

  async completeTask(id: number, todoListId?: number): Promise<TodoItem> {
    const item = await this.get(id, todoListId);
    if (!item) {
      /* Hay que agregar un manejo de errores!
       ** Agregar algo generico como un middleware o
       ** el metodo que nest disponga para esto
       ** y definir las clases necesarias
       */
      throw new Error('Item not found');
    }
    item.done = true;
    const updated = await this.todoItemRepository.save(item);

    // Enqueue for synchronization with external API (complete is an update)
    await this.enqueueSyncJob('PUSH_UPDATE_ITEM', updated);

    return updated;
  }

  /**
   * Private helper to enqueue outbound sync jobs
   */
  private async enqueueSyncJob(
    operation: 'PUSH_NEW_ITEM' | 'PUSH_UPDATE_ITEM' | 'PUSH_DELETE_ITEM',
    entity: TodoItem,
  ): Promise<void> {
    const jobId = `${operation}-TodoItem-${entity.id}`;

    this.logger.debug(
      `Enqueueing outbound job: ${operation} for TodoItem ${entity.id}`,
    );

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
        jobId: jobId, // Deduplication: Bull will replace existing job with same ID
        removeOnComplete: true,
        removeOnFail: false,
        attempts: 5,
        backoff: {
          type: 'exponential',
          delay: 2000,
        },
      },
    );

    this.logger.log(`Enqueued outbound job: ${jobId}`);
  }
}
