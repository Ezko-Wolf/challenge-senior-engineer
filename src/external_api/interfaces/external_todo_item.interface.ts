export interface ExternalTodoItem {
  id: string;
  source_id: string;
  description: string;
  completed: boolean;
  created_at: string;
  updated_at: string;
}

export interface CreateExternalItemDto {
  source_id: string;
  description: string;
  completed?: boolean;
}

export interface UpdateExternalItemDto {
  description?: string;
  completed?: boolean;
}
