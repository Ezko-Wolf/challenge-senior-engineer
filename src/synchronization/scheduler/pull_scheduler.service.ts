import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PullOrchestratorService } from '../services/pull_orchestrator.service';

/**
 * Scheduler service that triggers periodic sync operations.
 * This service is only registered in worker processes, not in the API.
 *
 * Architecture:
 * - API: Only handles HTTP requests, no background jobs
 * - Workers: Run this scheduler to pull from external API every minute
 */
@Injectable()
export class PullScheduler {
  private readonly logger = new Logger(PullScheduler.name);

  constructor(private readonly syncService: PullOrchestratorService) {}

  /**
   * Polling strategy: Pull changes from external API every minute
   * Only runs in worker processes (via WorkerAppModule)
   */
  @Cron(CronExpression.EVERY_MINUTE)
  async handleScheduledPull(): Promise<void> {
    this.logger.debug('Cron triggered: Starting scheduled pull');
    await this.syncService.pullFromExternal();
  }
}
