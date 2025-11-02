import { Injectable, Logger } from '@nestjs/common';
import { ExternalApiService } from '../../external_api/services/external_api.service';
import { SyncMappingService } from './sync_mapping.service';
import { ChecksumService } from './checksum.service';
import { InboundQueueService } from '../queue/inbound_queue.service';
import { ExternalTodoList } from '../../external_api/interfaces/external_todo_list.interface';

@Injectable()
export class PullOrchestratorService {
  private readonly logger = new Logger(PullOrchestratorService.name);

  constructor(
    private readonly externalApiService: ExternalApiService,
    private readonly syncMappingService: SyncMappingService,
    private readonly checksumService: ChecksumService,
    private readonly inboundQueueService: InboundQueueService,
  ) {}

  async pullFromExternal(): Promise<void> {
    try {
      const externalLists = await this.externalApiService.getAllTodoLists();

      for (const externalList of externalLists) {
        await this.processExternalList(externalList);
      }

      this.logger.log('Pull completed successfully');
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error';
      const errorStack = error instanceof Error ? error.stack : undefined;
      this.logger.error(`Pull failed: ${errorMessage}`, errorStack);
    }
  }

  /**
   * Process a single external list and decide if we need to create/update
   */
  private async processExternalList(
    externalList: ExternalTodoList,
  ): Promise<void> {
    const existingList = await this.syncMappingService.findByExternalId(
      externalList.id,
      'TodoList',
    );

    if (!existingList) {
      // List doesn't exist locally, enqueue CREATE job
      this.logger.debug(
        `New external list found: ${externalList.id}, enqueueing CREATE job`,
      );

      await this.inboundQueueService.enqueueCreateLocalList(externalList);
      return;
    }

    // List exists, check if it changed using checksum
    const currentChecksum = this.checksumService.calculateForList(externalList);

    if (currentChecksum !== existingList.checkSync) {
      this.logger.debug(
        `External list ${externalList.id} changed (checksum mismatch), enqueueing UPDATE job`,
        {
          oldChecksum: existingList.checkSync,
          newChecksum: currentChecksum,
        },
      );

      await this.inboundQueueService.enqueueUpdateLocalList(externalList);
    } else {
      this.logger.debug(
        `List ${externalList.id} unchanged (checksum match), skipping`,
      );
    }
  }
}
