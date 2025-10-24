import { TodoList } from '../../todo_lists/todo_list.entity';
import { TodoItem } from '../../todo_item/todo_item.entity';
import { ExternalTodoList } from '../../external-api/interfaces/external-todo-list.interface';
import { ExternalTodoItem } from '../../external-api/interfaces/external-todo-item.interface';

// Inbound Queue Jobs (External → Local)
export type InboundJobType =
  | 'CREATE_LOCAL_LIST'
  | 'UPDATE_LOCAL_LIST'
  | 'DELETE_LOCAL_LIST'
  | 'CREATE_LOCAL_ITEM'
  | 'UPDATE_LOCAL_ITEM'
  | 'DELETE_LOCAL_ITEM';

export interface InboundJob {
  type: InboundJobType;
  externalData: ExternalTodoList | ExternalTodoItem;
  externalId: string;
  timestamp: Date;
}

// Outbound Queue Jobs (Local → External)
export type OutboundJobType =
  | 'PUSH_NEW_LIST'
  | 'PUSH_UPDATE_LIST'
  | 'PUSH_DELETE_LIST'
  | 'PUSH_NEW_ITEM'
  | 'PUSH_UPDATE_ITEM'
  | 'PUSH_DELETE_ITEM';

export interface OutboundJob {
  type: OutboundJobType;
  entityType: 'TodoList' | 'TodoItem';
  localId: number;
  localData: TodoList | TodoItem;
  timestamp: Date;
}

// Queue Names
// Buenas prácticas: Usar nombres descriptivos y consistentes sin sufijos redundantes
// Bull ya añade el prefijo 'bull:' automáticamente

export const QUEUE_NAMES = {
  INBOUND: 'sync-inbound',
  OUTBOUND: 'sync-outbound',
} as const;
