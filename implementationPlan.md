# Plan de Implementación - Sistema de Sincronización Bidireccional

## Arquitectura General

```
┌─────────────────────────────────────────────────────────┐
│                    ARQUITECTURA                          │
├─────────────────────────────────────────────────────────┤
│                                                          │
│  ┌──────────────┐         ┌──────────────┐             │
│  │ API Local    │◄────────┤ Sync Engine  │             │
│  │ (NestJS)     │────────►│              │             │
│  └──────────────┘         └──────┬───────┘             │
│                                   │                      │
│                          ┌────────┴────────┐            │
│                          │                 │            │
│                   ┌──────▼──────┐  ┌──────▼──────┐     │
│                   │ Inbound     │  │ Outbound    │     │
│                   │ Queue       │  │ Queue       │     │
│                   │ (Bull)      │  │ (Bull)      │     │
│                   └──────┬──────┘  └──────┬──────┘     │
│                          │                 │            │
│                   ┌──────▼──────┐  ┌──────▼──────┐     │
│                   │ Pull Worker │  │ Push Worker │     │
│                   └──────┬──────┘  └──────┬──────┘     │
│                          │                 │            │
│                          └────────┬────────┘            │
│                                   │                      │
│                          ┌────────▼────────┐            │
│                          │ External API    │            │
│                          │ (HTTP Client)   │            │
│                          └─────────────────┘            │
└─────────────────────────────────────────────────────────┘
```

## Stack Tecnológico

```json
{
  "dependencies": {
    "@nestjs/bull": "^10.0.0",
    "bull": "^4.11.0",
    "@nestjs/schedule": "^4.0.0",
    "@nestjs/axios": "^4.0.1",
    "axios": "^1.7.9",
    "axios-retry": "^4.0.0",
    "@nestjs/winston": "^1.9.4",
    "winston": "^3.11.0",
    "ioredis": "^5.3.0"
  },
  "devDependencies": {
    "@stoplight/prism-cli": "^5.5.0"
  }
}
```

## Servicios Docker

```yaml
services:
  app: # NestJS application
  postgres: # Base de datos principal
  redis: # Bull queues y caching
  prism: # Mock server de API externa (desarrollo)
```

---

## Fase 1: Infraestructura Base

### 1.1 Actualizar docker-compose-v2.yml

**Agregar servicio Redis:**

```yaml
redis:
  image: redis:7-alpine
  container_name: todo-redis
  ports:
    - '6379:6379'
  volumes:
    - redis_data:/data
  healthcheck:
    test: ['CMD', 'redis-cli', 'ping']
    interval: 10s
    timeout: 5s
    retries: 5
  restart: unless-stopped
  networks:
    - nestjs-network
```

**Agregar servicio Prism (Mock Server):**

```yaml
prism:
  image: stoplight/prism:latest
  container_name: external-api-mock
  working_dir: /workspace
  command: mock -h 0.0.0.0 /workspace/docs/external-api.yaml
  volumes:
    - .:/workspace
  ports:
    - '4010:4010'
  networks:
    - nestjs-network
  restart: unless-stopped
```

**Actualizar volúmenes:**

```yaml
volumes:
  postgres_data:
  redis_data:
```

### 1.2 Actualizar package.json

**Instalar dependencias:**

```bash
npm install @nestjs/bull bull @nestjs/schedule axios-retry @nestjs/winston winston ioredis
npm install -D @stoplight/prism-cli
```

**Agregar scripts:**

```json
{
  "scripts": {
    "mock:external": "prism mock docs/external-api.yaml",
    "docker:dev": "docker-compose -f docker-compose-v2.yml up",
    "docker:logs:sync": "docker-compose -f docker-compose-v2.yml logs -f app | grep 'SyncService\\|Worker'"
  }
}
```

### 1.3 Actualizar entidades existentes

**DECISIÓN IMPORTANTE:** Las entidades de dominio (TodoList, TodoItem) NO necesitan campos de sincronización.

**TodoList y TodoItem solo necesitan:**

```typescript
@CreateDateColumn()
created_at: Date;

@UpdateDateColumn()
updated_at: Date;
```

**Razón:** Toda la información de sincronización vive en `SyncRegister`, manteniendo las entidades de dominio limpias y sin acoplamiento al sistema de sincronización.

### 1.4 Crear entidad SyncRegister

**Propósito:** Desacoplar entidades de dominio del sistema externo usando relaciones TypeORM explícitas.

```typescript
@Entity()
@Index(['todoListId', 'externalSystem'], { unique: true })
@Index(['todoItemId', 'externalSystem'], { unique: true })
@Index(['externalSystem', 'externalId'], { unique: true })
export class SyncRegister {
  @PrimaryGeneratedColumn()
  id: number;

  // Relación con TodoList (nullable porque puede ser un TodoItem)
  @ManyToOne(() => TodoList, { nullable: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'todoListId' })
  todoList?: TodoList;

  @Column({ nullable: true })
  todoListId: number;

  // Relación con TodoItem (nullable porque puede ser un TodoList)
  @ManyToOne(() => TodoItem, { nullable: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'todoItemId' })
  todoItem?: TodoItem;

  @Column({ nullable: true })
  todoItemId: number;

  @Column({ default: 'external-api' })
  externalSystem: string; // Permite múltiples sistemas en el futuro

  @Column()
  externalId: string;

  @Column({ nullable: true })
  checkSync: string; // MD5 hash del estado de la entidad

  @Column({ type: 'timestamp' })
  lastSyncedAt: Date;

  @Column({ default: 'synced' })
  syncStatus: 'synced' | 'pending' | 'error' | 'conflict';

  @Column({ type: 'text', nullable: true })
  errorMessage: string;

  @Column({ default: 0 })
  retryCount: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
```

**Ventajas de este approach:**

- ✅ Cero acoplamiento en entidades de dominio
- ✅ Relaciones TypeORM explícitas con CASCADE DELETE
- ✅ Soporta múltiples sistemas externos (cada entidad puede tener N registros)
- ✅ Auditoría completa de sincronización
- ✅ Fácil de eliminar si se discontinúa la sincronización
- ✅ Sin redundancia de datos (toda info de sync en un solo lugar)

---

## Fase 2: Módulo de External API

### 2.1 Crear estructura del módulo

```
src/external-api/
├── external-api.module.ts
├── external-api.service.ts
├── external-api.config.ts
├── interfaces/
│   ├── external-todo-list.interface.ts
│   └── external-todo-item.interface.ts
└── exceptions/
    └── external-api.exception.ts
```

### 2.2 Definir interfaces basadas en OpenAPI spec

**external-todo-list.interface.ts:**

```typescript
export interface ExternalTodoList {
  id: string;
  source_id: string;
  name: string;
  created_at: string;
  updated_at: string;
  items: ExternalTodoItem[];
}

export interface CreateExternalListDto {
  source_id: string;
  name: string;
  items?: CreateExternalItemDto[];
}

export interface UpdateExternalListDto {
  name?: string;
  items?: ExternalTodoItem[];
}
```

**external-todo-item.interface.ts:**

```typescript
export interface ExternalTodoItem {
  id: string;
  source_id: string;
  description: string;
  completed: boolean;
  created_at: string;
  updated_at: string;
}

export interface CreateExternalItemDto {
  source_id: string;
  description: string;
  completed?: boolean;
}

export interface UpdateExternalItemDto {
  description?: string;
  completed?: boolean;
}
```

### 2.3 external-api.module.ts

```typescript
import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { ConfigModule } from '@nestjs/config';
import { ExternalApiService } from './external-api.service';
import externalApiConfig from './external-api.config';

@Module({
  imports: [
    ConfigModule.forFeature(externalApiConfig),
    HttpModule.register({
      timeout: 10000,
      maxRedirects: 5,
    }),
  ],
  providers: [ExternalApiService],
  exports: [ExternalApiService],
})
export class ExternalApiModule {}
```

### 2.4 external-api.service.ts

**Service que hace llamadas HTTP directas usando HttpService:**

- Retry logic (exponential backoff)
- Logging estructurado
- Error handling centralizado
- Configuración de base URL

```typescript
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
  CreateExternalItemDto,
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
      retryDelay: axiosRetry.exponentialDelay,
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
        this.httpService.get<ExternalTodoList[]>(`${this.baseUrl}/lists`),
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
        this.httpService.get<ExternalTodoList>(`${this.baseUrl}/lists/${id}`),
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
        this.httpService.post<ExternalTodoList>(`${this.baseUrl}/lists`, dto),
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
        this.httpService.put<ExternalTodoList>(
          `${this.baseUrl}/lists/${id}`,
          dto,
        ),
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
      await firstValueFrom(
        this.httpService.delete(`${this.baseUrl}/lists/${id}`),
      );
      this.logger.log(`Deleted list ${id} from external API`);
    } catch (error) {
      this.logger.error(`Failed to delete list ${id}: ${error.message}`);
      throw error;
    }
  }

  // TodoItem endpoints
  async createTodoItem(
    listId: string,
    dto: CreateExternalItemDto,
  ): Promise<ExternalTodoItem> {
    try {
      const { data } = await firstValueFrom(
        this.httpService.post<ExternalTodoItem>(
          `${this.baseUrl}/lists/${listId}/items`,
          dto,
        ),
      );
      this.logger.log(`Created item ${data.id} in list ${listId}`);
      return data;
    } catch (error) {
      this.logger.error(
        `Failed to create item in list ${listId}: ${error.message}`,
      );
      throw error;
    }
  }

  async updateTodoItem(
    listId: string,
    itemId: string,
    dto: UpdateExternalItemDto,
  ): Promise<ExternalTodoItem> {
    try {
      const { data } = await firstValueFrom(
        this.httpService.put<ExternalTodoItem>(
          `${this.baseUrl}/lists/${listId}/items/${itemId}`,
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
          `${this.baseUrl}/lists/${listId}/items/${itemId}`,
        ),
      );
      this.logger.log(`Deleted item ${itemId} from list ${listId}`);
    } catch (error) {
      this.logger.error(`Failed to delete item ${itemId}: ${error.message}`);
      throw error;
    }
  }
}
```

### 2.5 external-api.config.ts

```typescript
import { registerAs } from '@nestjs/config';

export default registerAs('externalApi', () => ({
  baseUrl: process.env.EXTERNAL_API_BASE_URL || 'http://localhost:4010',
  timeout: parseInt(process.env.EXTERNAL_API_TIMEOUT || '10000', 10),
  retryAttempts: parseInt(process.env.EXTERNAL_API_RETRY_ATTEMPTS || '5', 10),
  retryDelay: parseInt(process.env.EXTERNAL_API_RETRY_DELAY || '2000', 10),
}));
```

**Nota:** No necesitamos generar código con OpenAPI Generator. Usamos llamadas HTTP directas con `@nestjs/axios` y definimos las interfaces manualmente basándonos en la spec de OpenAPI.

### 2.6 Estado de implementación (Completado)

**✅ Implementado:**

- Todas las interfaces y DTOs
- ExternalApiService con retry logic (exponential backoff)
- Tests unitarios (5 tests pasando)
- Integración con ConfigModule
- Arrow function para `exponentialDelay` (evita unbound-method warning)

**⚠️ Pendiente para Fase 12:**

- Reemplazar `eslint-disable @typescript-eslint/no-unsafe-member-access` por manejo de errores tipado
- Implementar custom exceptions para errores de API externa
- Global exception filter

**Decisiones tomadas:**

- Retry attempts: 3 en capa HTTP (suficiente para fallos transitorios)
- Bull Queue manejará reintentos más largos (Fase 3-4)
- ConfigModule global en lugar de `dotenv/config` directo
- Logging con contexto para trazabilidad

---

## Fase 3: Sistema de Colas (Bull)

### 3.1 Configurar Bull en AppModule

```typescript
import { BullModule } from '@nestjs/bull';

@Module({
  imports: [
    BullModule.forRoot({
      redis: {
        host: process.env.REDIS_HOST || 'localhost',
        port: parseInt(process.env.REDIS_PORT || '6379', 10),
      },
    }),
    BullModule.registerQueue(
      { name: 'inbound-queue' },
      { name: 'outbound-queue' },
    ),
  ],
})
export class AppModule {}
```

### 3.2 Estructura de Jobs

**Inbound Queue (External → Local):**

```typescript
interface InboundJob {
  type:
    | 'CREATE_LOCAL_LIST'
    | 'UPDATE_LOCAL_LIST'
    | 'DELETE_LOCAL_LIST'
    | 'UPDATE_LOCAL_ITEM'
    | 'DELETE_LOCAL_ITEM';
  externalData: ExternalTodoList | ExternalTodoItem;
  externalId: string;
  timestamp: Date;
}
```

**Outbound Queue (Local → External):**

```typescript
interface OutboundJob {
  type:
    | 'PUSH_NEW_LIST'
    | 'PUSH_UPDATE_LIST'
    | 'PUSH_DELETE_LIST'
    | 'PUSH_NEW_ITEM'
    | 'PUSH_UPDATE_ITEM'
    | 'PUSH_DELETE_ITEM';
  entityType: 'TodoList' | 'TodoItem';
  localId: number;
  localData: TodoList | TodoItem;
  timestamp: Date;
}
```

### 3.3 Configuración de Retry

| Queue    | Attempts | Backoff                            | Razón                                 |
| -------- | -------- | ---------------------------------- | ------------------------------------- |
| Inbound  | 3        | Exponencial (1s, 2s, 4s)           | El próximo polling lo reintentará     |
| Outbound | 5        | Exponencial (2s, 4s, 8s, 16s, 32s) | Crítico, perdemos cambios del usuario |

### 3.4 Job Deduplication

**Estrategia:** Usar jobId único para evitar duplicados

```typescript
async enqueueOutbound(operation: string, entity: TodoItem) {
  const jobId = `${operation}-${entity.constructor.name}-${entity.id}`;

  await this.outboundQueue.add(
    operation,
    { entity },
    {
      jobId: jobId,  // Bull reemplaza job existente con mismo ID
      removeOnComplete: true,
      removeOnFail: false,
      attempts: 5,
      backoff: {
        type: 'exponential',
        delay: 2000,
      },
    }
  );
}
```

---

## Fase 4: Workers y Processors

### 4.1 Estructura

**Decisión arquitectónica:** Los processors viven dentro del módulo `sync` porque son parte del dominio de sincronización. El punto de entrada del worker (`worker.ts`) está en la raíz de `src/` como alternativa a `main.ts`.

```
src/
├── main.ts                           # HTTP Server (API)
├── worker.ts                         # Worker Process (Background Jobs)
└── sync/
    ├── sync.module.ts
    ├── sync.service.ts
    ├── sync_register.entity.ts
    ├── sync_register.service.ts
    └── processors/                   # Bull processors
        ├── inbound.processor.ts      # Procesa jobs INBOUND
        ├── inbound.processor.spec.ts
        ├── outbound.processor.ts     # Procesa jobs OUTBOUND
        └── outbound.processor.spec.ts
```

**Razones:**

- ✅ Cohesión: Los processors dependen de `SyncRegisterService` del mismo módulo
- ✅ Patrón NestJS: Agrupar por dominio funcional
- ✅ Separation of Concerns: `worker.ts` solo bootstrapea el contexto de aplicación sin HTTP
- ✅ Escalabilidad: Fácil ejecutar múltiples workers con `docker-compose scale`

### 4.2 worker.ts (Entry Point)

**Propósito:** Proceso dedicado para consumir colas de Bull sin levantar servidor HTTP.

```typescript
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { Logger } from '@nestjs/common';

async function bootstrap() {
  const logger = new Logger('Worker');

  // Crear contexto de aplicación sin HTTP server
  const app = await NestFactory.createApplicationContext(AppModule);

  const workerName = process.env.WORKER_NAME || 'worker';
  const nodeEnv = process.env.NODE_ENV || 'development';

  logger.log(`🔧 Worker [${workerName}] iniciado en modo: ${nodeEnv}`);
  logger.log(`📦 Redis: ${process.env.REDIS_HOST}:${process.env.REDIS_PORT}`);
  logger.log(
    `🗄️  Database: ${process.env.DB_HOST}:${process.env.DB_PORT}/${process.env.DB_DATABASE}`,
  );
  logger.log('🎯 Escuchando colas: INBOUND, OUTBOUND');
  logger.log('✅ Worker listo para procesar trabajos');

  // Mantener el proceso vivo y manejar señales de cierre
  process.on('SIGTERM', () => {
    void (async () => {
      logger.warn(`⚠️  SIGTERM recibido en ${workerName}, cerrando...`);
      await app.close();
      logger.log('👋 Worker cerrado correctamente');
      process.exit(0);
    })();
  });

  process.on('SIGINT', () => {
    void (async () => {
      logger.warn(`⚠️  SIGINT recibido en ${workerName}, cerrando...`);
      await app.close();
      logger.log('👋 Worker cerrado correctamente');
      process.exit(0);
    })();
  });
}

void bootstrap();
```

**Ventajas:**

- No consume recursos del servidor HTTP
- Puede escalar horizontalmente (múltiples workers)
- Fácil de monitorear y reiniciar independientemente
- Usa el mismo AppModule (mismas dependencias, config, TypeORM)

**Uso en Docker:**

```yaml
worker:
  build: .
  command: npm run start:worker
  environment:
    - WORKER_NAME=worker-1
    - NODE_ENV=production
  depends_on:
    - redis
    - postgres
```

### 4.3 inbound.processor.ts

```typescript
@Processor('inbound-queue')
export class InboundWorker {
  private readonly logger = new Logger(InboundWorker.name);

  constructor(
    private todoListService: TodoListsService,
    private todoItemService: TodoItemService,
    private syncRegisterService: SyncRegisterService,
    private conflictResolver: ConflictResolutionService,
  ) {}

  @Process('CREATE_LOCAL_LIST')
  async handleCreateList(job: Job<InboundJob>) {
    const { externalData, externalId } = job.data;

    this.logger.debug(`Processing CREATE_LOCAL_LIST: ${externalId}`);

    try {
      // 1. Verificar si ya existe registro
      const existing = await this.syncRegisterService.findByExternalId(
        'external-api',
        externalId,
      );

      if (existing) {
        this.logger.warn(`List ${externalId} already exists locally`);
        return;
      }

      // 2. Crear entidad local
      const localList = await this.todoListService.create({
        name: externalData.name,
      });

      // 3. Crear items si existen
      for (const item of externalData.items || []) {
        const localItem = await this.todoItemService.create({
          description: item.description,
          done: item.completed,
          todoListId: localList.id,
        });

        // Registro para item
        await this.syncRegisterService.create({
          todoItemId: localItem.id,
          externalId: item.id,
          externalSystem: 'external-api',
          checkSync: this.calculateChecksum(localItem),
        });
      }

      // 4. Crear registro
      await this.syncRegisterService.create({
        todoListId: localList.id,
        externalId: externalId,
        externalSystem: 'external-api',
        checkSync: this.calculateChecksum(localList),
      });

      this.logger.log(
        `Created local list ${localList.id} from external ${externalId}`,
      );
    } catch (error) {
      this.logger.error(
        `Failed to create local list: ${error.message}`,
        error.stack,
      );
      throw error; // Bull retry
    }
  }

  @Process('UPDATE_LOCAL_LIST')
  async handleUpdateList(job: Job<InboundJob>) {
    // Similar con conflict resolution
  }

  @Process('DELETE_LOCAL_LIST')
  async handleDeleteList(job: Job<InboundJob>) {
    // Soft delete
  }

  private calculateChecksum(entity: TodoList | TodoItem): string {
    // MD5 hash implementation
  }
}
```

### 4.3 outbound.worker.ts

```typescript
@Processor('outbound-queue')
export class OutboundWorker {
  private readonly logger = new Logger(OutboundWorker.name);

  constructor(
    private externalApiService: ExternalApiService,
    private syncRegisterService: SyncRegisterService,
    @InjectQueue('dead-letter-queue') private dlq: Queue,
  ) {}

  @Process('PUSH_NEW_LIST')
  async handlePushNewList(job: Job<OutboundJob>) {
    const { localId, localData } = job.data;

    this.logger.debug(`Processing PUSH_NEW_LIST: local ID ${localId}`);

    try {
      // 1. Crear en API externa
      const externalList = await this.externalApiService.createTodoList({
        source_id: process.env.SOURCE_SYSTEM_ID || 'local-instance',
        name: localData.name,
        items:
          localData.todoItems?.map((item) => ({
            source_id: `${process.env.SOURCE_SYSTEM_ID}-item-${item.id}`,
            description: item.description,
            completed: item.done,
          })) || [],
      });

      // 2. Crear registro
      await this.syncRegisterService.create({
        todoListId: localId,
        externalId: externalList.id,
        externalSystem: 'external-api',
        checkSync: this.calculateChecksum(localData),
      });

      this.logger.log(
        `Pushed list ${localId} to external API as ${externalList.id}`,
      );
    } catch (error) {
      this.logger.error(`Failed to push list ${localId}: ${error.message}`);

      // Mover a DLQ si excede intentos
      if (job.attemptsMade >= 5) {
        await this.dlq.add('failed-outbound', {
          originalJob: job.data,
          error: error.message,
          attempts: job.attemptsMade,
          timestamp: new Date(),
        });
      }

      throw error; // Bull retry
    }
  }

  // ... otros handlers
}
```

---

## Fase 5: Servicio de Sincronización

### 5.1 Estructura

```
src/sync/
├── sync.module.ts
├── sync.service.ts
├── sync.service.spec.ts
├── sync-register.entity.ts
├── sync-register.service.ts
├── workers/
│   ├── inbound.worker.ts
│   └── outbound.worker.ts
├── strategies/
│   ├── conflict-resolution.service.ts
│   └── checksum.service.ts
└── mappers/
    ├── todo-list.mapper.ts
    └── todo-item.mapper.ts
```

### 5.2 sync.service.ts - Polling Strategy

```typescript
@Injectable()
export class SyncService {
  private readonly logger = new Logger(SyncService.name);

  constructor(
    private externalApiService: ExternalApiService,
    private syncRegisterService: SyncRegisterService,
    private checksumService: ChecksumService,
    @InjectQueue('inbound-queue') private inboundQueue: Queue,
  ) {}

  // Polling cada 60 segundos (configurable)
  @Cron(CronExpression.EVERY_MINUTE)
  async pullFromExternal() {
    this.logger.debug('Starting pull from external API');

    try {
      const externalLists = await this.externalApiService.getAllTodoLists();

      this.logger.log(
        `Fetched ${externalLists.length} lists from external API`,
      );

      for (const externalList of externalLists) {
        await this.processExternalList(externalList);
      }

      this.logger.log('Pull completed successfully');
    } catch (error) {
      this.logger.error(`Pull failed: ${error.message}`, error.stack);
    }
  }

  private async processExternalList(externalList: ExternalTodoList) {
    // 1. Buscar registro existente
    const register = await this.syncRegisterService.findByExternalId(
      'external-api',
      externalList.id,
    );

    if (!register) {
      // No existe localmente, crear
      await this.inboundQueue.add('CREATE_LOCAL_LIST', {
        type: 'CREATE_LOCAL_LIST',
        externalData: externalList,
        externalId: externalList.id,
        timestamp: new Date(),
      });
      return;
    }

    // 2. Verificar si cambió usando checksum
    const currentChecksum = this.checksumService.calculate(externalList);

    if (currentChecksum !== register.checkSync) {
      // Cambió, actualizar
      await this.inboundQueue.add('UPDATE_LOCAL_LIST', {
        type: 'UPDATE_LOCAL_LIST',
        externalData: externalList,
        externalId: externalList.id,
        timestamp: new Date(),
      });
    } else {
      this.logger.debug(`List ${externalList.id} unchanged, skipping`);
    }
  }

  // Método para encolar cambios locales
  async pushToExternal(
    operation: string,
    entityType: 'TodoList' | 'TodoItem',
    entity: TodoList | TodoItem,
  ) {
    const jobId = `${operation}-${entityType}-${entity.id}`;

    await this.outboundQueue.add(
      operation,
      {
        type: operation,
        entityType: entityType,
        localId: entity.id,
        localData: entity,
        timestamp: new Date(),
      },
      {
        jobId: jobId,
        attempts: 5,
        backoff: { type: 'exponential', delay: 2000 },
      },
    );
  }
}
```

### 5.3 Hooks en Controllers

```typescript
// todo_lists.controller.ts
@Controller('todolists')
export class TodoListsController {
  constructor(
    private todoListService: TodoListsService,
    private syncService: SyncService,
  ) {}

  @Post()
  async create(@Body() createDto: CreateTodoListDto) {
    const todoList = await this.todoListService.create(createDto);

    // Hook: Encolar para sincronización
    await this.syncService.pushToExternal(
      'PUSH_NEW_LIST',
      'TodoList',
      todoList,
    );

    return todoList;
  }

  @Patch(':id')
  async update(@Param('id') id: number, @Body() updateDto: UpdateTodoListDto) {
    const todoList = await this.todoListService.update(id, updateDto);

    // Hook: Encolar para sincronización
    await this.syncService.pushToExternal(
      'PUSH_UPDATE_LIST',
      'TodoList',
      todoList,
    );

    return todoList;
  }

  @Delete(':id')
  async delete(@Param('id') id: number) {
    const todoList = await this.todoListService.findOne(id);
    await this.todoListService.softDelete(id);

    // Hook: Encolar para sincronización
    await this.syncService.pushToExternal(
      'PUSH_DELETE_LIST',
      'TodoList',
      todoList,
    );

    return { deleted: true };
  }
}
```

---

## Fase 6: Conflict Resolution

### 6.1 conflict-resolution.service.ts

**Estrategia: Last-Write-Wins (LWW) basado en `updated_at`**

```typescript
@Injectable()
export class ConflictResolutionService {
  private readonly logger = new Logger(ConflictResolutionService.name);

  resolveConflict<T extends { updated_at: string | Date }>(
    local: T,
    external: T,
  ): 'keep_local' | 'use_external' | 'manual_review' {
    const localTime = new Date(local.updated_at);
    const externalTime = new Date(external.updated_at);

    if (isNaN(localTime.getTime()) || isNaN(externalTime.getTime())) {
      this.logger.warn('Invalid timestamps, requires manual review');
      return 'manual_review';
    }

    if (externalTime > localTime) {
      this.logger.debug('External version is newer, using external');
      return 'use_external';
    } else if (localTime > externalTime) {
      this.logger.debug('Local version is newer, keeping local');
      return 'keep_local';
    } else {
      // Misma timestamp, no hacer nada
      this.logger.debug('Timestamps equal, no conflict');
      return 'keep_local';
    }
  }
}
```

**Optimistic Locking en DB:**

```typescript
// Agregar a entidades
@VersionColumn()
version: number;

// TypeORM automáticamente lanza error si hay conflicto
// Los workers pueden capturar y reintentar
```

---

## Fase 7: Checksum Service

### 7.1 checksum.service.ts

```typescript
import { createHash } from 'crypto';

@Injectable()
export class ChecksumService {
  calculate(
    entity: TodoList | TodoItem | ExternalTodoList | ExternalTodoItem,
  ): string {
    // Extraer solo campos relevantes (excluir IDs, timestamps de sync)
    const relevantData = this.extractRelevantFields(entity);

    // Serializar con claves ordenadas para consistencia
    const serialized = JSON.stringify(
      relevantData,
      Object.keys(relevantData).sort(),
    );

    // MD5 hash
    return createHash('md5').update(serialized).digest('hex');
  }

  private extractRelevantFields(entity: any): any {
    if ('name' in entity) {
      // TodoList
      return {
        name: entity.name,
        items:
          entity.items?.map((i) => ({
            description: i.description,
            completed: i.completed || i.done,
          })) || [],
      };
    } else {
      // TodoItem
      return {
        description: entity.description,
        completed: entity.completed || entity.done,
      };
    }
  }
}
```

---

## Fase 8: Configuración y Variables de Entorno

### 8.1 Actualizar .env

```bash
# Database
DB_HOST=postgres
DB_PORT=5432
DB_USERNAME=postgres
DB_PASSWORD=postgres
DB_DATABASE=nestjs_db

# Redis
REDIS_HOST=redis
REDIS_PORT=6379

# External API
EXTERNAL_API_BASE_URL=http://prism:4010
EXTERNAL_API_TIMEOUT=10000
EXTERNAL_API_RETRY_ATTEMPTS=5
EXTERNAL_API_RETRY_DELAY=2000

# Sync Configuration
SOURCE_SYSTEM_ID=local-instance-1
SYNC_POLL_INTERVAL_CRON=0 * * * * *  # Cada minuto
SYNC_ENABLE=true

# Logging
LOG_LEVEL=debug
```

### 8.2 Config Validation

```typescript
// src/config/validation.schema.ts
import * as Joi from 'joi';

export const validationSchema = Joi.object({
  EXTERNAL_API_BASE_URL: Joi.string().uri().required(),
  REDIS_HOST: Joi.string().required(),
  REDIS_PORT: Joi.number().default(6379),
  SYNC_POLL_INTERVAL_CRON: Joi.string().required(),
  SOURCE_SYSTEM_ID: Joi.string().required(),
});
```

---

## Fase 9: Testing

### 9.1 Tests Unitarios

**sync.service.spec.ts:**

```typescript
describe('SyncService', () => {
  let service: SyncService;
  let externalApiService: jest.Mocked<ExternalApiService>;
  let inboundQueue: jest.Mocked<Queue>;

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      providers: [
        SyncService,
        {
          provide: ExternalApiService,
          useValue: {
            getAllTodoLists: jest.fn(),
          },
        },
        {
          provide: 'BullQueue_inbound-queue',
          useValue: {
            add: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get(SyncService);
    externalApiService = module.get(ExternalApiService);
    inboundQueue = module.get('BullQueue_inbound-queue');
  });

  it('should enqueue CREATE job for new external list', async () => {
    externalApiService.getAllTodoLists.mockResolvedValue([
      { id: 'ext-1', name: 'Shopping', items: [] },
    ]);

    await service.pullFromExternal();

    expect(inboundQueue.add).toHaveBeenCalledWith(
      'CREATE_LOCAL_LIST',
      expect.any(Object),
    );
  });
});
```

### 9.2 Tests de Integración

**Con Prism mock server:**

```typescript
describe('Sync Integration', () => {
  let app: INestApplication;

  beforeAll(async () => {
    // Levantar app con testcontainers
    // Redis, Postgres, Prism
  });

  it('should sync new list from external to local', async () => {
    // 1. Crear lista en Prism mock
    // 2. Triggear polling
    // 3. Verificar que se creó localmente
  });

  it('should push new local list to external', async () => {
    // 1. Crear lista local vía API
    // 2. Esperar a que worker procese
    // 3. Verificar que existe en Prism
  });
});
```

---

## Fase 10: Logging y Observabilidad

### 10.1 Winston Configuration

```typescript
// logger.config.ts
import { WinstonModule } from 'nest-winston';
import * as winston from 'winston';

export const loggerConfig = WinstonModule.createLogger({
  transports: [
    new winston.transports.Console({
      format: winston.format.combine(
        winston.format.timestamp(),
        winston.format.json(),
      ),
    }),
  ],
});
```

### 10.2 Structured Logging

```typescript
// Ejemplo de log estructurado
this.logger.log({
  message: 'Sync operation completed',
  operation: 'pull_from_external',
  duration_ms: Date.now() - startTime,
  lists_synced: externalLists.length,
  lists_created: created,
  lists_updated: updated,
  lists_skipped: skipped,
  trace_id: requestId,
});
```

**Beneficio:** Fácil de exportar a Datadog, CloudWatch, Elasticsearch, etc.

---

## Fase 11: Documentación

### 11.1 README.md

````markdown
# Todo API with External Sync

## Quick Start

### Local Development

1. Start all services:
   ```bash
   npm run docker:dev
   ```
````

2. Run migrations:

   ```bash
   npm run migration:run
   ```

3. Access:
   - API Local: http://localhost:3000
   - API Externa (Mock): http://localhost:4010
   - Redis: localhost:6379

### Running Mock Server

```bash
npm run mock:external
```

### Monitoring Sync

```bash
npm run docker:logs:sync
```

## Environment Variables

See `.env.example` for all configuration options.

```

### 11.2 NOTES.txt

Ver archivo `NOTES.md` (se creará en el siguiente paso).

---

## Criterios de Éxito

### Funcionales:
- ✅ Crear TodoList local → sincroniza a external API
- ✅ Crear TodoList en external → sincroniza a local
- ✅ Update/Delete en cualquier lado → se refleja en el otro
- ✅ API externa caída → reintentos con backoff, DLQ después de 5 fallos
- ✅ Conflictos → resueltos con Last-Write-Wins
- ✅ Operaciones idempotentes

### No Funcionales:
- ✅ Performance: Uso de checksums para evitar writes innecesarios
- ✅ Resiliencia: Retry logic, Dead Letter Queue
- ✅ Observabilidad: Logs estructurados JSON
- ✅ Tests: Cobertura >80%
- ✅ Documentación: NOTES.txt completo

### Code Quality:
- ✅ Código limpio y modular
- ✅ Separation of concerns (SyncMapping table)
- ✅ Dependency Injection
- ✅ Error handling robusto
- ✅ TypeScript strict mode

---

## Estructura Final

```

src/
├── sync/
│ ├── sync.module.ts
│ ├── sync.service.ts
│ ├── sync.service.spec.ts
│ ├── sync-register.entity.ts
│ ├── sync-register.service.ts
│ ├── workers/
│ │ ├── inbound.worker.ts
│ │ ├── inbound.worker.spec.ts
│ │ ├── outbound.worker.ts
│ │ └── outbound.worker.spec.ts
│ ├── strategies/
│ │ ├── conflict-resolution.service.ts
│ │ ├── conflict-resolution.service.spec.ts
│ │ └── checksum.service.ts
│ └── mappers/
│ ├── todo-list.mapper.ts
│ └── todo-item.mapper.ts
├── external-api/
│ ├── external-api.module.ts
│ ├── external-api.service.ts
│ ├── external-api.service.spec.ts
│ ├── external-api.config.ts
│ ├── interfaces/
│ │ ├── external-todo-list.interface.ts
│ │ └── external-todo-item.interface.ts
│ └── exceptions/
│ └── external-api.exception.ts
├── todo_lists/ (modificados)
│ ├── todo_list.entity.ts (+created_at, +updated_at)
│ └── todo_lists.controller.ts (+sync hooks)
├── todo_item/ (modificados)
│ ├── todo_item.entity.ts (+created_at, +updated_at)
│ └── todo_item.controller.ts (+sync hooks)
└── config/
├── logger.config.ts
└── validation.schema.ts

NOTES.md
implementationPlan.md
docker-compose-v2.yml
.env

```

---

## Fase 12: Error Handling & Custom Exceptions

### 12.1 Crear jerarquía de excepciones

```

src/common/exceptions/
├── base.exception.ts
├── external-api.exception.ts
├── network.exception.ts
├── validation.exception.ts
├── sync.exception.ts
└── index.ts

````

### 12.2 base.exception.ts

```typescript
export abstract class BaseException extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly statusCode: number,
    public readonly context?: Record<string, any>,
  ) {
    super(message);
    this.name = this.constructor.name;
    Error.captureStackTrace(this, this.constructor);
  }

  toJSON() {
    return {
      name: this.name,
      message: this.message,
      code: this.code,
      statusCode: this.statusCode,
      context: this.context,
    };
  }
}
````

### 12.3 external-api.exception.ts

```typescript
import { BaseException } from './base.exception';

export class ExternalApiException extends BaseException {
  constructor(message: string, context?: Record<string, any>) {
    super(message, 'EXTERNAL_API_ERROR', 502, context);
  }
}

export class ExternalApiTimeoutException extends BaseException {
  constructor(url: string, timeout: number) {
    super(
      `Request to ${url} timed out after ${timeout}ms`,
      'EXTERNAL_API_TIMEOUT',
      504,
      { url, timeout },
    );
  }
}

export class ExternalApiNotFoundException extends BaseException {
  constructor(resource: string, id: string) {
    super(
      `${resource} with id ${id} not found in external API`,
      'EXTERNAL_API_NOT_FOUND',
      404,
      { resource, id },
    );
  }
}
```

### 12.4 Usar en external-api.service.ts

```typescript
async getAllTodoLists(): Promise<ExternalTodoList[]> {
  try {
    this.logger.debug('Fetching all todo lists from external API');
    const { data } = await firstValueFrom(
      this.httpService.get<ExternalTodoList[]>(`${this.baseUrl}`),
    );
    this.logger.log(`Fetched ${data.length} lists from external API`);
    return data;
  } catch (error) {
    if (error instanceof AxiosError) {
      if (error.code === 'ECONNABORTED') {
        throw new ExternalApiTimeoutException(
          error.config?.url || this.baseUrl,
          this.config.timeout,
        );
      }
      if (error.response?.status === 404) {
        throw new ExternalApiNotFoundException('TodoLists', 'all');
      }
      throw new ExternalApiException(
        `Failed to fetch todo lists: ${error.message}`,
        {
          status: error.response?.status,
          data: error.response?.data,
        },
      );
    }
    throw error;
  }
}
```

### 12.5 Global Exception Filter

```typescript
import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
} from '@nestjs/common';
import { BaseException } from '../exceptions/base.exception';

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse();
    const request = ctx.getRequest();

    let status = 500;
    let message = 'Internal server error';
    let code = 'INTERNAL_ERROR';
    let context = {};

    if (exception instanceof BaseException) {
      status = exception.statusCode;
      message = exception.message;
      code = exception.code;
      context = exception.context || {};

      this.logger.error(`[${code}] ${message}`, exception.stack);
    } else if (exception instanceof HttpException) {
      status = exception.getStatus();
      message = exception.message;
      code = 'HTTP_EXCEPTION';

      this.logger.error(message, exception.stack);
    } else if (exception instanceof Error) {
      message = exception.message;

      this.logger.error('Unhandled exception', exception.stack);
    }

    response.status(status).json({
      statusCode: status,
      code,
      message,
      context,
      timestamp: new Date().toISOString(),
      path: request.url,
    });
  }
}
```

### 12.6 Registrar en main.ts

```typescript
import { GlobalExceptionFilter } from './common/filters/global-exception.filter';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.useGlobalFilters(new GlobalExceptionFilter());
  await app.listen(3000);
}
```

**Nota**: Esta fase reemplazará los `eslint-disable` temporales agregados en Fase 2.

---

## Próximos Pasos

1. ✅ Crear implementationPlan.md (este archivo)
2. ✅ Crear NOTES.md con decisiones de diseño
3. ✅ Implementar Fase 1: Infraestructura
   - ✅ Actualizar docker-compose-v2.yml con Redis y Prism
   - ✅ Instalar dependencias (@nestjs/bull, bull, @nestjs/schedule, axios-retry, etc.)
   - ✅ Agregar scripts de Docker a package.json
   - ✅ Crear entidad SyncRegister con relaciones TypeORM
4. ✅ Implementar Fase 2: External API Module
   - ✅ Crear estructura del módulo (external-api/)
   - ✅ Definir interfaces basadas en OpenAPI spec
   - ✅ Implementar ExternalApiService con retry logic
   - ✅ Tests unitarios (5 tests pasando)
   - ✅ Configuración con ConfigModule
5. ✅ Implementar Fase 3: Sistema de Colas (Bull)
   - ✅ Configurar Bull en AppModule
   - ✅ Definir estructura de Jobs (InboundJob, OutboundJob)
   - ✅ Configurar retry con backoff exponencial
   - ✅ Implementar job deduplication con jobId
6. ✅ Implementar Fase 4: Workers y Processors
   - ✅ Crear worker.ts (entry point sin HTTP)
   - ✅ Implementar InboundProcessor (7 tests pasando)
   - ✅ Implementar OutboundProcessor (5 tests pasando)
   - ✅ Tests unitarios para ambos processors
   - ✅ Fix linting errors en worker.ts (SIGTERM/SIGINT handlers)
   - ✅ Docker configuration para workers dedicados
7. ✅ Implementar Fase 5: Servicio de Sincronización
   - ✅ Implementar SyncService con polling strategy (@Cron)
   - ✅ Método pullFromExternal() cada minuto
   - ✅ Método pushToExternal() para encolar cambios locales
   - ✅ Integración con ChecksumService para detectar cambios
   - ✅ Tests unitarios (7 tests pasando)
8. ✅ Implementar Fase 6: Conflict Resolution
   - ✅ ConflictResolutionService implementado
   - ✅ Estrategia Last-Write-Wins (LWW) basado en updated_at
   - ✅ Optimistic locking con @VersionColumn() en entidades
   - ✅ Tests unitarios (10 tests pasando)
9. ✅ Implementar Fase 7: Checksum Service
   - ✅ ChecksumService implementado con MD5
   - ✅ Extracción de campos relevantes (excluye IDs, timestamps)
   - ✅ Soporte para TodoList, TodoItem, ExternalTodoList, ExternalTodoItem
   - ✅ Tests unitarios (11 tests pasando)
   - ✅ Integración en SyncService y Processors
10. ✅ Implementar Fase 8: Configuración y Variables de Entorno

- ✅ Archivo .env actualizado con todas las variables
- ✅ Creado .env.example como template
- ✅ TypeOrmModule migrado a usar ConfigService (consistencia con BullModule)
- ✅ Todas las configuraciones centralizadas en ConfigModule.forRoot()

11. ⏳ Implementar Fase 9: Testing
12. ⏳ Implementar Fase 10: Logging y Observabilidad
13. ⏳ Implementar Fase 11: Documentación
14. ⏳ Implementar Fase 12: Error Handling (nuevo)
15. ⏳ Testing end-to-end
16. ⏳ Documentación final
