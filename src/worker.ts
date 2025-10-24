import { NestFactory } from '@nestjs/core';
import { WorkerAppModule } from './worker-app.module';
import { Logger } from '@nestjs/common';

async function bootstrap() {
  const logger = new Logger('Worker');

  // Crear contexto de aplicación sin HTTP server
  // Usa WorkerAppModule que incluye SyncSchedulerModule para cron jobs
  const app = await NestFactory.createApplicationContext(WorkerAppModule);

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
