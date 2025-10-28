import { Injectable, NotFoundException } from '@nestjs/common';
import { CreateTodoListDto } from '../dtos/create_todo_list';
import { UpdateTodoListDto } from '../dtos/update_todo_list';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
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

  async create(dto: CreateTodoListDto): Promise<TodoList> {
    const todoList = this.todoListRepository.create({ name: dto.name });
    const saved = await this.todoListRepository.save(todoList);
    return saved;
  }

  async update(id: number, dto: UpdateTodoListDto): Promise<TodoList> {
    const updated = await this.todoListRepository.save({
      id,
      ...dto,
    } as TodoList);
    return updated;
  }

  async delete(id: number): Promise<TodoList> {
    const todoList = await this.todoListRepository.findOne({
      where: { id },
      relations: ['todoItems'],
    });

    if (!todoList) {
      throw new NotFoundException(`TodoList with id ${id} not found`);
    }

    await this.todoListRepository.softRemove(todoList);
    return todoList;
  }
}
