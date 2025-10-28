import { Test, TestingModule } from '@nestjs/testing';
import { TodoListController } from '../controllers/todo_list.controller';
import { TodoListService } from '../services/todo_list.service';
import { INestApplication, NotFoundException } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { TodoList } from '../entities/todo_list.entity';
import { OutboundQueueService } from '../../synchronization/queue/outbound_queue.service';

describe('TodoListController', () => {
  let app: INestApplication;
  let todoListsController: TodoListController;
  let todoListRepositoryMock: {
    find: jest.Mock;
    findOne: jest.Mock;
    findOneBy: jest.Mock;
    save: jest.Mock;
    delete: jest.Mock;
    softRemove: jest.Mock;
    create: jest.Mock;
  };
  let outboundQueueServiceMock: {
    enqueueTodoListCreate: jest.Mock;
    enqueueTodoListUpdate: jest.Mock;
    enqueueTodoListDelete: jest.Mock;
  };

  beforeEach(async () => {
    todoListRepositoryMock = {
      find: jest.fn(),
      findOne: jest.fn(),
      findOneBy: jest.fn(),
      save: jest.fn(),
      delete: jest.fn(),
      softRemove: jest.fn(),
      create: jest.fn(),
    };

    outboundQueueServiceMock = {
      enqueueTodoListCreate: jest.fn().mockResolvedValue(undefined),
      enqueueTodoListUpdate: jest.fn().mockResolvedValue(undefined),
      enqueueTodoListDelete: jest.fn().mockResolvedValue(undefined),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [TodoListController],
      providers: [
        TodoListService,
        {
          provide: getRepositoryToken(TodoList),
          useValue: todoListRepositoryMock,
        },
        {
          provide: OutboundQueueService,
          useValue: outboundQueueServiceMock,
        },
      ],
    }).compile();

    app = module.createNestApplication();
    await app.init();

    todoListsController = module.get<TodoListController>(TodoListController);
  });

  afterAll(async () => {
    await app.close();
  });

  describe('index', () => {
    it('should return all todo lists', async () => {
      const mockDate = new Date('2025-01-01T00:00:00.000Z');
      const mockTodoLists = [
        {
          id: 1,
          name: 'Shopping List',
          created_at: mockDate,
          updated_at: mockDate,
          deleted_at: null,
          version: 1,
        },
        {
          id: 2,
          name: 'Work Tasks',
          created_at: mockDate,
          updated_at: mockDate,
          deleted_at: null,
          version: 1,
        },
      ];

      todoListRepositoryMock.find.mockResolvedValue(mockTodoLists);

      const result = await todoListsController.index();

      expect(result).toEqual(mockTodoLists);
    });
  });

  describe('show', () => {
    it('should return a single todo list by id', async () => {
      const mockDate = new Date('2025-01-01T00:00:00.000Z');
      const mockTodoList = {
        id: 1,
        name: 'Shopping List',
        created_at: mockDate,
        updated_at: mockDate,
        deleted_at: null,
      };
      todoListRepositoryMock.findOneBy.mockResolvedValue(mockTodoList);
      const result = await todoListsController.show({ todoListId: 1 });
      expect(result).toEqual(mockTodoList);
    });

    it('should return null when todo list not found', async () => {
      todoListRepositoryMock.findOneBy.mockResolvedValue(null);
      const result = await todoListsController.show({ todoListId: 999 });
      expect(result).toBeNull();
    });
  });

  describe('create', () => {
    it('should create a new todo list', async () => {
      const createDto = { name: 'New List' };
      const mockDate = new Date('2025-01-01T00:00:00.000Z');
      const mockCreatedTodoList = {
        id: 1,
        name: 'New List',
        created_at: mockDate,
        updated_at: mockDate,
        deleted_at: null,
      };

      todoListRepositoryMock.create.mockReturnValue(mockCreatedTodoList);
      todoListRepositoryMock.save.mockResolvedValue(mockCreatedTodoList);

      const result = await todoListsController.create(createDto);

      expect(result).toEqual(mockCreatedTodoList);
    });

    it('should propagate errors from service', async () => {
      const createDto = { name: 'New List' };
      todoListRepositoryMock.create.mockReturnValue({});
      todoListRepositoryMock.save.mockRejectedValue(
        new Error('Database error'),
      );

      await expect(todoListsController.create(createDto)).rejects.toThrow(
        'Database error',
      );
    });
  });

  describe('update', () => {
    it('should update an existing todo list', async () => {
      const updateDto = { name: 'Updated List' };
      const mockDate = new Date('2025-01-01T00:00:00.000Z');
      const existingTodoList = {
        id: 1,
        name: 'Old Name',
        created_at: mockDate,
        updated_at: mockDate,
        deleted_at: null,
      };
      const updatedTodoList = {
        id: 1,
        name: 'Updated List',
        created_at: mockDate,
        updated_at: new Date('2025-01-02T00:00:00.000Z'),
        deleted_at: null,
      };

      todoListRepositoryMock.findOneBy.mockResolvedValue(existingTodoList);
      todoListRepositoryMock.save.mockResolvedValue(updatedTodoList);

      const result = await todoListsController.update(
        { todoListId: '1' },
        updateDto,
      );

      expect(result).toEqual(updatedTodoList);
    });
  });

  describe('delete', () => {
    it('should soft delete a todo list', async () => {
      const todoListId = 1;
      const mockDate = new Date('2025-01-01T00:00:00.000Z');
      const mockTodoList = {
        id: todoListId,
        name: 'Shopping List',
        created_at: mockDate,
        updated_at: mockDate,
        deleted_at: null,
        version: 1,
        todoItems: [],
      };

      // Mock para delete() que usa findOne con relations
      todoListRepositoryMock.findOne.mockResolvedValue(mockTodoList);
      todoListRepositoryMock.softRemove.mockResolvedValue(mockTodoList);

      await todoListsController.delete({ todoListId });

      expect(todoListRepositoryMock.findOne).toHaveBeenCalledWith({
        where: { id: todoListId },
        relations: ['todoItems'],
      });
      expect(todoListRepositoryMock.softRemove).toHaveBeenCalledWith(
        mockTodoList,
      );
      expect(todoListRepositoryMock.softRemove).toHaveBeenCalledTimes(1);
    });

    it('should throw NotFoundException when todo list not found', async () => {
      const todoListId = 999;
      todoListRepositoryMock.findOne.mockResolvedValue(null);

      await expect(todoListsController.delete({ todoListId })).rejects.toThrow(
        NotFoundException,
      );
    });
  });
});
