import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, EntityManager, FindOptionsWhere } from 'typeorm';
import { TodoItem } from '../entities/todo_item.entity';
import { CreateTodoItemDto } from '../dtos/create_todo_item';
import { UpdateTodoItemDto } from '../dtos/update_todo_item';
import { TodoListService } from '../../todo_list/services/todo_list.service';

@Injectable()
export class TodoItemService {
  constructor(
    @InjectRepository(TodoItem)
    private readonly todoItemRepository: Repository<TodoItem>,
    private readonly todoListsService: TodoListService,
  ) {}

  async all(listId: number): Promise<TodoItem[]> {
    return await this.todoItemRepository.find({
      where: { todoListId: listId },
    });
  }

  async get(id: number, todoListId?: number): Promise<TodoItem | null> {
    const where: FindOptionsWhere<TodoItem> = { id };
    if (todoListId !== undefined) {
      where.todoListId = todoListId;
    }
    return await this.todoItemRepository.findOneBy(where);
  }

  async create(
    dto: CreateTodoItemDto,
    manager?: EntityManager,
  ): Promise<TodoItem> {
    const repo = manager
      ? manager.getRepository(TodoItem)
      : this.todoItemRepository;

    // Skip validation if within a transaction (assumes list exists)
    if (!manager) {
      const list = await this.todoListsService.get(dto.todoListId);
      if (!list) {
        throw new NotFoundException(
          `TodoList with id ${dto.todoListId} not found`,
        );
      }
    }

    const todoItem = repo.create(dto);
    const saved = await repo.save(todoItem);
    return saved;
  }

  async update(
    id: number,
    dto: UpdateTodoItemDto,
    todoListId?: number,
    manager?: EntityManager,
  ): Promise<TodoItem> {
    const repo = manager
      ? manager.getRepository(TodoItem)
      : this.todoItemRepository;
    const item = await this.get(id, todoListId);
    if (!item) {
      throw new NotFoundException(`TodoItem with id ${id} not found`);
    }
    await repo.update(id, dto);
    const updated = await repo.findOneBy({ id });
    if (!updated) {
      throw new NotFoundException(
        `TodoItem with id ${id} not found after update`,
      );
    }
    return updated;
  }

  async delete(
    id: number,
    todoListId?: number,
    manager?: EntityManager,
  ): Promise<TodoItem> {
    const repo = manager
      ? manager.getRepository(TodoItem)
      : this.todoItemRepository;
    const item = await this.get(id, todoListId);
    if (!item) {
      throw new NotFoundException(`TodoItem with id ${id} not found`);
    }
    await repo.softDelete(id);
    return item;
  }

  async completeTask(id: number, todoListId?: number): Promise<TodoItem> {
    const item = await this.get(id, todoListId);
    if (!item) {
      throw new NotFoundException(`TodoItem with id ${id} not found`);
    }
    await this.todoItemRepository.update(id, { done: true });
    const updated = await this.todoItemRepository.findOneBy({ id });
    if (!updated) {
      throw new NotFoundException(
        `TodoItem with id ${id} not found after update`,
      );
    }
    return updated;
  }
}
