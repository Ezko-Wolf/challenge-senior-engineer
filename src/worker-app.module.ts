import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule } from '@nestjs/bull';
import { TodoListsModule } from './todo_lists/todo_lists.module';
import { TodoItemModule } from './todo_item/todo_Item.module';
import { SyncModule } from './sync/sync.module';
import { SyncProcessorsModule } from './sync/sync-processors.module';
import { ExternalApiModule } from './external-api/external-api.module';

/**
 * Root module for Worker processes.
 *
 * Architecture:
 * - AppModule: Used by main.ts (API server with HTTP + Cron for polling)
 * - WorkerAppModule: Used by worker.ts (background job processing ONLY)
 *
 * Key differences:
 * - API has SyncSchedulerModule (1 instance polls every minute)
 * - API does NOT have SyncProcessorsModule (doesn't process jobs)
 * - Workers have SyncProcessorsModule (process jobs from queues)
 * - Workers do NOT have SyncSchedulerModule (only process jobs, don't poll)
 *
 * This separation ensures:
 * - Only 1 polling per minute (from API) regardless of worker count
 * - Workers can scale horizontally (N workers process same queues)
 * - No duplicate polling
 * - Clear separation: API enqueues, Workers process
 */
@Module({
  imports: [
    // Configuration
    ConfigModule.forRoot({
      isGlobal: true,
    }),

    // Database
    TypeOrmModule.forRoot({
      type: 'postgres',
      host: process.env.DB_HOST || 'localhost',
      port: parseInt(process.env.DB_PORT || '5432', 10),
      username: process.env.DB_USERNAME || 'postgres',
      password: process.env.DB_PASSWORD || 'postgres',
      database: process.env.DB_DATABASE || 'nestjs_db',
      entities: [__dirname + '/**/*.entity{.ts,.js}'],
      synchronize: true, // OK for development/evaluation project
      logging: process.env.LOG_LEVEL === 'debug',
    }),

    // Redis/Bull for job queues
    BullModule.forRoot({
      redis: {
        host: process.env.REDIS_HOST || 'localhost',
        port: parseInt(process.env.REDIS_PORT || '6379', 10),
      },
    }),

    // Business logic modules
    TodoListsModule,
    TodoItemModule,
    ExternalApiModule,
    SyncModule,

    // IMPORTANT: Import SyncProcessorsModule to enable job processing
    SyncProcessorsModule,

    // NO SyncSchedulerModule - workers only process jobs, don't poll
  ],
})
export class WorkerAppModule {}
