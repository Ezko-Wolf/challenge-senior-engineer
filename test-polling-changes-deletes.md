# Plan de Pruebas: Polling de Cambios y Eliminaciones

**Fecha de Creación**: 28 de Octubre de 2025
**Objetivo**: Validar que el sistema de polling detecta cambios (UPDATE) en datos existentes y documentar la limitación con eliminaciones (DELETE)
**Estado**: 🔄 Pendiente de Ejecución

---

## 📋 Resumen Ejecutivo

Este plan de pruebas valida el mecanismo de polling que se ejecuta cada 60 segundos para detectar cambios en la API externa y sincronizarlos a la base de datos local.

### Alcance de las Pruebas

| Escenario | Detectado por Polling | Estado Test |
|-----------|----------------------|-------------|
| **UPDATE de lista** | ✅ Sí (checksum) | 🔄 Pendiente |
| **UPDATE de item** | ✅ Sí (checksum) | 🔄 Pendiente |
| **DELETE de lista** | ❌ **NO** (limitación conocida) | 🔄 Pendiente |
| **DELETE de item** | ❌ **NO** (limitación conocida) | 🔄 Pendiente |
| **Conflictos (UPDATE local + UPDATE externo)** | ✅ Sí (resolución LWW) | 🔄 Pendiente |

### Componentes Bajo Prueba

- **PullScheduler**: Cron que ejecuta cada 60 segundos ([pull_scheduler.service.ts](src/synchronization/scheduler/pull_scheduler.service.ts))
- **PullOrchestratorService**: Detecta cambios via checksums ([pull_orchestrator.service.ts](src/synchronization/services/pull_orchestrator.service.ts))
- **ChecksumService**: Calcula MD5 de estado de entidades ([checksum.service.ts](src/synchronization/services/checksum.service.ts))
- **InboundQueue**: Procesa jobs `UPDATE_LOCAL_LIST`, `UPDATE_LOCAL_ITEM`
- **ConflictResolutionService**: Resuelve conflictos con Last-Write-Wins ([conflict_resolution.service.ts](src/synchronization/services/conflict_resolution.service.ts))

---

## Arquitectura del Polling

```
┌──────────────────────────────────────────────────────────────┐
│ PullScheduler (Cron cada 60s)                                │
└──────────────────┬───────────────────────────────────────────┘
                   ↓
┌──────────────────────────────────────────────────────────────┐
│ PullOrchestratorService.pullFromExternal()                   │
│  1. Fetch todas las listas de API externa                    │
│  2. Para cada lista externa:                                 │
│     - Buscar mapeo en sync_mapping (por externalId)          │
│     - Calcular checksum actual de lista externa              │
│     - Comparar con checksum almacenado                       │
│     - Si difieren → Encolar UPDATE_LOCAL_LIST                │
│     - Si no existe → Encolar CREATE_LOCAL_LIST               │
│     - Si checksum igual → Skip (sin cambios)                 │
└──────────────────┬───────────────────────────────────────────┘
                   ↓
┌──────────────────────────────────────────────────────────────┐
│ Inbound Queue (sync-inbound)                                 │
└──────────────────┬───────────────────────────────────────────┘
                   ↓
┌──────────────────────────────────────────────────────────────┐
│ InboundSyncProcessor                                         │
│  - UPDATE_LOCAL_LIST: Actualiza lista en PostgreSQL local   │
│  - Detecta conflictos (local modified + external modified)   │
│  - Aplica resolución de conflictos (Last-Write-Wins)         │
│  - Actualiza sync_mapping con nuevo checksum                 │
└──────────────────────────────────────────────────────────────┘
```

### ⚠️ Limitación Conocida

**El polling NO detecta eliminaciones (DELETE)**:
- Solo procesa lo que viene en la respuesta de la API externa
- No compara contra el estado local para detectar qué falta
- Entidades eliminadas externamente permanecen en BD local
- **Solución requerida**: Webhooks (ver NOTES.md sección "Limitación Crítica")

---

## Fase 1: Preparación del Entorno

### Objetivo
Levantar el sistema y crear datos iniciales tanto en la API local como en la externa para tener estado sincronizado conocido.

### 1.1. Levantar el sistema completo

```bash
npm run docker:dev
```

**Validación esperada:**
- ✅ 6 containers corriendo: API, 2 Workers, PostgreSQL, Redis, Prism

### 1.2. Verificar que todos los servicios están activos

```bash
docker-compose -f docker-compose-v2.yml ps
```

**Salida esperada:**
```
NAME                    STATUS
todo-api-dev            Up
todo-worker-1-dev       Up
todo-worker-2-dev       Up
todo-postgres-dev       Up (healthy)
todo-redis-dev          Up (healthy)
external-api-mock       Up
```

### 1.3. Limpiar datos previos

```bash
# Limpiar base de datos
docker exec -it todo-postgres-dev psql -U postgres -d nestjs_db -c "
TRUNCATE TABLE sync_mapping CASCADE;
TRUNCATE TABLE todo_item CASCADE;
TRUNCATE TABLE todo_list CASCADE;
"

# Limpiar jobs en Redis
docker exec -it todo-redis-dev redis-cli FLUSHDB
```

### 1.4. Crear lista inicial en API local

```bash
curl -X POST http://localhost:3000/api/todolists \
  -H "Content-Type: application/json" \
  -d '{"name":"Lista Inicial - Test Polling"}'
```

**Respuesta esperada:** `201 Created`

```json
{
  "id": 1,
  "name": "Lista Inicial - Test Polling",
  "created_at": "2025-10-28T...",
  "updated_at": "2025-10-28T...",
  "deleted_at": null
}
```

### 1.5. Esperar sincronización outbound (API local → API externa)

```bash
# Esperar 5 segundos
sleep 5

# Verificar que el job se procesó
docker logs todo-worker-1-dev --tail 20 | grep "Successfully processed"
```

**Log esperado:**
```
[OutboundSyncProcessor] Successfully processed outbound job: PUSH_NEW_LIST for local TodoList ID: 1
```

### 1.6. Validar estado inicial sincronizado

```bash
# Verificar en sync_mapping
docker exec -it todo-postgres-dev psql -U postgres -d nestjs_db -c "
SELECT
  id,
  \"todoListId\",
  \"externalId\",
  \"syncStatus\",
  \"checkSync\",
  \"lastSyncedAt\"
FROM sync_mapping
ORDER BY id DESC
LIMIT 1;
"
```

**Salida esperada:**
```
 id | todoListId | externalId | syncStatus | checkSync | lastSyncedAt
----+------------+------------+------------+-----------+--------------
  1 |          1 | 1          | synced     | abc123... | 2025-10-28...
```

**Validaciones:**
- ✅ `todoListId` = 1 (lista local)
- ✅ `externalId` = "1" (lista externa en Prism)
- ✅ `syncStatus` = 'synced'
- ✅ `checkSync` tiene valor (MD5 hash del estado)
- ✅ `lastSyncedAt` es timestamp reciente

### 1.7. Verificar en API externa (Prism)

```bash
curl http://localhost:4010/todolists
```

**Respuesta esperada:**
```json
[
  {
    "id": "1",
    "source_id": "local-system-TodoList-1",
    "name": "Lista Inicial - Test Polling",
    "created_at": "2025-10-28T...",
    "updated_at": "2025-10-28T...",
    "items": []
  }
]
```

**Checklist de preparación:**
- [ ] Sistema levantado y funcionando
- [ ] BD y Redis limpios
- [ ] Lista creada localmente (ID 1)
- [ ] Lista sincronizada a API externa (externalId "1")
- [ ] sync_mapping tiene registro con checksum

**Estado de la fase:** [ ] Fase 1 completada

---

## Fase 2: Test UPDATE - Modificación de Lista Externa

### Objetivo
Validar que cuando se modifica una lista en la API externa, el polling detecta el cambio (por checksum diferente) y actualiza la BD local.

### 2.1. Guardar estado inicial para comparación

```bash
# Guardar checksum inicial
INITIAL_CHECKSUM=$(docker exec -it todo-postgres-dev psql -U postgres -d nestjs_db -t -c "
SELECT \"checkSync\" FROM sync_mapping WHERE \"todoListId\" = 1;
" | tr -d ' \n\r')

echo "Checksum inicial: $INITIAL_CHECKSUM"
```

### 2.2. Modificar lista directamente en API externa (Prism)

**⚠️ IMPORTANTE**: Prism es un mock que NO persiste datos realmente. Para simular el cambio externo, necesitamos:

**Opción A: Modificar vía API de Prism (si soporta PUT)**
```bash
curl -X PUT http://localhost:4010/todolists/1 \
  -H "Content-Type: application/json" \
  -d '{
    "id": "1",
    "source_id": "local-system-TodoList-1",
    "name": "Lista MODIFICADA Externamente",
    "items": []
  }'
```

**Opción B: Usar validationExample de Prism**
Prism puede retornar datos distintos si configuramos examples en el OpenAPI spec. Para este test, asumiremos que Prism simula el cambio.

**Nota para ejecutor del test**: Si Prism no persiste, este test valida la LÓGICA de detección de cambios, pero el cambio real no se observará. La validación importante es que SI hubiera un cambio, el sistema lo detectaría.

### 2.3. Esperar próximo ciclo de polling

```bash
# El polling corre cada 60 segundos
# Monitorear logs en tiempo real
docker logs -f todo-api-dev | grep -E "Cron triggered|Pull completed"
```

**Logs esperados (dentro de 60 segundos):**
```
[PullScheduler] Cron triggered: Starting scheduled pull
[PullOrchestratorService] Starting pull from external API
[PullOrchestratorService] Fetched 1 lists from external API
[PullOrchestratorService] External list 1 changed (checksum mismatch), enqueueing UPDATE job
[PullOrchestratorService] Pull completed successfully
```

### 2.4. Verificar que se encoló job UPDATE_LOCAL_LIST

```bash
# Ver logs de workers
docker logs todo-worker-1-dev --tail 30 | grep "UPDATE_LOCAL_LIST"
```

**Logs esperados:**
```
[InboundSyncProcessor] Processing inbound job: UPDATE_LOCAL_LIST for external ID: 1
[InboundSyncProcessor] Successfully processed inbound job: UPDATE_LOCAL_LIST
```

### 2.5. Validar actualización en BD local

```bash
docker exec -it todo-postgres-dev psql -U postgres -d nestjs_db -c "
SELECT
  id,
  name,
  updated_at
FROM todo_list
WHERE id = 1;
"
```

**Salida esperada (si Prism persistió el cambio):**
```
 id | name                         | updated_at
----+------------------------------+-------------
  1 | Lista MODIFICADA Externamente | 2025-10-28...
```

### 2.6. Validar actualización de checksum en sync_mapping

```bash
NEW_CHECKSUM=$(docker exec -it todo-postgres-dev psql -U postgres -d nestjs_db -t -c "
SELECT \"checkSync\" FROM sync_mapping WHERE \"todoListId\" = 1;
" | tr -d ' \n\r')

echo "Checksum inicial: $INITIAL_CHECKSUM"
echo "Checksum nuevo:   $NEW_CHECKSUM"

# Deben ser diferentes
if [ "$INITIAL_CHECKSUM" != "$NEW_CHECKSUM" ]; then
  echo "✅ Checksum actualizado correctamente"
else
  echo "❌ Checksum NO cambió (posible problema)"
fi
```

### 2.7. Validar que lastSyncedAt se actualizó

```bash
docker exec -it todo-postgres-dev psql -U postgres -d nestjs_db -c "
SELECT
  \"todoListId\",
  \"checkSync\",
  \"syncStatus\",
  \"lastSyncedAt\"
FROM sync_mapping
WHERE \"todoListId\" = 1;
"
```

**Validaciones:**
- ✅ `checkSync` es diferente al inicial
- ✅ `syncStatus` = 'synced'
- ✅ `lastSyncedAt` es timestamp reciente (después de la modificación)

**Checklist UPDATE:**
- [ ] Polling detectó el cambio (log "checksum mismatch")
- [ ] Se encoló job UPDATE_LOCAL_LIST
- [ ] Worker procesó el job exitosamente
- [ ] BD local tiene el nombre actualizado
- [ ] Checksum en sync_mapping cambió
- [ ] lastSyncedAt se actualizó

**Estado de la fase:** [ ] Fase 2 completada

---

## Fase 3: Test DELETE - Eliminación Externa (LIMITACIÓN)

### Objetivo
**Documentar que el sistema NO detecta eliminaciones** realizadas en la API externa.

### 3.1. Contexto del problema

El método `PullOrchestratorService.pullFromExternal()` solo procesa las listas que vienen en la respuesta de `externalApiService.getAllTodoLists()`. Si una lista fue eliminada externamente, simplemente NO aparecerá en la respuesta, pero el polling nunca compara contra el estado local para detectar qué falta.

**Código actual (simplificado):**
```typescript
async pullFromExternal(): Promise<void> {
  const externalLists = await this.externalApiService.getAllTodoLists();

  for (const externalList of externalLists) {
    await this.processExternalList(externalList); // Solo procesa lo que viene
  }
  // ❌ NO hace: "buscar listas locales que NO están en externalLists"
}
```

### 3.2. Simular eliminación externa

**⚠️ NOTA**: Prism no persiste datos reales, así que este test es conceptual. En un sistema real:

```bash
# Eliminar lista en API externa
curl -X DELETE http://localhost:4010/todolists/1
```

**Comportamiento esperado del sistema (bug conocido):**
- La lista se elimina en la API externa
- El polling continúa ejecutándose cada 60 segundos
- El polling NO detecta que la lista desapareció
- La lista sigue existiendo en BD local
- sync_mapping sigue teniendo el registro

### 3.3. Esperar ciclo de polling

```bash
# Esperar 60 segundos
sleep 60

# Ver logs de polling
docker logs todo-api-dev --tail 20 | grep "Pull completed"
```

**Logs esperados:**
```
[PullOrchestratorService] Fetched 0 lists from external API  ← Sin listas
[PullOrchestratorService] Pull completed successfully
```

**Nota**: El log dice "0 lists" pero NO dice "List 1 was deleted" porque no hay lógica para detectarlo.

### 3.4. Validar que lista local NO se eliminó

```bash
docker exec -it todo-postgres-dev psql -U postgres -d nestjs_db -c "
SELECT COUNT(*) as local_lists FROM todo_list WHERE deleted_at IS NULL;
"
```

**Salida esperada:**
```
 local_lists
-------------
           1  ← Lista sigue existiendo localmente
```

### 3.5. Validar que sync_mapping NO se actualizó

```bash
docker exec -it todo-postgres-dev psql -U postgres -d nestjs_db -c "
SELECT COUNT(*) as mappings FROM sync_mapping WHERE \"todoListId\" = 1;
"
```

**Salida esperada:**
```
 mappings
----------
        1  ← Mapeo sigue existiendo
```

### 3.6. Documentación de la limitación

**Comportamiento observado:**
- ✅ Lista eliminada en API externa
- ❌ Polling NO detectó la eliminación
- ❌ Lista sigue en BD local
- ❌ sync_mapping sigue con el registro

**Razón técnica:**
El algoritmo de polling solo itera sobre `externalLists` retornadas por la API. No compara contra el conjunto completo de registros en `sync_mapping` para encontrar cuáles ya no existen.

**Impacto:**
- Inconsistencia entre sistemas (local tiene datos que externo no tiene)
- Sin intervención manual, la lista "huérfana" nunca se eliminará

**Solución propuesta:**
Ver sección en NOTES.md - Requiere webhooks `todolist.deleted` para notificación en tiempo real.

**Checklist DELETE:**
- [ ] Lista eliminada en API externa (simulado)
- [ ] Polling ejecutado (60 segundos después)
- [ ] Lista LOCAL NO se eliminó (limitación confirmada)
- [ ] sync_mapping NO se actualizó (limitación confirmada)
- [ ] Comportamiento documentado

**Estado de la fase:** [ ] Fase 3 completada

---

## Fase 4: Test UPDATE con Conflicto

### Objetivo
Validar que cuando la misma lista se modifica localmente Y externamente (después del último sync), el sistema detecta el conflicto y aplica la resolución Last-Write-Wins.

### 4.1. Crear nueva lista para test de conflicto

```bash
curl -X POST http://localhost:3000/api/todolists \
  -H "Content-Type: application/json" \
  -d '{"name":"Lista para Test Conflicto"}'
```

**Respuesta esperada:** `201 Created` con `id: 2`

### 4.2. Esperar sincronización outbound

```bash
sleep 5
docker logs todo-worker-1-dev --tail 10 | grep "PUSH_NEW_LIST"
```

### 4.3. Guardar timestamp de último sync

```bash
LAST_SYNC=$(docker exec -it todo-postgres-dev psql -U postgres -d nestjs_db -t -c "
SELECT \"lastSyncedAt\" FROM sync_mapping WHERE \"todoListId\" = 2;
" | tr -d ' \n\r')

echo "Último sync: $LAST_SYNC"
```

### 4.4. Modificar lista LOCALMENTE

```bash
curl -X PUT http://localhost:3000/api/todolists/2 \
  -H "Content-Type: application/json" \
  -d '{"name":"Modificación LOCAL"}'
```

**Respuesta esperada:** `200 OK`

**Timestamp local:** Será más reciente que `$LAST_SYNC`

### 4.5. Simular modificación EXTERNA (después del último sync)

**⚠️ NOTA**: En un test real con API externa persistente, modificaríamos vía:
```bash
curl -X PUT http://localhost:4010/todolists/2 \
  -H "Content-Type: application/json" \
  -d '{
    "id": "2",
    "name": "Modificación EXTERNA",
    "updated_at": "2025-10-28T23:00:00Z"  ← Timestamp más nuevo que local
  }'
```

### 4.6. Esperar polling (60 segundos)

```bash
docker logs -f todo-api-dev | grep "Cron triggered"
```

### 4.7. Verificar detección de conflicto en logs

```bash
docker logs todo-worker-1-dev --tail 50 | grep -E "conflict|Conflict"
```

**Logs esperados:**
```
[InboundSyncProcessor] Processing inbound job: UPDATE_LOCAL_LIST for external ID: 2
[ConflictResolutionService] Conflict detected: local and external both modified after last sync
[ConflictResolutionService] Resolving conflict with Last-Write-Wins strategy
[ConflictResolutionService] External updated_at: 2025-10-28T23:00:00Z
[ConflictResolutionService] Local updated_at: 2025-10-28T22:55:00Z
[ConflictResolutionService] Resolution: use_external (external is newer)
[InboundSyncProcessor] Applied external changes to local TodoList ID: 2
```

### 4.8. Validar que ganó la versión más reciente

```bash
docker exec -it todo-postgres-dev psql -U postgres -d nestjs_db -c "
SELECT
  id,
  name,
  updated_at
FROM todo_list
WHERE id = 2;
"
```

**Salida esperada (si externa era más nueva):**
```
 id | name                  | updated_at
----+-----------------------+-------------
  2 | Modificación EXTERNA  | 2025-10-28 23:00:00
```

### 4.9. Validar estrategias de resolución de conflicto

**Casos posibles:**

| Escenario | external.updated_at | local.updated_at | Ganador | Acción |
|-----------|---------------------|------------------|---------|--------|
| Externa más nueva | 23:00:00 | 22:55:00 | Externa | Sobrescribe local |
| Local más nueva | 22:50:00 | 22:55:00 | Local | Mantiene local, actualiza checksum |
| Timestamps iguales | 23:00:00 | 23:00:00 | Externa | Default: usa externa |
| Timestamp inválido | "invalid" | 23:00:00 | Manual review | Marca como 'conflict' en sync_mapping |

### 4.10. Validar estado de sync_mapping después de conflicto

```bash
docker exec -it todo-postgres-dev psql -U postgres -d nestjs_db -c "
SELECT
  \"todoListId\",
  \"syncStatus\",
  \"errorMessage\",
  \"lastSyncedAt\"
FROM sync_mapping
WHERE \"todoListId\" = 2;
"
```

**Validaciones según resolución:**

**Si se aplicó `use_external`:**
- ✅ `syncStatus` = 'synced'
- ✅ `errorMessage` = NULL
- ✅ `lastSyncedAt` actualizado

**Si se aplicó `keep_local`:**
- ✅ `syncStatus` = 'synced'
- ✅ `errorMessage` = NULL
- ✅ `lastSyncedAt` actualizado (aunque no se modificó la lista)

**Si se requirió `manual_review`:**
- ⚠️ `syncStatus` = 'conflict'
- ⚠️ `errorMessage` = "Conflict requires manual review"
- ✅ `lastSyncedAt` actualizado

**Checklist de conflicto:**
- [ ] Lista modificada localmente
- [ ] Lista modificada externamente (simulado)
- [ ] Polling detectó el cambio
- [ ] Sistema detectó conflicto (ambos modificados después de último sync)
- [ ] ConflictResolutionService ejecutado
- [ ] Estrategia Last-Write-Wins aplicada correctamente
- [ ] BD local refleja la versión ganadora
- [ ] sync_mapping actualizado con estado correcto

**Estado de la fase:** [ ] Fase 4 completada

---

## Fase 5: Test UPDATE de Items (Cambios Anidados)

### Objetivo
Validar que cambios en items dentro de una lista se detectan correctamente por el checksum de la lista (que incluye items).

### 5.1. Crear lista con items

```bash
# Crear lista
LIST_RESPONSE=$(curl -s -X POST http://localhost:3000/api/todolists \
  -H "Content-Type: application/json" \
  -d '{"name":"Lista con Items"}')

LIST_ID=$(echo $LIST_RESPONSE | grep -o '"id":[0-9]*' | grep -o '[0-9]*')
echo "Lista creada con ID: $LIST_ID"

# Esperar sincronización
sleep 5

# Crear item en la lista
curl -X POST http://localhost:3000/api/todolists/$LIST_ID/todoitems \
  -H "Content-Type: application/json" \
  -d '{"title":"Item Original","description":"Descripción original","done":false}'

# Esperar sincronización
sleep 5
```

### 5.2. Guardar checksum inicial de la lista

```bash
CHECKSUM_WITH_ITEMS=$(docker exec -it todo-postgres-dev psql -U postgres -d nestjs_db -t -c "
SELECT \"checkSync\" FROM sync_mapping WHERE \"todoListId\" = $LIST_ID;
" | tr -d ' \n\r')

echo "Checksum con items: $CHECKSUM_WITH_ITEMS"
```

**Nota**: El checksum de una lista incluye el estado de TODOS sus items, por eso un cambio en un item cambia el checksum de la lista.

### 5.3. Simular modificación de item en API externa

**En un sistema real:**
```bash
# Modificar item externamente
curl -X PUT http://localhost:4010/todolists/{externalListId}/items/{itemId} \
  -H "Content-Type: application/json" \
  -d '{
    "description": "Descripción MODIFICADA externamente",
    "completed": true
  }'
```

### 5.4. Esperar polling y verificar detección

```bash
# Esperar 60 segundos para polling
sleep 60

# Ver logs
docker logs todo-api-dev --tail 30 | grep "checksum mismatch"
```

**Logs esperados:**
```
[PullOrchestratorService] External list {externalId} changed (checksum mismatch), enqueueing UPDATE job
```

### 5.5. Verificar que checksum de lista cambió

```bash
NEW_CHECKSUM_WITH_ITEMS=$(docker exec -it todo-postgres-dev psql -U postgres -d nestjs_db -t -c "
SELECT \"checkSync\" FROM sync_mapping WHERE \"todoListId\" = $LIST_ID;
" | tr -d ' \n\r')

echo "Checksum original: $CHECKSUM_WITH_ITEMS"
echo "Checksum nuevo:    $NEW_CHECKSUM_WITH_ITEMS"

if [ "$CHECKSUM_WITH_ITEMS" != "$NEW_CHECKSUM_WITH_ITEMS" ]; then
  echo "✅ Checksum de lista cambió (detectó cambio en item)"
else
  echo "❌ Checksum NO cambió"
fi
```

### 5.6. Validar que item se actualizó localmente

```bash
docker exec -it todo-postgres-dev psql -U postgres -d nestjs_db -c "
SELECT
  id,
  title,
  description,
  done,
  \"todoListId\"
FROM todo_item
WHERE \"todoListId\" = $LIST_ID;
"
```

**Salida esperada (si Prism persistió cambio):**
```
 id | title          | description                      | done | todoListId
----+----------------+----------------------------------+------+------------
  1 | Item Original  | Descripción MODIFICADA externamente | t    | {LIST_ID}
```

**Checklist de items:**
- [ ] Lista creada con item
- [ ] Checksum inicial incluye estado del item
- [ ] Item modificado externamente (simulado)
- [ ] Polling detectó cambio en checksum de lista
- [ ] Job UPDATE_LOCAL_LIST encolado
- [ ] Item local actualizado correctamente
- [ ] Checksum de lista actualizado

**Estado de la fase:** [ ] Fase 5 completada

---

## Fase 6: Validaciones Finales

### Objetivo
Verificar integridad global del sistema después de todas las pruebas.

### 6.1. Verificar estado de sync_mapping

```bash
docker exec -it todo-postgres-dev psql -U postgres -d nestjs_db -c "
SELECT
  CASE
    WHEN \"todoListId\" IS NOT NULL THEN 'TodoList'
    WHEN \"todoItemId\" IS NOT NULL THEN 'TodoItem'
    ELSE 'Unknown'
  END as entity_type,
  \"syncStatus\",
  COUNT(*) as count
FROM sync_mapping
GROUP BY
  CASE
    WHEN \"todoListId\" IS NOT NULL THEN 'TodoList'
    WHEN \"todoItemId\" IS NOT NULL THEN 'TodoItem'
    ELSE 'Unknown'
  END,
  \"syncStatus\"
ORDER BY entity_type, \"syncStatus\";
"
```

**Distribución esperada:**
```
 entity_type | syncStatus | count
-------------+------------+-------
 TodoItem    | synced     | 1
 TodoList    | synced     | 2-3
 TodoList    | conflict   | 0-1  (si hubo conflict en Fase 4)
```

### 6.2. Verificar que no hay registros con errores sin resolver

```bash
docker exec -it todo-postgres-dev psql -U postgres -d nestjs_db -c "
SELECT
  id,
  \"todoListId\",
  \"todoItemId\",
  \"syncStatus\",
  \"errorMessage\"
FROM sync_mapping
WHERE \"syncStatus\" = 'error';
"
```

**Resultado esperado:** `(0 rows)` - No debería haber errores en estas pruebas

### 6.3. Verificar consistencia de checksums

```bash
docker exec -it todo-postgres-dev psql -U postgres -d nestjs_db -c "
SELECT
  \"todoListId\",
  \"checkSync\" IS NOT NULL as has_checksum,
  \"syncStatus\"
FROM sync_mapping
WHERE \"todoListId\" IS NOT NULL;
"
```

**Validación:**
- ✅ Todos los registros con `syncStatus='synced'` deben tener checksum
- ✅ Registros con `syncStatus='conflict'` pueden tener checksum

### 6.4. Verificar timestamps de lastSyncedAt

```bash
docker exec -it todo-postgres-dev psql -U postgres -d nestjs_db -c "
SELECT
  \"todoListId\",
  \"lastSyncedAt\",
  \"updated_at\",
  AGE(\"updated_at\", \"lastSyncedAt\") as time_since_sync
FROM sync_mapping
WHERE \"todoListId\" IS NOT NULL
ORDER BY \"updated_at\" DESC;
"
```

**Validación:**
- ✅ `lastSyncedAt` debe ser reciente (últimos 5-10 minutos)
- ✅ `time_since_sync` debe ser pequeño (segundos o minutos, no horas)

### 6.5. Verificar integridad referencial

```bash
docker exec -it todo-postgres-dev psql -U postgres -d nestjs_db -c "
-- Verificar que todos los sync_mappings apuntan a entidades existentes
SELECT
  (SELECT COUNT(*) FROM sync_mapping WHERE \"todoListId\" IS NOT NULL) as mapped_lists,
  (SELECT COUNT(*) FROM todo_list WHERE deleted_at IS NULL) as existing_lists,
  CASE
    WHEN (SELECT COUNT(*) FROM sync_mapping WHERE \"todoListId\" IS NOT NULL) =
         (SELECT COUNT(*) FROM todo_list WHERE deleted_at IS NULL)
    THEN '✅ Consistente'
    ELSE '❌ Inconsistente'
  END as consistency;
"
```

**Nota**: Puede haber inconsistencia legítima si la Fase 3 (DELETE) dejó una lista local sin eliminar.

### 6.6. Logs de polling - Resumen de actividad

```bash
docker logs todo-api-dev | grep -E "Cron triggered|Pull completed|changed" | tail -20
```

**Patrón esperado:**
```
[PullScheduler] Cron triggered: Starting scheduled pull
[PullOrchestratorService] External list X changed (checksum mismatch), enqueueing UPDATE job
[PullOrchestratorService] Pull completed successfully
[PullScheduler] Cron triggered: Starting scheduled pull  ← 60 segundos después
[PullOrchestratorService] Pull completed successfully      ← Sin cambios
```

**Checklist final:**
- [ ] sync_mapping tiene registros para todas las entidades sincronizadas
- [ ] No hay registros con `syncStatus='error'` sin resolver
- [ ] Todos los registros 'synced' tienen checksum
- [ ] Timestamps de lastSyncedAt son recientes
- [ ] Polling ejecutándose cada 60 segundos consistentemente
- [ ] No hay errores en logs de API o workers

**Estado de la fase:** [ ] Fase 6 completada

---

## 📊 Checklist Global de Validación

### Detección de Cambios (UPDATE)
- [ ] **Cambio en lista detectado**: Checksum diferente → job UPDATE_LOCAL_LIST
- [ ] **Cambio en item detectado**: Checksum de lista diferente → UPDATE_LOCAL_LIST
- [ ] **Sin cambios**: Checksum igual → skip processing (optimización)
- [ ] **Checksum actualizado**: sync_mapping refleja nuevo estado
- [ ] **lastSyncedAt actualizado**: Timestamp refle ja último polling exitoso

### Resolución de Conflictos
- [ ] **Conflicto detectado**: Ambos (local y externo) modificados después de último sync
- [ ] **Last-Write-Wins funciona**: Gana la versión con updated_at más reciente
- [ ] **Caso use_external**: Local sobrescrito correctamente
- [ ] **Caso keep_local**: Local mantenido, checksum actualizado
- [ ] **Caso manual_review**: Marcado como 'conflict' en sync_mapping

### Limitación de Eliminaciones (DELETE)
- [ ] **DELETE no detectado**: Lista eliminada externamente sigue en BD local
- [ ] **Comportamiento documentado**: Limitación conocida en NOTES.md
- [ ] **Solución propuesta**: Webhooks requeridos para DELETE

### Integridad del Sistema
- [ ] **Polling no crashea**: Continúa ejecutándose cada 60s
- [ ] **Workers procesan jobs**: Inbound queue funcional
- [ ] **sync_mapping consistente**: Checksums y timestamps actualizados
- [ ] **Logs informativos**: Cambios y conflictos visibles en logs

---

## 🚨 Limitaciones Conocidas

### 1. Detección de Eliminaciones
**Problema**: El polling NO detecta cuando una entidad es eliminada en la API externa.

**Razón técnica**: El método `pullFromExternal()` solo procesa lo que viene en la respuesta. No compara contra el estado local para detectar qué falta.

**Impacto**: Datos eliminados externamente permanecen en BD local indefinidamente.

**Solución**: Ver NOTES.md sección "Limitación Crítica: Detección de Eliminaciones en Polling" - Requiere implementación de webhooks.

### 2. Prism No Persiste Datos
**Problema**: El mock de Prism no guarda cambios realmente.

**Impacto**: Los tests de UPDATE y DELETE son conceptuales. Validan la lógica, pero no se observa el flujo end-to-end real.

**Solución**: En producción, usar API externa real o mock persistente (ej: json-server).

### 3. Latencia de Polling
**Problema**: Cambios externos tardan hasta 60 segundos en detectarse.

**Impacto**: Sistema no es real-time.

**Solución**: Reducir intervalo de polling (no recomendado para escala) o implementar webhooks.

---

## 📚 Referencias

- **Código de polling**: [pull_orchestrator.service.ts](src/synchronization/services/pull_orchestrator.service.ts)
- **Detección de cambios**: [checksum.service.ts](src/synchronization/services/checksum.service.ts)
- **Resolución de conflictos**: [conflict_resolution.service.ts](src/synchronization/services/conflict_resolution.service.ts)
- **Procesamiento inbound**: [inbound_sync.processor.ts](src/synchronization/processors/inbound_sync.processor.ts)
- **Tests unitarios**: [inbound_sync.processor.spec.ts](src/synchronization/tests/inbound_sync.processor.spec.ts)
- **Notas de arquitectura**: [NOTES.md](NOTES.md)

---

## 📝 Espacio para Resultados de Ejecución

### Fecha de Ejecución: _________________

### Resultados por Fase

**Fase 1 - Preparación:**
- Estado inicial sincronizado: ☐ Sí ☐ No
- Observaciones: ___________________________________________

**Fase 2 - UPDATE de Lista:**
- Cambio detectado por polling: ☐ Sí ☐ No
- BD local actualizada: ☐ Sí ☐ No
- Checksum actualizado: ☐ Sí ☐ No
- Observaciones: ___________________________________________

**Fase 3 - DELETE de Lista (Limitación):**
- Eliminación NO detectada (esperado): ☐ Confirmado
- Lista sigue en BD local: ☐ Confirmado
- Observaciones: ___________________________________________

**Fase 4 - Conflicto:**
- Conflicto detectado: ☐ Sí ☐ No
- Estrategia aplicada: ☐ use_external ☐ keep_local ☐ manual_review
- Resultado correcto: ☐ Sí ☐ No
- Observaciones: ___________________________________________

**Fase 5 - UPDATE de Item:**
- Cambio en item detectó cambio en lista: ☐ Sí ☐ No
- Item actualizado localmente: ☐ Sí ☐ No
- Observaciones: ___________________________________________

**Fase 6 - Validaciones Finales:**
- sync_mapping consistente: ☐ Sí ☐ No
- Polling sin errores: ☐ Sí ☐ No
- Observaciones: ___________________________________________

### Problemas Encontrados

1. ___________________________________________
2. ___________________________________________
3. ___________________________________________

### Conclusiones

___________________________________________
___________________________________________
___________________________________________
