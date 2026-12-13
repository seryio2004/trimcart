# TrimCart

**Optimizador de carritos de compra open-source para Europa: Extensión Chrome MV3 + Servidor MCP sobre un motor económico determinista (`@cp/core`).**

TrimCart lee tu carrito real de **AliExpress España** (precios en EUR, envíos reales por línea, vendedores, variantes, cantidades, selección y avisos de cargos de importación), compara alternativas entre vendedores y tiendas (**AliExpress, eBay.es, Amazon.es, PcComponentes y ofertas manuales**) y calcula la combinación más barata respetando exactamente tus variantes, packs y costes de envío.

> **Transparencia y estado actual**
> - **Lectura real de AliExpress España (`es.aliexpress.com/p/shoppingcart/index.html`):** operativa en la extensión bajo acción explícita del usuario (`activeTab`), excluyendo recomendaciones y sin convertir divisas distintas de EUR.
> - **Motor de optimización (`@cp/core`):** 100 % determinista en céntimos enteros, corre tanto en la extensión (sin servidor) como en el servidor MCP y la API local.
> - **Proveedores externos opcionales:** soporte para **AliExpress Open Platform** (`api-sg.aliexpress.com/sync`, HMAC-SHA256) y **eBay Browse API** (`EBAY_ES`) vía proxy local/backend (`apps/api/.env`). Sin credenciales, la demo usa catálogo marcado explícitamente como **`SINTÉTICO`** y ofertas manuales.
> - **Nivel fiscal actual: C** (reglas UE/AEAT 2026 versionadas en el motor, pero el cálculo aduanero permanece desactivado hasta completar validación empírica en checkout).

---

## Arquitectura

```mermaid
flowchart LR
  subgraph Core["@cp/core (TypeScript puro · céntimos enteros)"]
    P[Pricing]
    M[Matching estricto]
    O[Optimizer exacto + beam]
    D[Duties UE/AEAT 2026]
    T[Transaction planner]
  end

  Core --> API["apps/api (127.0.0.1:8787)<br/>AliExpress Open Platform · eBay Browse API · Demo SINTÉTICA"]
  API --> EXT["apps/extension (Chrome MV3)<br/>Side Panel React + lector real AliExpress ES (activeTab)"]
  Core --> EXT
  Core --> MCP["apps/mcp (stdio MCP)<br/>Claude Desktop · Cursor · Claude Code"]
```

---

## Por qué TrimCart (y no un comparador más ni un wrapper de LLM)

- **Aritmética exacta en céntimos enteros:** nunca usa `float` ni delega sumas en un LLM. Un precio o envío ausente jamás se trata como `0 €` ni se duplica el IVA.
- **Matching estricto de productos y variantes:** rechaza falsos positivos habituales en comparadores simples (`ESP32` ≠ `ESP8266`, `3.3 V` ≠ `5 V`, pack de 2 ≠ 1 unidad) y nunca asume membresías como Amazon Prime si no las declaras.
- **Optimización real de la cesta completa:** evalúa dividir o consolidar pedidos entre tiendas/vendedores considerando gastos de envío reales, mínimos de envío gratis, stock y líneas bloqueadas (enumeración exacta para cestas pequeñas y *beam search* acotado para cestas grandes).
- **Privacidad y permisos mínimos:** extensión Chrome MV3 con `activeTab`, `scripting`, `storage` y `sidePanel` (sin `<all_urls>`, sin `cookies`, sin `eval`, sin scraping masivo, sin pulsar nunca comprar/pagar ni leer direcciones o datos de pago).
- **Mismo motor para humanos y agentes IA:** funciona en 1 clic desde Chrome y por `stdio` desde cualquier cliente MCP (Claude Desktop, Cursor, Claude Code).

---

## Inicio rápido (60 segundos)

Requisitos: **Node.js 22+**.

```bash
git clone https://github.com/seryio2004/trimcart.git
cd trimcart
npm ci
npm run build
npm run package
```

### 1. Instalar la extensión en Chrome
1. Abre `chrome://extensions` y activa **Modo desarrollador**.
2. Pulsa **Cargar descomprimida** y selecciona `apps/extension/dist/` (o descomprime `comparador-precios-extension.zip`).
3. Abre tu cesta en `https://es.aliexpress.com/p/shoppingcart/index.html` y pulsa el icono de **TrimCart** («Optimizar cesta»).
   - Sin servidor local funciona al instante: lee tu carrito real (precios, envíos, variantes y aviso de cargos de importación), ofrece enlaces rápidos de búsqueda y permite añadir ofertas manuales o probar el **carrito de ejemplo SINTÉTICO**.

### 2. Activar API local (opcional, para búsquedas automáticas)
```bash
cp apps/api/.env.example apps/api/.env
# Rellena tus claves de eBay Browse API y/o AliExpress Open Platform (nunca versionado)
npm run demo
```

- Guía paso a paso de credenciales eBay: [docs/ebay-credenciales.md](./docs/ebay-credenciales.md) (`npm run ebay:check -w apps/api`).
- Pasarela oficial AliExpress Open Platform (`https://api-sg.aliexpress.com/sync`, HMAC-SHA256): configurar `ALIEXPRESS_GATEWAY=open-platform`, `ALIEXPRESS_APP_KEY` y `ALIEXPRESS_APP_SECRET` en `apps/api/.env`.

### 3. Conectar el servidor MCP (Claude Desktop / Cursor / Claude Code)
```json
{
  "mcpServers": {
    "trimcart": {
      "command": "node",
      "args": ["/ruta/absoluta/trimcart/apps/mcp/cli.js", "--extension"]
    }
  }
}
```

Con `--extension`, el proceso sirve además la API local en `127.0.0.1` y comparte el último resultado optimizado de la extensión con tu agente mediante `get_optimized_cart`. Sin `--extension`, funciona como servidor MCP `stdio` independiente.

#### Herramientas MCP disponibles (solo lectura)
- `get_optimized_cart` — devuelve los enlaces ganadores, total y ahorro de la última optimización de la extensión.
- `analyze_cart` — optimiza una lista de líneas con preferencias (`euOnly`, `allowCompatible`, `demo`).
- `compare_product` — compara un producto individual frente a ofertas disponibles o manuales.
- `optimize_with_custom_offers` — optimiza una cesta sin red usando únicamente ofertas aportadas.
- `assist_aliexpress` / `open_aliexpress_review` / `get_aliexpress_review` — flujo asistido para listas de compra (p. ej. BOM de electrónica) y comparación A/B/A en EUR.
- `get_status` — estado de proveedores configurados, nivel fiscal y reglas cargadas.

---

## Estructura del monorepo

| Ruta | Descripción |
| --- | --- |
| `packages/core/` | Motor determinista compartido (`pricing`, `matching`, `optimizer`, `duties`, `transactions`, `domain/types.ts`). |
| `apps/extension/` | Extensión Chrome MV3 (manifest mínimo, service worker, lector DOM de AliExpress ES bajo `activeTab`, Side Panel React + Vite). |
| `apps/api/` | Proxy local (`127.0.0.1:8787`) con `/api/analyze`, `/api/compare-product`, conector **AliExpress Open Platform**, **eBay Browse API** y catálogo demo `SINTÉTICO`. |
| `apps/mcp/` | Servidor MCP `stdio` + ejemplos (incluye lista de compra BOM de 27 componentes para sampler ESP32-S3). |
| `tests/` | Fixtures sanitizados (`SINTÉTICO`) y suite E2E con Playwright (incluye carga real de la extensión MV3 en Chromium). |
| `docs/` | Especificación, decisiones de arquitectura (ADRs), descubrimiento fiscal/marketplaces y privacidad. |

---

## Scripts de desarrollo y verificación

```bash
npm run typecheck   # Comprobación estricta TypeScript en todos los workspaces
npm run lint        # Lint de todos los workspaces
npm test            # Suite Vitest (core + extension + api + mcp)
npm run build       # Compila extensión, MCP y verifica API
npm run package     # Genera el ZIP instalable de la extensión Chrome
npm run test:e2e    # Pruebas E2E con Playwright en Chromium
```

## Privacidad y seguridad

- TrimCart **no** lee cookies, contraseñas, direcciones de envío ni datos de pago.
- **Nunca** pulsa comprar ni modifica tu carrito sin confirmación.
- **No** sortea CAPTCHAs ni realiza scraping masivo.
- Consulta [docs/privacy.md](./docs/privacy.md) y [docs/ESPECIFICACION.md](./docs/ESPECIFICACION.md) para más detalles.
