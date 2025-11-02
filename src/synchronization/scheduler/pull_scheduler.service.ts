import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PullOrchestratorService } from '../services/pull_orchestrator.service';

/**
 * Scheduler service that triggers periodic sync operations.
 * This service is only registered in worker processes, not in the API.
 *
 * Architecture:
 * - API: HTTP endpoints + Cron polling (1 instance)
 * - Workers: Job processing only (N instances)
 */
@Injectable()
export class PullScheduler {
  private readonly logger = new Logger(PullScheduler.name);

  constructor(private readonly syncService: PullOrchestratorService) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async handleScheduledPull(): Promise<void> {
    this.logger.debug('Cron triggered: Starting scheduled pull');
    await this.syncService.pullFromExternal();
  }
}
