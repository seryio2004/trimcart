# ADR-0003 — Servidor local de APIs (`apps/api`)

- Fecha: 2026-11-25 · Estado: aceptada (decisión del usuario, 2026-11-25)
- Contexto: la especificación (§5.1) pedía evitar un servidor propio hasta confirmar viabilidad. El usuario autoriza un
  servidor pequeño para la demo. Además, discovery (W1-disc) concluye que eBay Browse API necesita un `Client Secret` que
  no puede ir dentro de la extensión: hará falta un proxy en cualquier caso.
- Decisión: `apps/api`, Node `http` sin framework, ejecutado con `tsx`. Escucha **solo en 127.0.0.1** (puerto 8787).
  Usa `@cp/core` para matching y optimizer. Endpoints: `GET /health`, `GET /api/marketplaces`, `GET /api/demo-cart`,
  `POST /api/offers`, `POST /api/analyze`, `GET /demo/carrito-aliexpress` (página de prueba SINTÉTICA).
- Límites: datos SINTÉTICOS (`src/catalog.ts`) hasta tener APIs autorizadas; sin persistencia, sin telemetría, sin
  llamadas a tiendas; CORS solo para `chrome-extension://` y localhost, sin credenciales; cuerpo ≤ 256 KB, ≤ 50 líneas;
  validación que copia solo los campos del contrato (descarta cualquier dato personal).
- Consecuencias: la extensión necesita el servidor para analizar. Si se despliega fuera de localhost hará falta
  autenticación, límites de uso, política de privacidad actualizada y revisar los permisos del manifest (nueva ADR).
