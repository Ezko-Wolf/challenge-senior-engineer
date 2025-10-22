/* eslint-disable @typescript-eslint/no-unsafe-member-access */
import { HttpService } from '@nestjs/axios';
import { Injectable, Logger, Inject } from '@nestjs/common';
import { ConfigType } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';
import { AxiosError } from 'axios';
import axiosRetry from 'axios-retry';
import externalApiConfig from './external-api.config';
import {
  ExternalTodoList,
  CreateExternalListDto,
  UpdateExternalListDto,
} from './interfaces/external-todo-list.interface';
import {
  ExternalTodoItem,
  UpdateExternalItemDto,
} from './interfaces/external-todo-item.interface';

@Injectable()
export class ExternalApiService {
  private readonly logger = new Logger(ExternalApiService.name);
  private readonly baseUrl: string;

  constructor(
    @Inject(externalApiConfig.KEY)
    private config: ConfigType<typeof externalApiConfig>,
    private httpService: HttpService,
  ) {
    this.baseUrl = this.config.baseUrl;
    this.setupRetryLogic();
  }

  private setupRetryLogic() {
    axiosRetry(this.httpService.axiosRef, {
      retries: this.config.retryAttempts,
      retryDelay: (retryCount) => axiosRetry.exponentialDelay(retryCount),
      retryCondition: (error: AxiosError) => {
        // Retry en errores de red o 408, 429, 500-504
        return (
          axiosRetry.isNetworkOrIdempotentRequestError(error) ||
          [408, 429, 500, 502, 503, 504].includes(error.response?.status || 0)
        );
      },
      onRetry: (retryCount, error) => {
        this.logger.warn(
          `Retry attempt ${retryCount} for ${error.config?.url}`,
        );
      },
    });
  }

  // TodoList endpoints
  async getAllTodoLists(): Promise<ExternalTodoList[]> {
    try {
      this.logger.debug('Fetching all todo lists from external API');
      const { data } = await firstValueFrom(
        this.httpService.get<ExternalTodoList[]>(`${this.baseUrl}`),
      );
      this.logger.log(`Fetched ${data.length} lists from external API`);
      return data;
    } catch (error) {
      this.logger.error(`Failed to fetch todo lists: ${error.message}`);
      throw error;
    }
  }

  async getTodoList(id: string): Promise<ExternalTodoList> {
    try {
      const { data } = await firstValueFrom(
        this.httpService.get<ExternalTodoList>(`${this.baseUrl}/${id}`),
      );
      return data;
    } catch (error) {
      this.logger.error(`Failed to fetch list ${id}: ${error.message}`);
      throw error;
    }
  }

  async createTodoList(dto: CreateExternalListDto): Promise<ExternalTodoList> {
    try {
      this.logger.debug(`Creating list: ${dto.name}`);
      const { data } = await firstValueFrom(
        this.httpService.post<ExternalTodoList>(`${this.baseUrl}`, dto),
      );
      this.logger.log(`Created list ${data.id} in external API`);
      return data;
    } catch (error) {
      this.logger.error(`Failed to create list: ${error.message}`);
      throw error;
    }
  }

  async updateTodoList(
    id: string,
    dto: UpdateExternalListDto,
  ): Promise<ExternalTodoList> {
    try {
      const { data } = await firstValueFrom(
        this.httpService.patch<ExternalTodoList>(`${this.baseUrl}/${id}`, dto),
      );
      this.logger.log(`Updated list ${id} in external API`);
      return data;
    } catch (error) {
      this.logger.error(`Failed to update list ${id}: ${error.message}`);
      throw error;
    }
  }

  async deleteTodoList(id: string): Promise<void> {
    try {
      await firstValueFrom(this.httpService.delete(`${this.baseUrl}/${id}`));
      this.logger.log(`Deleted list ${id} from external API`);
    } catch (error) {
      this.logger.error(`Failed to delete list ${id}: ${error.message}`);
      throw error;
    }
  }

  // TodoItem endpoints
  async updateTodoItem(
    listId: string,
    itemId: string,
    dto: UpdateExternalItemDto,
  ): Promise<ExternalTodoItem> {
    try {
      const { data } = await firstValueFrom(
        this.httpService.patch<ExternalTodoItem>(
          `${this.baseUrl}/${listId}/todoitems/${itemId}`,
          dto,
        ),
      );
      this.logger.log(`Updated item ${itemId} in list ${listId}`);
      return data;
    } catch (error) {
      this.logger.error(`Failed to update item ${itemId}: ${error.message}`);
      throw error;
    }
  }

  async deleteTodoItem(listId: string, itemId: string): Promise<void> {
    try {
      await firstValueFrom(
        this.httpService.delete(
          `${this.baseUrl}/${listId}/todoitems/${itemId}`,
        ),
      );
      this.logger.log(`Deleted item ${itemId} from list ${listId}`);
    } catch (error) {
      this.logger.error(`Failed to delete item ${itemId}: ${error.message}`);
      throw error;
    }
  }
}
