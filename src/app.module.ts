import { Module } from '@nestjs/common';
import { TodoListModule } from './todo_list/todo_list.module';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TodoList } from './todo_list/entities/todo_list.entity';
import { TodoItem } from './todo_item/entities/todo_item.entity';
import { TodoItemModule } from './todo_item/todo_item.module';
import { SyncMapping } from './synchronization/entities/sync_mapping.entity';
import { ExternalApiModule } from './external_api/external_api.module';
import { SynchronizationModule } from './synchronization/synchronization.module';
import { PullSchedulerModule } from './synchronization/scheduler/pull_scheduler.module';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { BullModule } from '@nestjs/bull';

/**
 * Root module for API server.
 *
 * Architecture:
 * - API: HTTP endpoints + Cron polling (1 instance)
 * - Workers: Job processing only (N instances)
 *
 * Includes PullSchedulerModule for polling external API every minute.
 * Workers use WorkerAppModule which does NOT include PullSchedulerModule.
 */
@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),
    BullModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => ({
        redis: {
          host: configService.get<string>('REDIS_HOST'),
          port: configService.get<number>('REDIS_PORT'),
        },
      }),
      inject: [ConfigService],
    }),
    TodoListModule,
    TodoItemModule,
    ExternalApiModule,
    SynchronizationModule,
    PullSchedulerModule, // API polls external API every minute
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => ({
        type: 'postgres' as const,
        host: configService.get<string>('DB_HOST'),
        port: configService.get<number>('DB_PORT'),
        username: configService.get<string>('DB_USERNAME'),
        password: configService.get<string>('DB_PASSWORD'),
        database: configService.get<string>('DB_DATABASE'),
        entities: [TodoList, TodoItem, SyncMapping],
        synchronize: true,
        logging: true,
      }),
      inject: [ConfigService],
    }),
  ],
  controllers: [],
  providers: [],
})
export class AppModule {}
