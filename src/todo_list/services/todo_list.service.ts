import { Injectable, NotFoundException } from '@nestjs/common';
import { CreateTodoListDto } from '../dtos/create_todo_list';
import { UpdateTodoListDto } from '../dtos/update_todo_list';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, EntityManager } from 'typeorm';
import { TodoList } from '../entities/todo_list.entity';

@Injectable()
export class TodoListService {
  constructor(
    @InjectRepository(TodoList)
    private readonly todoListRepository: Repository<TodoList>,
  ) {}

  async all(): Promise<TodoList[]> {
    return await this.todoListRepository.find();
  }

  async get(id: number): Promise<TodoList | null> {
    return await this.todoListRepository.findOneBy({ id });
  }

  async create(
    dto: CreateTodoListDto,
    manager?: EntityManager,
  ): Promise<TodoList> {
    const repo = manager
      ? manager.getRepository(TodoList)
      : this.todoListRepository;
    const todoList = repo.create({ name: dto.name });
    const saved = await repo.save(todoList);
    return saved;
  }

  async update(
    id: number,
    dto: UpdateTodoListDto,
    manager?: EntityManager,
  ): Promise<TodoList> {
    const repo = manager
      ? manager.getRepository(TodoList)
      : this.todoListRepository;
    await repo.update(id, dto);
    const updated = await repo.findOneBy({ id });
    if (!updated) {
      throw new NotFoundException(
        `TodoList with id ${id} not found after update`,
      );
    }
    return updated;
  }

  async delete(id: number, manager?: EntityManager): Promise<TodoList> {
    const repo = manager
      ? manager.getRepository(TodoList)
      : this.todoListRepository;
    const todoList = await repo.findOne({
      where: { id },
      relations: ['todoItems'],
    });

    if (!todoList) {
      throw new NotFoundException(`TodoList with id ${id} not found`);
    }

    await repo.softRemove(todoList);
    return todoList;
  }
}
