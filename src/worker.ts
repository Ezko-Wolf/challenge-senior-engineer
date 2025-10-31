import { NestFactory } from '@nestjs/core';
import { WorkerAppModule } from './worker_app.module';
import { Logger } from '@nestjs/common';

async function bootstrap() {
  const logger = new Logger('Worker');
  const app = await NestFactory.createApplicationContext(WorkerAppModule);

  const workerName = process.env.WORKER_NAME || 'worker';
  const nodeEnv = process.env.NODE_ENV || 'development';

  logger.log(`🔧 Worker [${workerName}] iniciado en modo: ${nodeEnv}`);
  logger.log(`📦 Redis: ${process.env.REDIS_HOST}:${process.env.REDIS_PORT}`);
  logger.log('🎯 Escuchando colas: INBOUND, OUTBOUND');
  logger.log('✅ Worker listo para procesar trabajos');

  process.on('SIGTERM', () => {
    void (async () => {
      await app.close();
      logger.log(`👋 Worker ${workerName} cerrado correctamente}`);
      process.exit(0);
    })();
  });

  process.on('SIGINT', () => {
    void (async () => {
      await app.close();
      logger.log(`👋 Worker ${workerName} cerrado correctamente}`);
      process.exit(0);
    })();
  });
}

void bootstrap();
