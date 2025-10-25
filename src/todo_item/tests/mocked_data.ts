import { TodoList } from '../../todo_list/entities/todo_list.entity';
import { TodoItem } from '../entities/todo_item.entity';

const mockDate = new Date('2025-01-01T00:00:00.000Z');

export const item1_list1: TodoItem = {
  id: 1,
  title: 'Item 1',
  description: 'Description 1',
  done: false,
  todoListId: 1,
  created_at: mockDate,
  updated_at: mockDate,
  deleted_at: null,
  version: 1,
};

export const item2_list1: TodoItem = {
  id: 2,
  title: 'Item 2',
  description: 'item completed',
  done: true,
  todoListId: 1,
  created_at: mockDate,
  updated_at: mockDate,
  deleted_at: null,
  version: 1,
};

export const mockTodoLists: TodoList[] = [
  {
    id: 1,
    name: 'Shopping List',
    todoItems: [item1_list1, item2_list1],
    created_at: mockDate,
    updated_at: mockDate,
    deleted_at: null,
    version: 1,
  },
  {
    id: 2,
    name: 'Work Tasks',
    todoItems: [],
    created_at: mockDate,
    updated_at: mockDate,
    deleted_at: null,
    version: 1,
  },
];
