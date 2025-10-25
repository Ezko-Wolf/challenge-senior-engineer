import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { SynchronizationModule } from '../synchronization.module';
import { PullScheduler } from './pull_scheduler.service';

/**
 * Module that provides scheduled sync operations.
 * This module should ONLY be imported in worker processes, not in the API.
 *
 * Architecture:
 * - AppModule (API): Handles HTTP requests, NO background jobs
 * - WorkerAppModule (Workers): Imports this module to run scheduled pulls
 *
 * This separation ensures:
 * - Clean separation of concerns (HTTP vs background processing)
 * - No need for environment variable checks
 * - Workers can be scaled independently
 * - API remains lightweight and fast
 */
@Module({
  imports: [
    ScheduleModule.forRoot(), // Enable cron jobs
    SynchronizationModule, // Access to PullOrchestratorService
  ],
  providers: [PullScheduler],
})
export class PullSchedulerModule {}
