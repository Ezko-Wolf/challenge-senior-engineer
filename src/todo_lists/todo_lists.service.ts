import { Injectable, Logger } from '@nestjs/common';
import { CreateTodoListDto } from './dtos/create-todo_list';
import { UpdateTodoListDto } from './dtos/update-todo_list';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TodoList } from './todo_list.entity';
import { InjectQueue } from '@nestjs/bull';
import { Queue } from 'bull';

@Injectable()
export class TodoListsService {
  private readonly logger = new Logger(TodoListsService.name);

  constructor(
    @InjectRepository(TodoList)
    private readonly todoListRepository: Repository<TodoList>,
    @InjectQueue('outbound') private readonly outboundQueue: Queue,
  ) {}

  async all(): Promise<TodoList[]> {
    return await this.todoListRepository.find();
  }

  async get(id: number): Promise<TodoList | null> {
    return await this.todoListRepository.findOneBy({ id });
  }

  async create(dto: CreateTodoListDto): Promise<TodoList> {
    const todoList = this.todoListRepository.create({ name: dto.name });
    const saved = await this.todoListRepository.save(todoList);

    // Enqueue for synchronization with external API
    await this.enqueueSyncJob('PUSH_NEW_LIST', saved);

    return saved;
  }

  async update(id: number, dto: UpdateTodoListDto): Promise<TodoList> {
    const updated = await this.todoListRepository.save({ id, ...dto } as TodoList);

    // Enqueue for synchronization with external API
    await this.enqueueSyncJob('PUSH_UPDATE_LIST', updated);

    return updated;
  }

  async delete(id: number): Promise<void> {
    const todoList = await this.todoListRepository.findOne({
      where: { id },
      relations: ['todoItems'],
    });

    if (!todoList) {
      throw new Error('TodoList not found');
    }

    await this.todoListRepository.softRemove(todoList);

    // Enqueue for synchronization with external API
    await this.enqueueSyncJob('PUSH_DELETE_LIST', todoList);
  }

  /**
   * Private helper to enqueue outbound sync jobs
   */
  private async enqueueSyncJob(
    operation: 'PUSH_NEW_LIST' | 'PUSH_UPDATE_LIST' | 'PUSH_DELETE_LIST',
    entity: TodoList,
  ): Promise<void> {
    const jobId = `${operation}-TodoList-${entity.id}`;

    this.logger.debug(
      `Enqueueing outbound job: ${operation} for TodoList ${entity.id}`,
    );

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
