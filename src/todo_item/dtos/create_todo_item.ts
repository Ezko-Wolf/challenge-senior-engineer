export class CreateTodoItemDto {
  title: string;
  description?: string;
  todoListId: number;
  done?: boolean;
}
