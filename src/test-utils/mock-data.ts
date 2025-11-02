import { TodoList } from '../todo_list/entities/todo_list.entity';
import { TodoItem } from '../todo_item/entities/todo_item.entity';
import { ExternalTodoList } from '../external_api/interfaces/external_todo_list.interface';
import { ExternalTodoItem } from '../external_api/interfaces/external_todo_item.interface';
import { SyncMapping } from '../synchronization/entities/sync_mapping.entity';

export const mockDate = new Date('2025-01-01T00:00:00.000Z');

// ========================================
// TodoItem Mocks
// ========================================

export const mockTodoItem1: TodoItem = {
  id: 1,
  title: 'Item 1',
  description: 'Description 1',
  done: false,
  todoListId: 1,
  created_at: mockDate,
  updated_at: mockDate,
  deleted_at: null,
};

export const mockTodoItem2: TodoItem = {
  id: 2,
  title: 'Item 2',
  description: 'item completed',
  done: true,
  todoListId: 1,
  created_at: mockDate,
  updated_at: mockDate,
  deleted_at: null,
};

export const mockTodoItem3: TodoItem = {
  id: 3,
  title: 'Buy milk',
  description: 'Get 2% milk',
  done: false,
  todoListId: 2,
  created_at: mockDate,
  updated_at: mockDate,
  deleted_at: null,
};

// ========================================
// TodoList Mocks
// ========================================

export const mockTodoList1: TodoList = {
  id: 1,
  name: 'Shopping List',
  todoItems: [mockTodoItem1, mockTodoItem2],
  created_at: mockDate,
  updated_at: mockDate,
  deleted_at: null,
};

export const mockTodoList2: TodoList = {
  id: 2,
  name: 'Work Tasks',
  todoItems: [],
  created_at: mockDate,
  updated_at: mockDate,
  deleted_at: null,
};

export const mockTodoLists: TodoList[] = [mockTodoList1, mockTodoList2];

// ========================================
// External API Mocks
// ========================================

export const mockExternalItem1: ExternalTodoItem = {
  id: 'ext-item-1',
  source_id: 'source-item-1',
  description: 'Buy milk',
  completed: false,
  created_at: '2025-01-01T00:00:00Z',
  updated_at: '2025-01-01T00:00:00Z',
};

export const mockExternalList1: ExternalTodoList = {
  id: 'ext-list-1',
  source_id: 'source-1',
  name: 'Shopping List',
  items: [mockExternalItem1],
  created_at: '2025-01-01T00:00:00Z',
  updated_at: '2025-01-01T00:00:00Z',
};

export const mockExternalList2: ExternalTodoList = {
  id: 'ext-list-2',
  source_id: 'source-2',
  name: 'Work Tasks',
  items: [],
  created_at: '2025-01-01T00:00:00Z',
  updated_at: '2025-01-01T00:00:00Z',
};

export const mockExternalLists: ExternalTodoList[] = [
  mockExternalList1,
  mockExternalList2,
];

// ========================================
// SyncMapping Mocks
// ========================================

export const mockSyncMapping1: SyncMapping = {
  id: 1,
  todoListId: 1,
  todoItemId: null,
  externalId: 'ext-list-1',
  externalSystem: 'external-api',
  lastSyncedAt: mockDate,
  syncStatus: 'synced',
  checkSync: 'checksum-123',
  errorMessage: null,
  retryCount: 0,
  created_at: mockDate,
  updated_at: mockDate,
  deleted_at: null,
};

export const mockSyncMapping2: SyncMapping = {
  id: 2,
  todoListId: null,
  todoItemId: 1,
  externalId: 'ext-item-1',
  externalSystem: 'external-api',
  lastSyncedAt: mockDate,
  syncStatus: 'synced',
  checkSync: 'checksum-456',
  errorMessage: null,
  retryCount: 0,
  created_at: mockDate,
  updated_at: mockDate,
  deleted_at: null,
};
