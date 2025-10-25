import { Injectable } from '@nestjs/common';
import * as crypto from 'crypto';
import { TodoList } from '../../todo_list/entities/todo_list.entity';
import { TodoItem } from '../../todo_item/entities/todo_item.entity';
import { ExternalTodoList } from '../../external_api/interfaces/external_todo_list.interface';
import { ExternalTodoItem } from '../../external_api/interfaces/external_todo_item.interface';

/**
 * Checksum Service
 *
 * Calculates MD5 checksums of entities to detect changes without
 * comparing all fields individually. This is more efficient than
 * field-by-field comparison and provides a reliable change detection.
 */
@Injectable()
export class ChecksumService {
  /**
   * Calculate MD5 checksum for a TodoList or ExternalTodoList
   * Only includes relevant fields (excludes IDs, timestamps, etc.)
   *
   * @param entity - TodoList or ExternalTodoList to checksum
   * @returns MD5 hash string
   */
  calculateForList(entity: TodoList | ExternalTodoList): string {
    const relevantData = this.extractRelevantFieldsForList(entity);
    return this.calculateHash(relevantData);
  }

  /**
   * Calculate MD5 checksum for a TodoItem or ExternalTodoItem
   * Only includes relevant fields (excludes IDs, timestamps, etc.)
   *
   * @param entity - TodoItem or ExternalTodoItem to checksum
   * @returns MD5 hash string
   */
  calculateForItem(entity: TodoItem | ExternalTodoItem): string {
    const relevantData = this.extractRelevantFieldsForItem(entity);
    return this.calculateHash(relevantData);
  }

  /**
   * Extract relevant fields from a TodoList or ExternalTodoList
   * Excludes: IDs, timestamps, sync metadata
   * Includes: name, items (sorted by relevant fields)
   */
  private extractRelevantFieldsForList(
    entity: TodoList | ExternalTodoList,
  ): Record<string, unknown> {
    const result: Record<string, unknown> = {
      name: entity.name,
    };

    // Include items if present
    if ('todoItems' in entity && entity.todoItems) {
      // Local TodoList with todoItems
      result.items = entity.todoItems
        .map((item) => this.extractRelevantFieldsForItem(item))
        .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
    } else if ('items' in entity && entity.items) {
      // External TodoList with items
      result.items = entity.items
        .map((item) => this.extractRelevantFieldsForItem(item))
        .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
    } else {
      result.items = [];
    }

    return result;
  }

  /**
   * Extract relevant fields from a TodoItem or ExternalTodoItem
   * Excludes: IDs, timestamps, sync metadata
   * Includes: title/description, done/completed
   */
  private extractRelevantFieldsForItem(
    entity: TodoItem | ExternalTodoItem,
  ): Record<string, unknown> {
    const result: Record<string, unknown> = {};

    // Handle TodoItem (local)
    if ('title' in entity) {
      result.title = entity.title;
      result.description = entity.description || '';
      result.done = entity.done;
    }
    // Handle ExternalTodoItem
    else if ('description' in entity) {
      result.description = entity.description;
      result.completed = entity.completed;
    }

    return result;
  }

  /**
   * Calculate MD5 hash from an object
   * Serializes with sorted keys for consistent hashing
   */
  private calculateHash(data: Record<string, unknown>): string {
    // Sort keys to ensure consistent serialization
    const sortedKeys = Object.keys(data).sort();
    const sortedData: Record<string, unknown> = {};

    for (const key of sortedKeys) {
      sortedData[key] = data[key];
    }

    // Serialize to JSON and calculate MD5
    const serialized = JSON.stringify(sortedData);
    return crypto.createHash('md5').update(serialized).digest('hex');
  }
}
