# API de RutaMaya

Aquí se manejan las corridas de la terminal y el equipaje de los pasajeros.

## Cómo arrancar la API

Con Docker y Node.js instalados, abre una terminal en esta carpeta y ejecuta estos comandos.

```powershell
npm ci
docker compose up -d --wait
npm start
```

La API queda en `http://localhost:3001` y PostgreSQL usa el puerto `5432`. Si ese puerto está ocupado, define `DB_PORT` antes de iniciar Docker y la API.

## Cómo probar equipaje

1. Con un boleto existente, llama a `POST /api/boletos/{id}/equipaje`. Envía algo como `{"descripcion":"Maleta negra","peso":14.5}`, con el peso en kilos. Guarda el ID de la pieza y el talón que devuelve la API.
2. Usa el ID de la pieza en `PATCH /api/equipaje/{id}/estado`. Envía `{"estado":"EN_TRANSITO"}` o cambia el estado a `DESCARGADO`.
3. Para marcarla como `ENTREGADO`, envía también el talón y la fecha y hora local. Por ejemplo, `{"estado":"ENTREGADO","talon":"<tu talón>","fecha_entrega":"2027-01-15T18:30"}`.

Cada cambio queda en `historial_equipaje`. Si se cancela una corrida, el equipaje documentado de esa corrida queda pendiente de devolución.

## Si aún falta la tabla de boletos

Puedes usar corridas mientras se integra el módulo de boletos. Equipaje necesita que exista `boleto` con las columnas `id_boleto`, `id_corrida` y `estado`. En una base nueva, el script de boletos debe ir antes que `sql/90_equipaje.sql`.

Si la base ya estaba creada, instala primero boletos y luego aplica el script de equipaje una vez.

```powershell
docker compose exec -T postgres_db psql -U postgres -d rutamaya -v ON_ERROR_STOP=1 -f /docker-entrypoint-initdb.d/90_equipaje.sql
```
