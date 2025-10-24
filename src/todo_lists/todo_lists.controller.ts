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

@Controller('api/todolists')
export class TodoListsController {
  constructor(private todoListsService: TodoListsService) {}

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
    return await this.todoListsService.create(dto);
  }

  @Put('/:todoListId')
  async update(
    @Param() param: { todoListId: string },
    @Body() dto: UpdateTodoListDto,
  ): Promise<TodoList> {
    return await this.todoListsService.update(Number(param.todoListId), dto);
  }

  @Delete('/:todoListId')
  async delete(@Param() param: { todoListId: number }): Promise<void> {
    await this.todoListsService.delete(param.todoListId);
  }
}
