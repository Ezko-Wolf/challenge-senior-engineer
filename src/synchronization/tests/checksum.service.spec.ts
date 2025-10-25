import { Test, TestingModule } from '@nestjs/testing';
import { ChecksumService } from '../services/checksum.service';
import { TodoList } from '../../todo_list/entities/todo_list.entity';
import { TodoItem } from '../../todo_item/entities/todo_item.entity';
import { ExternalTodoList } from '../../external_api/interfaces/external_todo_list.interface';
import { ExternalTodoItem } from '../../external_api/interfaces/external_todo_item.interface';

describe('ChecksumService', () => {
  let service: ChecksumService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [ChecksumService],
    }).compile();

    service = module.get<ChecksumService>(ChecksumService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('calculateForList', () => {
    it('should generate consistent checksum for same TodoList', () => {
      const list1: TodoList = {
        id: 1,
        name: 'Shopping',
        created_at: new Date(),
        updated_at: new Date(),
        deleted_at: null,
        version: 1,
        todoItems: [],
      };

      const list2: TodoList = {
        id: 999, // Different ID
        name: 'Shopping', // Same name
        created_at: new Date('2020-01-01'), // Different timestamp
        updated_at: new Date('2021-01-01'), // Different timestamp
        deleted_at: null,
        version: 5, // Different version
        todoItems: [],
      };

      const checksum1 = service.calculateForList(list1);
      const checksum2 = service.calculateForList(list2);

      expect(checksum1).toBe(checksum2);
      expect(checksum1).toMatch(/^[a-f0-9]{32}$/); // MD5 format
    });

    it('should generate different checksums for different names', () => {
      const list1: TodoList = {
        id: 1,
        name: 'Shopping',
        created_at: new Date(),
        updated_at: new Date(),
        deleted_at: null,
        version: 1,
        todoItems: [],
      };

      const list2: TodoList = {
        id: 1,
        name: 'Work', // Different name
        created_at: new Date(),
        updated_at: new Date(),
        deleted_at: null,
        version: 1,
        todoItems: [],
      };

      const checksum1 = service.calculateForList(list1);
      const checksum2 = service.calculateForList(list2);

      expect(checksum1).not.toBe(checksum2);
    });

    it('should include items in checksum calculation', () => {
      const item: TodoItem = {
        id: 1,
        title: 'Buy milk',
        description: 'Get 2% milk',
        done: false,
        created_at: new Date(),
        updated_at: new Date(),
        deleted_at: null,
        version: 1,
        todoListId: 1,
      };

      const list1: TodoList = {
        id: 1,
        name: 'Shopping',
        created_at: new Date(),
        updated_at: new Date(),
        deleted_at: null,
        version: 1,
        todoItems: [],
      };

      const list2: TodoList = {
        id: 1,
        name: 'Shopping',
        created_at: new Date(),
        updated_at: new Date(),
        deleted_at: null,
        version: 1,
        todoItems: [item],
      };

      const checksum1 = service.calculateForList(list1);
      const checksum2 = service.calculateForList(list2);

      expect(checksum1).not.toBe(checksum2);
    });

    it('should work with ExternalTodoList', () => {
      const externalList: ExternalTodoList = {
        id: 'ext-1',
        source_id: 'source-1',
        name: 'Shopping',
        created_at: '2024-01-01T10:00:00Z',
        updated_at: '2024-01-01T11:00:00Z',
        items: [],
      };

      const checksum = service.calculateForList(externalList);

      expect(checksum).toMatch(/^[a-f0-9]{32}$/);
    });

    it('should generate same checksum for equivalent local and external lists', () => {
      const localList: TodoList = {
        id: 1,
        name: 'Shopping',
        created_at: new Date(),
        updated_at: new Date(),
        deleted_at: null,
        version: 1,
        todoItems: [],
      };

      const externalList: ExternalTodoList = {
        id: 'ext-1',
        source_id: 'source-1',
        name: 'Shopping',
        created_at: '2024-01-01T10:00:00Z',
        updated_at: '2024-01-01T11:00:00Z',
        items: [],
      };

      const localChecksum = service.calculateForList(localList);
      const externalChecksum = service.calculateForList(externalList);

      expect(localChecksum).toBe(externalChecksum);
    });

    it('should sort items for consistent checksums', () => {
      const item1: TodoItem = {
        id: 1,
        title: 'Buy milk',
        description: 'milk',
        done: false,
        created_at: new Date(),
        updated_at: new Date(),
        deleted_at: null,
        version: 1,
        todoListId: 1,
      };

      const item2: TodoItem = {
        id: 2,
        title: 'Buy bread',
        description: 'bread',
        done: false,
        created_at: new Date(),
        updated_at: new Date(),
        deleted_at: null,
        version: 1,
        todoListId: 1,
      };

      const list1: TodoList = {
        id: 1,
        name: 'Shopping',
        created_at: new Date(),
        updated_at: new Date(),
        deleted_at: null,
        version: 1,
        todoItems: [item1, item2],
      };

      const list2: TodoList = {
        id: 1,
        name: 'Shopping',
        created_at: new Date(),
        updated_at: new Date(),
        deleted_at: null,
        version: 1,
        todoItems: [item2, item1], // Different order
      };

      const checksum1 = service.calculateForList(list1);
      const checksum2 = service.calculateForList(list2);

      expect(checksum1).toBe(checksum2);
    });
  });

  describe('calculateForItem', () => {
    it('should generate consistent checksum for same TodoItem', () => {
      const item1: TodoItem = {
        id: 1,
        title: 'Buy milk',
        description: 'Get 2% milk',
        done: false,
        created_at: new Date(),
        updated_at: new Date(),
        deleted_at: null,
        version: 1,
        todoListId: 1,
      };

      const item2: TodoItem = {
        id: 999, // Different ID
        title: 'Buy milk',
        description: 'Get 2% milk',
        done: false,
        created_at: new Date('2020-01-01'), // Different timestamp
        updated_at: new Date('2021-01-01'), // Different timestamp
        deleted_at: null,
        version: 5, // Different version
        todoListId: 2, // Different parent
      };

      const checksum1 = service.calculateForItem(item1);
      const checksum2 = service.calculateForItem(item2);

      expect(checksum1).toBe(checksum2);
      expect(checksum1).toMatch(/^[a-f0-9]{32}$/);
    });

    it('should generate different checksums when done status changes', () => {
      const item1: TodoItem = {
        id: 1,
        title: 'Buy milk',
        description: 'milk',
        done: false,
        created_at: new Date(),
        updated_at: new Date(),
        deleted_at: null,
        version: 1,
        todoListId: 1,
      };

      const item2: TodoItem = {
        id: 1,
        title: 'Buy milk',
        description: 'milk',
        done: true, // Changed
        created_at: new Date(),
        updated_at: new Date(),
        deleted_at: null,
        version: 1,
        todoListId: 1,
      };

      const checksum1 = service.calculateForItem(item1);
      const checksum2 = service.calculateForItem(item2);

      expect(checksum1).not.toBe(checksum2);
    });

    it('should work with ExternalTodoItem', () => {
      const externalItem: ExternalTodoItem = {
        id: 'ext-item-1',
        source_id: 'source-item-1',
        description: 'Buy milk',
        completed: false,
        created_at: '2024-01-01T10:00:00Z',
        updated_at: '2024-01-01T11:00:00Z',
      };

      const checksum = service.calculateForItem(externalItem);

      expect(checksum).toMatch(/^[a-f0-9]{32}$/);
    });

    it('should handle undefined description', () => {
      const item: Partial<TodoItem> = {
        id: 1,
        title: 'Buy milk',
        description: undefined,
        done: false,
        created_at: new Date(),
        updated_at: new Date(),
        deleted_at: null,
        todoListId: 1,
      };

      const checksum = service.calculateForItem(item as TodoItem);

      expect(checksum).toMatch(/^[a-f0-9]{32}$/);
    });
  });
});
