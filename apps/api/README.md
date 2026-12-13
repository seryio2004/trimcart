# API local y eBay Browse

El servidor escucha solo en `127.0.0.1`. Las otras tiendas y el carrito de demo
siguen siendo **SINTÉTICO**. `GET /api/marketplaces` publica para eBay
`mode: synthetic | ebay-api` y `env: sandbox | production`, sin credenciales.

Copiar `.env.example` a `apps/api/.env` y configurar las credenciales propias
de eBay Developers. También se pueden exportar estas variables (tienen prioridad):

- `EBAY_CLIENT_ID` y `EBAY_CLIENT_SECRET`: solo en el servidor local.
- `EBAY_ENV`: `sandbox` por defecto; `production` activa producción.
- `EBAY_MARKETPLACE_ID`: `EBAY_ES` por defecto.

El lector `.env` solo acepta esas cuatro claves, comillas simples/dobles y
comentarios tras espacios en valores sin comillas. No expande variables ni ejecuta
código. Reiniciar el servidor después de cambiar la configuración. Sin ambas
credenciales se mantiene el catálogo eBay SINTÉTICO; un error con credenciales
configuradas se declara incompleto, sin sustituirlo por ofertas ficticias.

```sh
npm run start -w apps/api
npm run ebay:check -w apps/api
```

`ebay:check` efectúa **una sola búsqueda** de `USB cable` (hasta 3 resultados),
precedida de OAuth si procede. Imprime únicamente modo, entorno, estado, número
de ofertas/precios y llamadas. Sin credenciales no accede a la red y termina con
código 1. No imprime productos, tokens, claves ni errores del proveedor.

## Mapeo y límites

Se consulta GTIN si existe; en su defecto marca + MPN, o título normalizado
(máximo 100 caracteres), con `limit=3` y filtro de precio fijo. No salen a eBay
el snapshot, cantidades, variantes, identificadores de línea, URL de origen,
direcciones ni contexto del comprador. Los términos de entrada deben ser datos
de producto; el servidor no puede distinguir texto personal introducido dentro
de un título. No se envía `X-EBAY-C-ENDUSERCTX`.

`Offer` conserva precio EUR en céntimos, `itemId`, título, URL HTTPS de eBay sin
query, país de `itemLocation`, vendedor de `seller.username`, estado documentado
y fecha estimada si acompaña al envío elegido. No convierte divisas ni redondea
importes con fracciones inferiores al céntimo. Precio oculto/ausente y portes
desconocidos permanecen ausentes. El cero solo se acepta si viene explícito.
No se deducen GTIN, MPN, marca, variante, pack ni stock a partir de la consulta.
El core decide la coincidencia y puede exigir revisión humana.

Como `Offer` no contiene portes ni feedback porcentual, `EbayOffer` añade
`shippingCents` (menor coste EUR explícito entre las opciones devueltas),
`conditionText` y `sellerFeedbackPercentage`. No se transforma feedback en estrellas.
Estos metadatos no son una cotización final. En modo real se excluyen las reglas
eBay SINTÉTICAS del optimizador: sin cotización verificable, los planes que usen
esas ofertas no tienen un total final completo. No se añade IVA ni aranceles.

Token OAuth solo en memoria, con renovación anticipada; caché de ofertas 60 s,
máximo 200 consultas, sin conservar respuestas completas ni datos de localización
más allá del país. Presupuesto por análisis: **5 llamadas HTTP incluyendo OAuth**
(las lecturas de caché no consumen); contador por instancia/proceso de **4.900**
llamadas por día UTC, incluyendo intentos fallidos. No coordina otros procesos,
reinicios ni otras aplicaciones que utilicen las mismas credenciales.

Timeout 10 s, redirecciones prohibidas, sin reintentos automáticos. Un fallo
(incluido 429) devuelve `status: error`, sin ofertas de esa consulta, y activa
una pausa de 60 s. La cobertura del análisis conserva el error aunque otras
líneas respondan. Un éxito sin resultados devuelve `ok` y lista vacía.
No se solicitan pedidos, pagos ni login de comprador.

Pruebas: `npm run test -w apps/api`. Todo acceso a eBay está mockeado; también se simulan petición y respuesta
HTTP al verificar el endpoint de marketplaces. No hay llamadas de red en los tests. No se ejecuta `ebay:check` automáticamente.

Referencias oficiales consultadas (2026-11-25):
[search](https://developer.ebay.com/api-docs/buy/browse/resources/item_summary/methods/search),
[OAuth client credentials](https://developer.ebay.com/api-docs/static/oauth-client-credentials-grant.html).
Acceso real y contraste con checkout pendientes de credenciales del operador.

## Investigación de acceso a AliExpress · 13 de diciembre de 2026

- [Chrome Side Panel](https://developer.chrome.com/docs/extensions/reference/api/sidePanel) permite abrir el panel desde el gesto del icono. [activeTab](https://developer.chrome.com/docs/extensions/develop/concepts/activeTab) proporciona acceso temporal a la pestaña. El adaptador de carrito de AliExpress sigue pendiente de evidencia G0.
- [aliexpress.social.cart.products](https://developer.alibaba.com/docs/api.htm?apiId=55928) documenta la consulta autorizada de productos del carrito bajo AE-SOCIAL. No se ha acreditado acceso para nuestra aplicación ni para España. [La consulta de confirmación de cesta](https://developer.alibaba.com/docs/api.htm?apiId=57234) está descrita para el socio OK.ru. No se ha verificado una operación pública general para sustituir líneas del carrito de un consumidor de la UE.
- [aliexpress.affiliate.product.query](https://developer.alibaba.com/docs/api.htm?apiId=45803) documenta búsqueda por palabras clave, país y moneda, con enlace público y precio de catálogo. Los campos de categoría comercial no acreditan grupos aduaneros. No certifica equivalencia de SKU, pack, portes conjuntos ni total final de una sesión.
- La [guía de invocación TOP](https://developer.alibaba.com/docs/doc.htm?articleId=118934&docType=1&treeId=674) aparece como obsoleta. El adaptador experimental solo se activa con `ALIEXPRESS_LEGACY_TOP=enabled` y claves de aplicación `ALIEXPRESS_APP_KEY` y `ALIEXPRESS_APP_SECRET` en el entorno del proceso. No usar credenciales de otro entorno. Mantenerlo desactivado sin confirmación de autorización y vigencia del servicio para la aplicación. Pruebas exclusivamente con fetch simulado.
- La consulta opcional transmite solo la referencia o el título de la línea elegible y los parámetros del catálogo español. Límite local de cinco consultas por análisis, tres resultados por consulta, sin redirecciones ni reintentos y pausa tras error. Los candidatos se conservan sin confirmar. No se usan enlaces promocionales. No se ejecutan operaciones de carrito ni pago.
