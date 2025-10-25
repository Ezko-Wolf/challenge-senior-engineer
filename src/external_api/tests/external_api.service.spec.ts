/* eslint-disable @typescript-eslint/unbound-method */
/* eslint-disable @typescript-eslint/no-unsafe-argument */
import { Test, TestingModule } from '@nestjs/testing';
import { HttpService } from '@nestjs/axios';
import { ExternalApiService } from '../services/external_api.service';
import externalApiConfig from '../config/external_api.config';
import { of } from 'rxjs';

const TEST_BASE_URL = 'http://localhost:4010/todolists';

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

      httpService.get.mockReturnValue(of({ data: mockData } as any));

      const result = await service.getAllTodoLists();

      expect(result).toEqual(mockData);
      expect(httpService.get).toHaveBeenCalledWith(TEST_BASE_URL);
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

      httpService.post.mockReturnValue(of({ data: mockResponse } as any));

      const result = await service.createTodoList(createDto);

      expect(result).toEqual(mockResponse);
      expect(httpService.post).toHaveBeenCalledWith(TEST_BASE_URL, createDto);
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

      httpService.patch.mockReturnValue(of({ data: mockResponse } as any));

      const result = await service.updateTodoList('1', updateDto);

      expect(result).toEqual(mockResponse);
      expect(httpService.patch).toHaveBeenCalledWith(
        `${TEST_BASE_URL}/1`,
        updateDto,
      );
    });
  });

  describe('deleteTodoList', () => {
    it('should delete a todo list', async () => {
      httpService.delete.mockReturnValue(of({ data: null } as any));

      await service.deleteTodoList('1');

      expect(httpService.delete).toHaveBeenCalledWith(`${TEST_BASE_URL}/1`);
    });
  });
});
