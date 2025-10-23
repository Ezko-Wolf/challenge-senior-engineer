# Workers Architecture - Quick Start Guide

## Resumen de la Arquitectura

Este proyecto implementa una **arquitectura de workers dedicados** para garantizar el procesamiento confiable de tareas asíncronas:

```
┌─────────────────────────────────────────┐
│ API Container                           │
│ • Solo HTTP (Puerto 3000)               │
│ • Controllers y Services                │
│ • NO ejecuta processors                 │
└────────────┬────────────────────────────┘
             │
             │ Encola trabajos
             ▼
┌─────────────────────────────────────────┐
│ Redis Queue (Bull)                      │
│ • Inbound Queue (External → Local)      │
│ • Outbound Queue (Local → External)     │
└────────────┬────────────────────────────┘
             │
             │ Distribuye trabajos
             ├────────────┬────────────┐
             ▼            ▼            ▼
      ┌──────────┐ ┌──────────┐ ┌──────────┐
      │ Worker 1 │ │ Worker 2 │ │ Worker N │
      │ • Procesa│ │ • Procesa│ │ • Procesa│
      │ • Ambas  │ │ • Ambas  │ │ • Ambas  │
      │   colas  │ │   colas  │ │   colas  │
      └──────────┘ └──────────┘ └──────────┘
```

## Archivos Creados

### Entry Points
- **`src/main.ts`**: API HTTP (Puerto 3000)
- **`src/worker.ts`**: Worker sin HTTP server ✨ NUEVO

### Docker
- **`Dockerfile`**: Build optimizado para producción (Alpine, multi-stage)
- **`Dockerfile.dev`**: Devcontainer de Microsoft para desarrollo
- **`docker-compose-v2.yml`**: Desarrollo con hot reload (API + 2 workers)
- **`docker-compose.prod.yml`**: Producción optimizada (API + 2 workers) ✨ NUEVO

### Configuración
- **`nest-cli.json`**: Configurado para compilar `worker.ts`
- **`.dockerignore`**: Optimiza builds de Docker ✨ NUEVO
- **`.env.prod.example`**: Template para producción ✨ NUEVO

## Comandos Rápidos

### Desarrollo

```bash
# Levantar todo (recomendado)
npm run docker:dev

# Ver logs
npm run docker:dev:logs              # Todos
npm run docker:dev:logs:api          # Solo API
npm run docker:dev:logs:workers      # Solo workers

# Detener
npm run docker:dev:down
```

### Producción

```bash
# Levantar
npm run docker:prod

# Escalar workers
docker-compose -f docker-compose.prod.yml up -d --scale worker=5

# Monitorear
npm run docker:prod:logs:workers
npm run docker:prod:ps

# Detener
npm run docker:prod:down
```

### Local (Sin Docker)

```bash
# Terminal 1: Infraestructura
docker-compose -f docker-compose-v2.yml up postgres redis prism

# Terminal 2: API
npm install
npm run start:dev

# Terminal 3: Worker
npm run start:worker:dev
```

## Ventajas de esta Arquitectura

### ✅ Separación de Responsabilidades
- API responde rápido (<50ms) sin bloqueos
- Workers dedicados al procesamiento pesado
- Logs separados por servicio

### ✅ Escalabilidad Independiente
```bash
# Más tráfico HTTP → Escalar API
docker-compose -f docker-compose.prod.yml up --scale api=3 -d

# Más trabajos en cola → Escalar Workers
docker-compose -f docker-compose.prod.yml up --scale worker=10 -d
```

### ✅ Resiliencia
- Si Worker-1 crashea → Docker lo reinicia automáticamente
- Si Worker-1 está reiniciando → Worker-2 sigue procesando
- Auto-restart configurado con `restart: always`

### ✅ Desarrollo = Producción
- Misma arquitectura en ambos ambientes
- Sin sorpresas al desplegar
- Hot reload en desarrollo

## Verificar que Funciona

### 1. Crear una Lista (Trigger Outbound Job)

```bash
curl -X POST http://localhost:3000/api/todolists \
  -H "Content-Type: application/json" \
  -d '{"name": "Mi Lista de Prueba"}'
```

### 2. Ver Logs de Workers

```bash
npm run docker:dev:logs:workers
```

**Esperado:**
```
Worker [worker-1] - 🔧 Worker [worker-1] iniciado en modo: development
Worker [worker-1] - 📦 Redis: redis:6379
Worker [worker-1] - 🗄️  Database: postgres:5432/nestjs_db
Worker [worker-1] - 🎯 Escuchando colas: INBOUND, OUTBOUND
Worker [worker-1] - Processing outbound job: PUSH_NEW_LIST for local TodoList ID: 1
```

### 3. Verificar en API Externa (Prism)

```bash
curl http://localhost:4010/todolists
```

Deberías ver la lista creada con `source_id: "dev-instance-1-list-1"`

## Troubleshooting

### Workers no procesan trabajos

```bash
# Verificar Redis
docker-compose -f docker-compose-v2.yml logs redis

# Verificar workers están corriendo
docker ps | grep worker

# Reiniciar workers
docker-compose -f docker-compose-v2.yml restart worker-1 worker-2
```

### Port conflicts

Si los puertos están en uso:
- **3000** (API): Cambiar en docker-compose
- **5432** (PostgreSQL): Cambiar en docker-compose
- **6379** (Redis): Cambiar en docker-compose
- **4010** (Prism): Cambiar en docker-compose

### Reset completo

```bash
# Detener y eliminar todo (incluyendo volúmenes)
docker-compose -f docker-compose-v2.yml down -v

# Levantar fresh
npm run docker:dev
```

## Escalado Avanzado

### Concurrencia por Worker (Futuro)

Actualmente cada worker procesa **1 job a la vez**.

Para procesar **múltiples jobs simultáneamente**:

```typescript
// src/sync/processors/inbound.processor.ts
@Process({ concurrency: 5 })  // ← 5 jobs en paralelo
async handleInboundJob(job: Job<InboundJob>): Promise<void> {
  // ...
}
```

**Capacidad total:**
```
2 workers × 5 concurrency = 10 jobs simultáneos
```

### Escalar Dinámicamente

```bash
# Aumentar workers en caliente (sin downtime)
docker-compose -f docker-compose.prod.yml up -d --scale worker=10

# Reducir workers
docker-compose -f docker-compose.prod.yml up -d --scale worker=2
```

## Monitoreo

### Ver Estado de Colas

```bash
# Health endpoint (implementar si no existe)
curl http://localhost:3000/health

# Respuesta esperada:
{
  "queues": {
    "inbound": { "active": 2, "waiting": 5, "completed": 150, "failed": 3 },
    "outbound": { "active": 1, "waiting": 2, "completed": 200, "failed": 1 }
  }
}
```

### Logs Estructurados

```
[API]      [2024-01-20 10:00:00] POST /api/todolists 201 - 45ms
[Worker-1] [2024-01-20 10:00:01] Processing outbound job: PUSH_NEW_LIST
[Worker-2] [2024-01-20 10:00:01] Processing inbound job: CREATE_LOCAL_LIST
```

### Filtrar Logs

```bash
# Solo errores
docker-compose -f docker-compose-v2.yml logs worker-1 | grep ERROR

# Solo jobs procesados
docker-compose -f docker-compose-v2.yml logs worker-1 | grep "Processing"
```

## Comparación: PM2 vs systemd vs Docker

| Gestor | Uso | Necesario para este proyecto |
|--------|-----|------------------------------|
| **Docker** | ✅ Usado en este proyecto | ✅ Sí |
| **PM2** | VPS sin Docker | ❌ No (Docker hace auto-restart) |
| **systemd** | Linux bare metal | ❌ No (Docker gestiona servicios) |

**Decisión:** Solo Docker
- Funciona en Windows, Mac, Linux, Cloud
- Auto-restart incluido
- Ambiente consistente
- Sin dependencias adicionales

## Recursos

- **Documentación completa**: [NOTES.md](./NOTES.md) - Sección "Architecture: Workers Dedicados"
- **Challenge description**: [README.md](./README.md)
- **Design decisions**: [NOTES.md](./NOTES.md)

## Siguientes Pasos

1. ✅ **Implementado**: Workers dedicados con Docker
2. 🔄 **Próximo**: Agregar concurrencia por worker si se necesita más throughput
3. 🔄 **Futuro**: Métricas y observabilidad (Prometheus, Grafana)
4. 🔄 **Futuro**: Implementar healthcheck endpoint con estado de colas

---

**¿Preguntas?** Revisa [NOTES.md](./NOTES.md) para documentación detallada de decisiones de diseño.
