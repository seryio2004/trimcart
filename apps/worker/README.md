# TrimCart Public Proxy (Cloudflare Workers)

Proxy ligero sin servidor para que cualquier usuario de la extensión TrimCart tenga búsqueda real en **AliExpress Open Platform** sin exponer claves ni superar cuotas en picos virales.

## Qué incluye
- Firma **HMAC-SHA256** con Web Crypto contra `https://api-sg.aliexpress.com/sync`.
- **Caché compartida de 4 horas** (`caches.default`) por consulta normalizada.
- **Rate-limit por IP** (20 consultas/min) y **tope diario suave** (`DAILY_LIMIT`, por defecto 4.000/día UTC).
- **CORS estricto** (extensiones Chrome + `localhost` + tu dominio en `ALLOWED_ORIGIN`).

## Despliegue en 3 comandos

```bash
cd apps/worker
npx wrangler login
npx wrangler secret put ALIEXPRESS_APP_KEY
npx wrangler secret put ALIEXPRESS_APP_SECRET
npx wrangler deploy
```

Comprueba el despliegue:
```bash
curl -s https://trimcart-proxy.<tu-subdominio>.workers.dev/health
```
