import { Module } from '@nestjs/common';
import { TodoListsModule } from './todo_lists/todo_lists.module';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TodoList } from './todo_lists/todo_list.entity';
import { TodoItem } from './todo_item/todo_item.entity';
import { TodoItemModule } from './todo_item/todo_Item.module';
import { SyncRegister } from './sync/sync_register.entity';
import { ExternalApiModule } from './external-api/external-api.module';
import { SyncModule } from './sync/sync.module';
import { SyncSchedulerModule } from './sync/sync-scheduler.module';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { BullModule } from '@nestjs/bull';

/**
 * Root module for API server.
 *
 * Architecture:
 * - API: HTTP endpoints + Cron polling (1 instance)
 * - Workers: Job processing only (N instances)
 *
 * Includes SyncSchedulerModule for polling external API every minute.
 * Workers use WorkerAppModule which does NOT include SyncSchedulerModule.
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
    TodoListsModule,
    TodoItemModule,
    ExternalApiModule,
    SyncModule,
    SyncSchedulerModule, // API polls external API every minute
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => ({
        type: 'postgres' as const,
        host: configService.get<string>('DB_HOST'),
        port: configService.get<number>('DB_PORT'),
        username: configService.get<string>('DB_USERNAME'),
        password: configService.get<string>('DB_PASSWORD'),
        database: configService.get<string>('DB_DATABASE'),
        entities: [TodoList, TodoItem, SyncRegister],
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
