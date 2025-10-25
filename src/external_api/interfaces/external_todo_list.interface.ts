import { ExternalTodoItem } from './external_todo_item.interface';

export interface ExternalTodoList {
  id: string;
  source_id: string;
  name: string;
  created_at: string;
  updated_at: string;
  items: ExternalTodoItem[];
}

export interface CreateExternalListDto {
  source_id: string;
  name: string;
  items?: CreateExternalItemDto[];
}

export interface UpdateExternalListDto {
  name?: string;
}

export interface CreateExternalItemDto {
  source_id: string;
  description: string;
  completed?: boolean;
}
