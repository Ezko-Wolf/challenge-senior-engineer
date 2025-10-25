import { Test, TestingModule } from '@nestjs/testing';
import { HttpService } from '@nestjs/axios';
import { AxiosResponse, InternalAxiosRequestConfig } from 'axios';
import { ExternalApiService } from '../services/external_api.service';
import externalApiConfig from '../config/external_api.config';
import { of } from 'rxjs';

const TEST_BASE_URL =
  process.env.EXTERNAL_API_BASE_URL || 'http://localhost:4010/todolists';

// Helper function to create properly typed AxiosResponse mocks
function createAxiosResponse<T>(data: T): AxiosResponse<T> {
  return {
    data,
    status: 200,
    statusText: 'OK',
    headers: {},
    config: {
      headers: {},
    } as InternalAxiosRequestConfig,
  } as AxiosResponse<T>;
}

describe('ExternalApiService', () => {
  let service: ExternalApiService;
  let httpService: jest.Mocked<HttpService>;

  beforeEach(async () => {
    const mockHttpService = {
      get: jest.fn(),
      post: jest.fn(),
      patch: jest.fn(),
      delete: jest.fn(),
      axiosRef: {
        interceptors: {
          request: { use: jest.fn(), eject: jest.fn() },
          response: { use: jest.fn(), eject: jest.fn() },
        },
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ExternalApiService,
        {
          provide: HttpService,
          useValue: mockHttpService,
        },
        {
          provide: externalApiConfig.KEY,
          useValue: {
            baseUrl: TEST_BASE_URL,
            timeout: 10000,
            retryAttempts: 3,
            retryDelay: 1000,
          },
        },
      ],
    }).compile();

    service = module.get<ExternalApiService>(ExternalApiService);
    httpService = module.get(HttpService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('getAllTodoLists', () => {
    it('should fetch all todo lists', async () => {
      const mockData = [
        {
          id: '1',
          source_id: '101',
          name: 'Test List',
          created_at: '2025-01-01T00:00:00Z',
          updated_at: '2025-01-01T00:00:00Z',
          items: [],
        },
      ];

      const getSpy = jest
        .spyOn(httpService, 'get')
        .mockReturnValue(of(createAxiosResponse(mockData)));

      const result = await service.getAllTodoLists();

      expect(result).toEqual(mockData);
      expect(getSpy).toHaveBeenCalledWith(TEST_BASE_URL);
    });
  });

  describe('createTodoList', () => {
    it('should create a new todo list', async () => {
      const createDto = {
        source_id: '101',
        name: 'New List',
        items: [],
      };

      const mockResponse = {
        id: '1',
        ...createDto,
        created_at: '2025-01-01T00:00:00Z',
        updated_at: '2025-01-01T00:00:00Z',
      };

      const postSpy = jest
        .spyOn(httpService, 'post')
        .mockReturnValue(of(createAxiosResponse(mockResponse)));

      const result = await service.createTodoList(createDto);

      expect(result).toEqual(mockResponse);
      expect(postSpy).toHaveBeenCalledWith(TEST_BASE_URL, createDto);
    });
  });

  describe('updateTodoList', () => {
    it('should update a todo list', async () => {
      const updateDto = { name: 'Updated List' };
      const mockResponse = {
        id: '1',
        source_id: '101',
        name: 'Updated List',
        created_at: '2025-01-01T00:00:00Z',
        updated_at: '2025-01-01T00:00:00Z',
        items: [],
      };

      const patchSpy = jest
        .spyOn(httpService, 'patch')
        .mockReturnValue(of(createAxiosResponse(mockResponse)));

      const result = await service.updateTodoList('1', updateDto);

      expect(result).toEqual(mockResponse);
      expect(patchSpy).toHaveBeenCalledWith(`${TEST_BASE_URL}/1`, updateDto);
    });
  });

  describe('deleteTodoList', () => {
    it('should delete a todo list', async () => {
      const deleteSpy = jest
        .spyOn(httpService, 'delete')
        .mockReturnValue(of(createAxiosResponse(null)));

      await service.deleteTodoList('1');

      expect(deleteSpy).toHaveBeenCalledWith(`${TEST_BASE_URL}/1`);
    });
  });

  describe('getTodoList', () => {
    it('should fetch a single todo list by id', async () => {
      const mockList = {
        id: '1',
        source_id: '101',
        name: 'Test List',
        created_at: '2025-01-01T00:00:00Z',
        updated_at: '2025-01-01T00:00:00Z',
        items: [],
      };

      const getSpy = jest
        .spyOn(httpService, 'get')
        .mockReturnValue(of(createAxiosResponse(mockList)));

      const result = await service.getTodoList('1');

      expect(result).toEqual(mockList);
      expect(getSpy).toHaveBeenCalledWith(`${TEST_BASE_URL}/1`);
    });
  });

  describe('updateTodoItem', () => {
    it('should update a todo item', async () => {
      const updateDto = {
        description: 'Buy 2% milk',
        completed: true,
      };

      const mockResponse = {
        id: 'item-1',
        source_id: 'item-101',
        description: 'Buy 2% milk',
        completed: true,
        created_at: '2025-01-01T00:00:00Z',
        updated_at: '2025-01-01T00:00:00Z',
      };

      const patchSpy = jest
        .spyOn(httpService, 'patch')
        .mockReturnValue(of(createAxiosResponse(mockResponse)));

      const result = await service.updateTodoItem(
        'list-1',
        'item-1',
        updateDto,
      );

      expect(result).toEqual(mockResponse);
      expect(patchSpy).toHaveBeenCalledWith(
        `${TEST_BASE_URL}/list-1/todoitems/item-1`,
        updateDto,
      );
    });
  });

  describe('deleteTodoItem', () => {
    it('should delete a todo item', async () => {
      const deleteSpy = jest
        .spyOn(httpService, 'delete')
        .mockReturnValue(of(createAxiosResponse(null)));

      await service.deleteTodoItem('list-1', 'item-1');

      expect(deleteSpy).toHaveBeenCalledWith(
        `${TEST_BASE_URL}/list-1/todoitems/item-1`,
      );
    });
  });
});
