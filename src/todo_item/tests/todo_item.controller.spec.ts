import { Test, TestingModule } from '@nestjs/testing';
import { TodoItemController } from '../controllers/todo_item.controller';
import { TodoItemService } from '../services/todo_item.service';
import { INestApplication, NotFoundException } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { TodoItem } from '../entities/todo_item.entity';
import { mockTodoLists, item1_list1 } from './mocked_data';
import { TodoListService } from '../../todo_list/services/todo_list.service';
import { OutboundQueueService } from '../../synchronization/queue/outbound_queue.service';
import { Repository, UpdateResult } from 'typeorm';

describe('TodoItemController', () => {
  let app: INestApplication;
  let todoItemController: TodoItemController;
  let todoItemRepositoryMock: jest.Mocked<
    Pick<
      Repository<TodoItem>,
      'find' | 'findOneBy' | 'save' | 'update' | 'softDelete' | 'create'
    >
  >;
  let todoListsServiceMock: jest.Mocked<Pick<TodoListService, 'get'>>;
  let outboundQueueServiceMock: jest.Mocked<
    Pick<
      OutboundQueueService,
      | 'enqueueTodoItemCreate'
      | 'enqueueTodoItemUpdate'
      | 'enqueueTodoItemDelete'
    >
  >;

  beforeEach(async () => {
    todoItemRepositoryMock = {
      find: jest.fn(),
      findOneBy: jest.fn(),
      save: jest.fn(),
      update: jest.fn(),
      softDelete: jest.fn(),
      create: jest.fn(),
    };

    todoListsServiceMock = {
      get: jest.fn(),
    };

    outboundQueueServiceMock = {
      enqueueTodoItemCreate: jest.fn().mockResolvedValue(undefined),
      enqueueTodoItemUpdate: jest.fn().mockResolvedValue(undefined),
      enqueueTodoItemDelete: jest.fn().mockResolvedValue(undefined),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [TodoItemController],
      providers: [
        TodoItemService,
        {
          provide: getRepositoryToken(TodoItem),
          useValue: todoItemRepositoryMock,
        },
        {
          provide: TodoListService,
          useValue: todoListsServiceMock,
        },
        {
          provide: OutboundQueueService,
          useValue: outboundQueueServiceMock,
        },
      ],
    }).compile();

    app = module.createNestApplication();
    await app.init();

    todoItemController = module.get<TodoItemController>(TodoItemController);
  });

  afterAll(async () => {
    await app.close();
  });

  describe('index', () => {
    it('should return all item for a given list', async () => {
      const list = mockTodoLists[0];
      const items = mockTodoLists[0].todoItems ?? [];
      todoItemRepositoryMock.find.mockResolvedValue(items);

      const result = await todoItemController.index(list.id);

      expect(result).toEqual(items);
      expect(todoItemRepositoryMock.find).toHaveBeenCalledWith({
        where: { todoListId: list.id },
      });
    });
  });

  describe('show', () => {
    it('should return a single item by id', async () => {
      const list = mockTodoLists[0];
      const item: TodoItem = item1_list1;
      todoItemRepositoryMock.findOneBy.mockResolvedValue(item);
      const result = await todoItemController.show(list.id, item.id);
      expect(result).toEqual(item);
      expect(todoItemRepositoryMock.findOneBy).toHaveBeenCalledWith({
        id: item.id,
        todoListId: list.id,
      });
    });

    it('should return null when item not found', async () => {
      todoItemRepositoryMock.findOneBy.mockResolvedValue(null);
      const result = await todoItemController.show(1, 999);
      expect(result).toBeNull();
    });
  });

  describe('create', () => {
    it('should create a new todo item', async () => {
      const list = mockTodoLists[0];
      const createDto = {
        title: 'New Item',
        description: 'Test description',
        todoListId: list.id,
      };
      const mockDate = new Date('2025-01-01T00:00:00.000Z');
      const mockCreatedItem = {
        id: 10,
        ...createDto,
        done: false,
        created_at: mockDate,
        updated_at: mockDate,
        deleted_at: null,
        version: 1,
      };

      todoListsServiceMock.get.mockResolvedValue(list);
      todoItemRepositoryMock.create.mockReturnValue(mockCreatedItem);
      todoItemRepositoryMock.save.mockResolvedValue(mockCreatedItem);

      const result = await todoItemController.create(list.id, createDto);

      expect(result).toEqual(mockCreatedItem);
      expect(todoListsServiceMock.get).toHaveBeenCalledWith(list.id);
      expect(todoItemRepositoryMock.create).toHaveBeenCalledWith(createDto);
      expect(todoItemRepositoryMock.save).toHaveBeenCalledWith(mockCreatedItem);
      expect(
        outboundQueueServiceMock.enqueueTodoItemCreate,
      ).toHaveBeenCalledWith(mockCreatedItem);
    });

    it('should throw NotFoundException when todo list not found', async () => {
      const createDto = {
        title: 'New Item',
        description: 'Test description',
        todoListId: 999,
      };

      todoListsServiceMock.get.mockResolvedValue(null);

      await expect(
        todoItemController.create(createDto.todoListId, createDto),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('update', () => {
    it('should update an existing todo item', async () => {
      const list = mockTodoLists[0];
      const existingItem: TodoItem = item1_list1;
      const updateDto = { description: 'Updated description' };
      const updatedItem: TodoItem = { ...existingItem, ...updateDto };

      todoItemRepositoryMock.findOneBy
        .mockResolvedValueOnce(existingItem)
        .mockResolvedValueOnce(updatedItem);
      todoItemRepositoryMock.update.mockResolvedValue({
        affected: 1,
        raw: {},
        generatedMaps: [],
      });

      const result = await todoItemController.update(
        list.id,
        existingItem.id,
        updateDto,
      );

      expect(result).toEqual(updatedItem);
      expect(todoItemRepositoryMock.findOneBy).toHaveBeenCalledWith({
        id: existingItem.id,
        todoListId: list.id,
      });
      expect(todoItemRepositoryMock.update).toHaveBeenCalledWith(
        existingItem.id,
        updateDto,
      );
      expect(
        outboundQueueServiceMock.enqueueTodoItemUpdate,
      ).toHaveBeenCalledWith(updatedItem);
    });

    it('should throw NotFoundException when item not found', async () => {
      const updateDto = { description: 'Updated description' };
      todoItemRepositoryMock.findOneBy.mockResolvedValue(null);

      await expect(
        todoItemController.update(1, 999, updateDto),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('delete', () => {
    it('should delete a todo item', async () => {
      const list = mockTodoLists[0];
      const item: TodoItem = item1_list1;

      todoItemRepositoryMock.findOneBy.mockResolvedValue(item);
      const deleteResult: UpdateResult = {
        affected: 1,
        raw: {},
        generatedMaps: [],
      };
      todoItemRepositoryMock.softDelete.mockResolvedValue(deleteResult);

      await todoItemController.delete(list.id, item.id);

      expect(todoItemRepositoryMock.findOneBy).toHaveBeenCalledWith({
        id: item.id,
        todoListId: list.id,
      });
      expect(todoItemRepositoryMock.softDelete).toHaveBeenCalledWith(item.id);
      expect(
        outboundQueueServiceMock.enqueueTodoItemDelete,
      ).toHaveBeenCalledWith(item);
    });

    it('should throw NotFoundException when item not found', async () => {
      todoItemRepositoryMock.findOneBy.mockResolvedValue(null);

      await expect(todoItemController.delete(1, 999)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('completeTask', () => {
    it('should mark a todo item as complete', async () => {
      const list = mockTodoLists[0];
      const item: TodoItem = item1_list1;
      const completedItem: TodoItem = { ...item, done: true };

      todoItemRepositoryMock.findOneBy
        .mockResolvedValueOnce(item)
        .mockResolvedValueOnce(completedItem);
      todoItemRepositoryMock.update.mockResolvedValue({
        affected: 1,
        raw: {},
        generatedMaps: [],
      });

      const result = await todoItemController.completeTask(list.id, item.id);

      expect(result).toEqual(completedItem);
      expect(todoItemRepositoryMock.findOneBy).toHaveBeenCalledWith({
        id: item.id,
        todoListId: list.id,
      });
      expect(todoItemRepositoryMock.update).toHaveBeenCalledWith(item.id, {
        done: true,
      });
      expect(
        outboundQueueServiceMock.enqueueTodoItemUpdate,
      ).toHaveBeenCalledWith(completedItem);
    });

    it('should throw NotFoundException when item not found', async () => {
      todoItemRepositoryMock.findOneBy.mockResolvedValue(null);

      await expect(todoItemController.completeTask(1, 999)).rejects.toThrow(
        NotFoundException,
      );
    });
  });
});
