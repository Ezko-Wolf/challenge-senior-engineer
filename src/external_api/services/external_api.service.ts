import { HttpService } from '@nestjs/axios';
import { Injectable, Logger, Inject } from '@nestjs/common';
import { ConfigType } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';
import { AxiosError } from 'axios';
import axiosRetry from 'axios-retry';
import externalApiConfig from '../config/external_api.config';
import {
  ExternalTodoList,
  CreateExternalListDto,
  UpdateExternalListDto,
} from '../interfaces/external_todo_list.interface';
import {
  ExternalTodoItem,
  UpdateExternalItemDto,
} from '../interfaces/external_todo_item.interface';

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
        // Retry on network errors or 408, 429, 500-504
        const status = error.response?.status ?? 0;
        return (
          axiosRetry.isNetworkOrIdempotentRequestError(error) ||
          [408, 429, 500, 502, 503, 504].includes(status)
        );
      },
      onRetry: (retryCount, error) => {
        const url = error.config?.url ?? 'unknown';
        this.logger.warn(`Retry attempt ${retryCount} for ${url}`);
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
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      this.logger.error(`Failed to fetch todo lists: ${errorMessage}`);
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
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      this.logger.error(`Failed to fetch list ${id}: ${errorMessage}`);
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
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      this.logger.error(`Failed to create list: ${errorMessage}`);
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
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      this.logger.error(`Failed to update list ${id}: ${errorMessage}`);
      throw error;
    }
  }

  async deleteTodoList(id: string): Promise<void> {
    try {
      await firstValueFrom(this.httpService.delete(`${this.baseUrl}/${id}`));
      this.logger.log(`Deleted list ${id} from external API`);
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      this.logger.error(`Failed to delete list ${id}: ${errorMessage}`);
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
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      this.logger.error(`Failed to update item ${itemId}: ${errorMessage}`);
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
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      this.logger.error(`Failed to delete item ${itemId}: ${errorMessage}`);
      throw error;
    }
  }
}
