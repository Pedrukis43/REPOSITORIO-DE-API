# API de RutaMaya

Aquí se manejan las corridas de la terminal, los boletos, el equipaje y las asignaciones de conductores y andenes.

## Cómo arrancar la API

Con Docker y Node.js instalados, abre una terminal en esta carpeta y ejecuta estos comandos.

```powershell
npm ci
docker compose up -d --wait
npm start
```

La API queda en `http://localhost:3001` y PostgreSQL usa el puerto `5432`. Si ese puerto está ocupado, define `DB_PORT` antes de iniciar Docker y la API.

`sql/seed.sql` carga las terminales, rutas con escalas, autobuses, conductores con licencias y andenes cuando Docker crea la base.

## Cómo probar conductores y andenes

Programa una corrida con la ruta `1` y usa el ID que devuelve la API. En una base nueva, el conductor `1` tiene licencia vigente para los ejemplos de 2027, el `4` tiene licencia vencida y el andén `1` está en Mérida, la primera escala de esa ruta.

- `POST /api/corridas/{id}/asignar-conductor` recibe, por ejemplo, `{"id_conductor":1,"rol":"TITULAR"}`. El otro rol es `RELEVO`.
- `POST /api/corridas/{id}/asignar-anden` recibe, por ejemplo, `{"id_anden":1,"orden_escala":1,"hora_inicio_prog":"2027-01-15T07:30","hora_fin_prog":"2027-01-15T08:00"}`. Usa la hora local de la terminal.

Los formularios están en **Conductores y andenes**. PostgreSQL comprueba la licencia, los traslapes, las ocho horas de descanso y el cupo simultáneo del andén. Al cancelar una corrida, sus recursos se liberan.

## Cómo probar equipaje

1. Con un boleto existente, llama a `POST /api/boletos/{id}/equipaje`. Envía algo como `{"descripcion":"Maleta negra","peso":14.5}`, con el peso en kilos. Guarda el ID de la pieza y el talón que devuelve la API.
2. Usa el ID de la pieza en `PATCH /api/equipaje/{id}/estado`. Envía `{"estado":"EN_TRANSITO"}` o cambia el estado a `DESCARGADO`.
3. Para marcarla como `ENTREGADO`, envía también el talón y la fecha y hora local. Por ejemplo, `{"estado":"ENTREGADO","talon":"<tu talón>","fecha_entrega":"2027-01-15T18:30"}`.

Cada cambio queda en `historial_equipaje`. Si se cancela una corrida, el equipaje documentado de esa corrida queda pendiente de devolución.

## Actualizar una base que ya existía

Docker carga los scripts automáticamente al crear el volumen. Si tu base ya funcionaba y aún le faltan conductores y andenes, ejecuta estos archivos una vez sobre el contenedor existente.

```powershell
docker compose exec -T postgres_db psql -U postgres -d rutamaya -v ON_ERROR_STOP=1 `
  -f /docker-entrypoint-initdb.d/02_tablas_operacion.sql `
  -f /docker-entrypoint-initdb.d/40_triggers_operacion.sql `
  -f /docker-entrypoint-initdb.d/seed.sql
```

Si la base es anterior a Boletos y Equipaje, aplica `10_boletos.sql`, `30_trigger_boletos.sql` y `90_equipaje.sql` en ese orden.

```powershell
docker compose exec -T postgres_db psql -U postgres -d rutamaya -v ON_ERROR_STOP=1 `
  -f /docker-entrypoint-initdb.d/10_boletos.sql `
  -f /docker-entrypoint-initdb.d/30_trigger_boletos.sql `
  -f /docker-entrypoint-initdb.d/90_equipaje.sql
```
