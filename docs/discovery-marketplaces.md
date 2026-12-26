# Descubrimiento de marketplaces externos y APIs (Fase 0 §3.1 bis)

- **Fecha de consulta de fuentes primarias:** 2026-11-25
- **Mercado objetivo:** España peninsular (`ES-peninsula`), `EUR`
- **Responsable:** `gemini` (W1-disc) · Especificación vinculante: [`docs/ESPECIFICACION.md`](ESPECIFICACION.md) (§1.1, §3.1 bis, §6.1, §7.1 bis, §9)

> **Nota metodológica:** Este informe recoge únicamente información contrastada en documentación pública oficial a fecha **2026-11-25**. No se han ejecutado llamadas reales con credenciales de API ni se han realizado comprobaciones autenticadas ficha-vs-checkout en ninguno de los comercios analizados. Todo comportamiento operativo dependiente de credenciales o pruebas en vivo figura marcado como **`PENDIENTE DE VERIFICAR`**. No constituye asesoramiento jurídico.

---

## 1. Hallazgo estructural común para una extensión Chrome MV3 local-first

Todas las APIs comerciales revisadas que permiten búsqueda de catálogo (Amazon Creators API, AliExpress Affiliate API, eBay Browse API) utilizan **credenciales confidenciales de aplicación** (`Credential Secret`, `app_secret` o `Client Secret`) que:
1. **No pueden incluirse** en el código empaquetado de una extensión Chrome MV3 (ni en el cliente), tanto por seguridad (spec §5.1, §8) como por prohibición expresa de los acuerdos de licencia de los proveedores (p. ej., eBay API License Agreement).
2. Exigirían, para una automatización de catálogo en producción, un **proxy backend ligero** de firma/intercambio de tokens —fuera del MVP local-first actual (ADR-0001)— o un **modo asistido/manual por URL** en el navegador del usuario.

Además, **Amazon Associates impone una restricción contractual crítica contra extensiones de navegador** (§2.1) que condiciona directamente el enfoque del MVP para Amazon.es.

---

## 2. Análisis detallado por comercio

### 2.1. Amazon.es (comercio externo obligatorio en el MVP)

- **Estado de la API en noviembre de 2026 (cambio crítico):**
  - Amazon **deprecó oficialmente la Product Advertising API 5.0 (PA-API 5)** el **30/04/2026** y retiró definitivamente sus endpoints el **15/05/2026** (devuelven `HTTP 403 Forbidden` / `AccessDeniedException`). [M1, M2]
  - Su sustituto oficial vigente es la **Amazon Creators API**, una API REST moderna con autenticación **OAuth 2.0 (Login with Amazon)** mediante `Credential ID` + `Credential Secret` (token Bearer cacheable de 1 hora), parámetros JSON en `lowerCamelCase`, endpoints regionales (región Europa para `amazon.es`) y estructura de ofertas **`OffersV2`** en operaciones como `SearchItems` y `GetItems`. [M1, M2]
- **Requisitos de acceso (Amazon Afiliados España — `afiliados.amazon.es`):**
  - Cuenta aprobada y activa en Amazon Afiliados España (`tag=...-21`) y cumplimiento íntegro del *Acuerdo Operativo* y las *Políticas del Programa*. [M3, M4]
  - Umbral mínimo de rendimiento: haber completado al menos **10 ventas cualificadas en los últimos 30 días** para desbloquear la generación de credenciales de la Creators API. [M1, M3]
- **Límites de uso (throttling):**
  - Cuota inicial al emitir credenciales: **1 TPS** (transacción por segundo) y **8.640 TPD** (transacciones por día). [M1]
  - Escalado dinámico basado en los ingresos de artículos enviados generados por tráfico de la API en ventana móvil de 30 días (p. ej., +1 TPD por cada 0,05 USD y +1 TPS hasta un máximo de 10 TPS por cada 4.320 USD de ingresos atribuibles). [M1]
  - El servidor de tokens OAuth (Login with Amazon) aplica límites propios (`429 Too Many Requests`), por lo que el token de 1 hora debe cachearse y reutilizarse. [M1]
- **Qué datos de precio, envío y Prime proporciona (y qué NO):**
  - A través de `OffersV2` / `SearchItems` / `GetItems` ofrece: precio de venta formateado y numérico, precio unitario, referencia de ahorro (`LIST_PRICE`, `LOWEST_PRICE`), indicadores promocionales (`COUPON`, `DEAL`), estado de disponibilidad e **indicadores de elegibilidad Prime** y mensajes de entrega/vendedor. [M1, M2]
  - **Limitaciones para nuestro modelo económico (`Quote`):**
    - No calcula el total combinado de un carrito multiartículo (umbrales de envío gratuito sin Prime, envío agrupado, cupones por cuenta o costes de vendedores terceros en checkout).
    - Una oferta en `amazon.es` de un vendedor tercero puede enviarse desde fuera de la UE: el origen logístico y eventuales costes de importación deben tratarse con cautela (ensayo E14).
    - Cobertura exacta de búsqueda por GTIN/EAN, precisión de variantes/ASIN y contraste precio de ficha vs. checkout en `amazon.es`: **`PENDIENTE DE VERIFICAR`** en pruebas manuales reales (E11, E14, E15).
- **Condiciones de almacenamiento, uso y BLOQUEO CONTRACTUAL para extensiones:**
  - **Caché máximo de 24 horas:** los datos de producto y ofertas (distintos de imágenes/identificadores estáticos) no pueden almacenarse más de **24 horas** sin refresco, y deben mostrarse fielmente con marcas de tiempo y avisos obligatorios del programa. [M3, M4]
  - **Prohibición general en extensiones de navegador:** los *Requisitos de Participación* de las *Políticas del Programa* de Amazon Afiliados España (`afiliados.amazon.es/help/operating/policies`) **prohíben utilizar enlaces especiales, contenido del programa o marcas de Amazon en relación con aplicaciones de software del cliente** —citando expresamente *plug-ins de navegador, objetos de ayuda, extensiones y barras de herramientas*— **salvo aprobación previa y expresa por escrito de Amazon**. [M4]
  - **Prohibición de seguimiento de precios:** las políticas para aplicaciones prohíben además funciones de seguimiento/alerta de precios (ya fuera del MVP según §1). [M4]
  - **Consecuencia para el MVP:** No asumir integración automatizada de Creators API dentro de la extensión MV3 sin permiso escrito de Amazon (y sin backend para custodiar `Credential Secret`). En el MVP, **Amazon.es debe operar en modo manual/asistido por URL** (el usuario busca o pega la URL de Amazon.es y verifica precio/portes/Prime/origen en su navegador), manteniendo el bloqueo contractual documentado para M2/M6.

---

### 2.2. AliExpress Affiliate API (`aliexpress.affiliate.product.query`)

- **Interfaz y autenticación:**
  - API oficial en **AliExpress Open Platform / Alibaba Developer** (`open.aliexpress.com` / `developer.alibaba.com`), invocada contra pasarela REST con `app_key`, `app_secret`, firma criptográfica (`hmac` / `md5`), `timestamp` y `method=aliexpress.affiliate.product.query`. [S5, M5]
  - Requiere cuenta aprobada en **AliExpress Portals** (`portals.aliexpress.com`) y aprobación de aplicación para el grupo *AE-Affiliate*. [M5]
- **Qué devuelve según documentación pública:**
  - Identificador de producto (`product_id`), título (`product_title`), imagen principal (`product_main_image_url`), precio de venta (`sale_price`), precio original (`original_price`), precio app (`app_sale_price`), tasa de comisión (`commission_rate`), volumen reciente (`lastest_volume`), enlace de ficha (`product_detail_url`), enlace de afiliado (`affiliate_link`), enlace de tienda (`shop_url`) y categorías comerciales. [S5, M5]
- **Qué NO garantiza / limitaciones críticas:**
  - **No devuelve códigos aduaneros (HS/CN), grupos de recargo ni cotización conjunta de carrito/checkout.**
  - El desglose fiable por variante (`sku_id`), stock por variante y gastos de envío a España (`ship_to_country=ES`) suele requerir endpoints separados de detalle/logística/flete cuya disponibilidad y cobertura para cuentas de afiliado es **`PENDIENTE DE VERIFICAR`**.
  - Los aranceles/tasas de importación y el IVA efectivo en checkout (IOSS o compensaciones comerciales) **no** quedan garantizados por el precio de búsqueda de afiliados.
  - Cuotas exactas iniciales y comportamiento real en España/EUR: **`PENDIENTE DE VERIFICAR`** con credenciales activas.
- **Términos sobre scraping:** los Términos de Uso de AliExpress [S10] prohíben la recopilación sistemática de contenido sin permiso escrito.

---

### 2.3. eBay (`ebay.es` — eBay Browse API)

- **Interfaz y autenticación:**
  - API pública oficial de comprador: **eBay Browse API** (`/buy/browse/v1/item_summary/search`, `/item/{item_id}`, `/item/get_items_by_item_group`), seleccionando España mediante cabecera `X-EBAY-C-MARKETPLACE-ID: EBAY_ES`. [M6, M7]
  - Autenticación **OAuth 2.0 `client_credentials`** (token de aplicación sin login de usuario final, `scope: https://api.ebay.com/oauth/api_scope`). **Requisito de seguridad:** el `Cert ID (Client Secret)` es estrictamente confidencial y no puede embeberse en código cliente (como una extensión MV3), por lo que su uso automatizado exige custodiarlo en un proxy backend (`apps/api`, ver ADR-0003). [M8]
- **Requisitos y límites:**
  - Registro gratuito en **eBay Developers Program** (no exige umbral previo de ventas de afiliado para consultar el catálogo). Para claves de **Production** es obligatorio configurar **Marketplace Account Deletion / Closure Notifications** o solicitar la **exención (*Not persisting eBay data*)** si la aplicación no persiste datos de usuarios de eBay (guía en [`docs/ebay-credenciales.md`](ebay-credenciales.md)). *(Consultado el 2026-11-25 en `https://developer.ebay.com/marketplace-account-deletion`.)*
  - Cuota inicial por defecto: **5.000 llamadas/día** a nivel de aplicación (ampliable gratuitamente mediante *Application Growth Check* acreditando uso eficiente y cumplimiento del *API License Agreement*). [M8]
  - Opcionalmente compatible con **eBay Partner Network (EPN)** solo si en una fase futura se añadiera monetización divulgada.
- **Qué datos devuelve (muy alineado con nuestro dominio):**
  - Búsqueda directa por **`gtin`** (EAN/UPC/ISBN), palabras clave, categoría o atributos. [M7]
  - `price` (importe y moneda), `buyingOptions` (`FIXED_PRICE` por defecto, evitando subastas no comparables), `condition` (nuevo/usado/reacondicionado), `shippingOptions` (opciones y costes de envío), `itemWebUrl` (enlace oficial a la ficha en eBay) e **`itemLocation`** (país/ubicación física del artículo, crucial para distinguir envíos desde UE frente a importación extra-UE). [M6, M7]
  - Variantes de anuncios multigrupo consultables mediante `/item/get_items_by_item_group`. [M6]
- **Cláusulas contractuales verificadas en fuentes primarias (consulta: 2026-11-25):**
  - **Caché y frescura de precios (*Age of Displayed eBay Content* — verificado el 2026-11-25 en `https://developer.ebay.com/join/api-license-agreement`):**
    - La información de anuncios (*item listing information*) mostrada al usuario **no puede tener más de 6 horas de antigüedad** respecto a la información en vivo del sitio de eBay; el resto de *eBay Content* no puede superar **24 horas** de antigüedad.
    - Si la información de un anuncio mostrado no es tan reciente como la del sitio en vivo de eBay, la aplicación **debe divulgar explícitamente** cuánto más antigua es.
    - Cuando el *eBay Content* deja de estar disponible públicamente en eBay (p. ej., anuncio finalizado o agotado), **debe eliminarse** de la aplicación.
    - eBay fomenta cachear respuestas para evitar llamadas redundantes dentro de las cuotas, siempre respetando estos topes de frescura (la caché volátil en memoria de 60 s en `apps/api` queda ampliamente dentro del límite de 6 horas).
  - **Uso desde una extensión con proxy backend y exposición en comparador (verificado el 2026-11-25 en `https://developer.ebay.com/join/api-license-agreement` y `https://developer.ebay.com/api-docs/static/oauth-client-credentials-grant.html`):**
    - A diferencia de Amazon Associates (§2.1), en las fuentes públicas consultadas **no consta una prohibición expresa contra extensiones de navegador**, pero aplican cuatro restricciones contractuales directas:
      1. **Confidencialidad de `Application Keys`:** el `Cert ID (Client Secret)` y las credenciales de aplicación nunca pueden revelarse a usuarios finales ni incluirse en el cliente; enrutar las llamadas desde la extensión a través de un proxy backend (`apps/api`) que custodia las claves en servidor evita exponer secretos y evita dar control programático directo de la API al usuario.
      2. **Sublicencia limitada de visualización:** la licencia de eBay es no sublicenciable, salvo una sublicencia acotada para mostrar *eBay Content* a los usuarios finales de la aplicación únicamente si no se comparten las *Application Keys*, todas las llamadas se realizan con las claves de la aplicación, el usuario no tiene control programático sobre la API y existe un acuerdo vinculante con el usuario que reconoce a eBay como tercero beneficiario.
      3. **Regla crítica de *Public Display* — prohibición de *co-mingling* (mezcla visual):** el *API License Agreement* prohíbe mezclar o combinar (*co-mingle or combine*) *eBay Content* con contenido que no sea de eBay en una visualización pública, exigiendo expresamente que todo *eBay Content* esté **visualmente aislado** de anuncios de terceros u otra información ajena a eBay. **Impacto obligatorio en diseño UI:** las ofertas de eBay deben renderizarse en un bloque o sección visualmente separado e inequívocamente identificado como eBay, sin intercalarlas indiferenciadamente con ofertas de AliExpress, Amazon.es u otros comercios.
      4. **Seguridad de red si se almacena *eBay Content* fuera de entorno local:** para despliegues con almacenamiento en servidor, el acuerdo exige segmentación de red (DMZ/proxy, sin acceso directo desde red pública al segmento que guarde *eBay Content* o datos personales).
  - **Atribución, marcas y enlaces a eBay (verificado el 2026-11-25 en `https://developer.ebay.com/join/api-license-agreement`, `https://developer.ebay.com/api-docs/buy/browse/resources/item_summary/methods/search` y `https://developer.ebay.com/api-docs/buy/static/buy-requirements.html`):**
    - **Enlaces:** Browse API proporciona `itemWebUrl` como enlace directo a la ficha del artículo en eBay (`itemAffiliateWebUrl` solo aplica si se participa en EPN enviando la cabecera `X-EBAY-C-ENDUSERCTX`, fuera del MVP).
    - **Marcas y logotipos:** el uso de logotipos y marcas de eBay está limitado a lo expresamente autorizado por las normas de uso de logos de eBay y no puede sugerir patrocinio ni afiliación oficial; las referencias en texto plano («eBay») son admisibles siempre que no impliquen respaldo. En integraciones completas de *Buy APIs* (como carrito/checkout gestionado o programas de socios), *Buy APIs Requirements* exige mostrar el logotipo oficial de eBay, nombre del vendedor, título/cantidad y enlaces en el pie al *eBay User Agreement* del marketplace correspondiente y a la política de privacidad de la aplicación.
    - **Política de privacidad:** las aplicaciones que muestran *eBay Content* o información de miembros (como el nombre de usuario del vendedor, `seller.username`) deben incluir un enlace directo a su propia política de privacidad.
- **Limitaciones y elementos que siguen `PENDIENTE DE VERIFICAR`:**
  - No entrega el total final de un carrito multi-vendedor con cupones de cuenta ni calcula aranceles exactos de importación si `itemLocation` está fuera de la UE.
  - **`PENDIENTE DE VERIFICAR` (contractual/UI):** texto exacto vigente de las *API Logo Usage Requirements* para aplicaciones de solo consulta que consumen únicamente `Browse API` (`item_summary/search`) sin *Order/Checkout API* ni *EPN* (confirmar si basta la atribución textual + aislamiento visual + enlace `itemWebUrl` + política de privacidad o si exigen un logotipo concreto en ese caso de uso), así como el encaje legal definitivo de la cláusula de *Public Display* / *co-mingling* y del acuerdo de tercero beneficiario si la extensión + proxy pasara de uso local privado a distribución pública multiusuario.
  - **`PENDIENTE DE VERIFICAR` (operativo en vivo):** cobertura real de búsqueda por `gtin` en `EBAY_ES`, calidad real de `shippingOptions` e `itemLocation` para España y contraste precio de ficha vs. checkout (ensayo E12 con credenciales reales de Production).
- **Términos sobre scraping:** eBay prohíbe el scraping y la recopilación automatizada no autorizada de sus páginas web; todo acceso programático debe realizarse exclusivamente mediante sus APIs oficiales.

---

### 2.4. Miravia (`miravia.es`)

- **APIs disponibles:**
  - **Miravia Open Platform** (`open.miravia.es`) ofrece APIs documentadas (`Product API V2`, `Order API`, `Fulfillment API`, `Feed API`, `Return and Refund API`) orientadas a **vendedores, marcas e integradores ERP/multicanal**, no a búsqueda pública de catálogo para compradores. [M9]
  - La existencia de un acceso abierto de API de afiliados para búsqueda libre de catálogo por desarrolladores independientes es **`PENDIENTE DE VERIFICAR`** (su programa de afiliación se gestiona mediante aprobación manual directa o redes como Awin/TradeTracker/Admitad). [M9]
- **Términos sobre scraping:** los términos de plataforma y el acuerdo de desarrolladores de Miravia prohíben la extracción automatizada/scraping no autorizado y cualquier elusión de límites o controles de seguridad. [M9]
- **Cobertura y origen logístico:** marketplace enfocado en España con marcas locales y también vendedores internacionales; el origen logístico debe comprobarse por oferta (`PENDIENTE DE VERIFICAR` en E12/E14).

---

### 2.5. PcComponentes (`pccomponentes.com`)

- **APIs y afiliación disponibles:**
  - **Sin API pública de catálogo para compradores:** las APIs propias de PcComponentes están dirigidas exclusivamente a **vendedores de su Marketplace** (gestión de ofertas/stock/pedidos vía integración ERP/Mirakl). [M10]
  - **Afiliación vía red Awin:** PcComponentes opera su programa oficial de afiliados en España/Portugal en **Awin**, donde ofrece **Product Feeds** descargables (CSV/XML periódicos con título, precio, stock, imagen y deeplinks) tras aprobación del soporte/editor. [M10, M11]
  - **Incompatibilidad con MVP local-first sin backend:** consumir, indexar y consultar un feed CSV/XML masivo de Awin requiere un servidor backend que descargue y actualice periódicamente el catálogo (y contar con aprobación previa de Awin para una extensión de navegador, **`PENDIENTE DE VERIFICAR`**).
- **Términos sobre scraping:** las condiciones de uso de PcComponentes prohíben bots, crawlers y scraping automatizado masivo sin autorización expresa; las normas de Awin igualmente prohíben sustituir los feeds autorizados por scraping (con riesgo de expulsión). [M10, M11]
- **Valor para el usuario en España:** excelente cobertura en electrónica, informática, cables y accesorios, con envío nacional para artículos vendidos por PcComponentes (pero su marketplace incluye vendedores terceros, cuyo origen y portes deben verificarse por oferta).

---

### 2.6. Temu (`temu.com` — Whaleco Technology Limited en UE)

- **APIs disponibles:**
  - **Temu Partner Platform** (`openapi-b-eu.temu.com` para la UE) está restringida exclusivamente a **vendedores registrados e ISVs** que gestionan sus propias tiendas, inventario y pedidos. **No ofrece API pública de búsqueda de catálogo ni de comparación de precios.** [M12]
  - El portal de acceso a datos bajo el Reglamento de Servicios Digitales (DSA) es exclusivo para investigadores académicos acreditados, no para uso comercial ni aplicaciones de consumidores. [M12]
- **Afiliación y términos sobre scraping:**
  - El programa de afiliados se limita a enlaces/materiales manuales del panel y prohíbe scripts automatizados para extraer precios o catálogo. [M12]
  - Los Términos de Uso de Temu en España/UE (Whaleco Technology Limited) prohíben expresamente el crawling, scraping y extracción automatizada de datos, reforzados con medidas anti-bot agresivas. [M13]
- **Consideración fiscal:** una gran proporción de ofertas se envían desde fuera de la UE, replicando la misma incertidumbre aduanera que AliExpress.

---

## 3. Tabla comparativa de comercios

| Comercio | API oficial de búsqueda de catálogo (comprador) | Requisitos de acceso | Cuota / Límites | Búsqueda GTIN/EAN | Precio / Envío / Origen / Variantes | Restricciones de almacenamiento y extensión | Scraping en Términos | Modo viable en MVP local-first |
|---|---|---|---|---|---|---|---|---|
| **Amazon.es** *(obligatorio MVP)* | **Sí** — Creators API (PA-API 5 retirada 15/05/2026) | Associates ES activo + **≥10 ventas/30 días** | 1 TPS / 8.640 TPD iniciales (escala por ventas) | Sí (via búsqueda/ASIN; cobertura real `PENDIENTE DE VERIFICAR`) | `OffersV2`: precio, Prime, cupones/deals; sin total carrito ni aduanas 3P | Caché máx. **24 h**; **prohibición expresa en extensiones sin permiso escrito**; secreto requiere backend | Prohibido | **Manual / asistido por URL** (API bloqueada contractual y técnicamente en MV3 sin permiso + backend) |
| **AliExpress** *(carrito origen)* | **Parcial** — `aliexpress.affiliate.product.query` | Portals + app aprobada en Open Platform | Por nivel de app (`PENDIENTE DE VERIFICAR`) | No garantizado (búsqueda por keywords/categoría) | Precio base/app; **sin grupos/códigos HS**; SKU y envío ES `PENDIENTE DE VERIFICAR` | Secreto `app_secret` requiere backend; políticas Open Platform | Prohibida recopilación sistemática [S10] | **Lectura DOM bajo acción** (tras G0) + **manual por URL** |
| **eBay (`ebay.es`)** | **Sí** — Browse API (`EBAY_ES`) | Registro gratuito en Developers Program (sin ventas previas) | **5.000 req/día** (ampliable vía Growth Check) | **Sí** (`gtin` nativo) | `price`, `shippingOptions`, **`itemLocation`**, `buyingOptions`, `condition`, item groups | Caché recomendada respetando frescura; `Client Secret` requiere backend; revisar cláusula extensión (`PENDIENTE DE VERIFICAR`) | Prohibido | **Manual / asistido por URL** en MVP; **candidato #1 para API** si se añade proxy backend |
| **PcComponentes** | **No** (solo API sellers Mirakl; afiliados vía **feed Awin**) | Aprobación como editor en Awin + programa PcComponentes | Actualización por feed batch (no REST cliente) | En feed Awin (`PENDIENTE DE VERIFICAR` esquema exacto) | Precio/stock en feed; portes y vendedores 3P en ficha/checkout | Exige backend para ingestar feed + aprobación de extensión en Awin | Prohibido | **Manual / asistido por URL** (muy útil en electrónica España) |
| **Miravia** | **No verificada** (Open Platform orientada a sellers) | Cuenta seller/integrador o aprobación manual en red de afiliados | N/A (`PENDIENTE DE VERIFICAR` Affiliate API) | `PENDIENTE DE VERIFICAR` | `PENDIENTE DE VERIFICAR` | Acuerdo Open Platform prohíbe usos fuera de ámbito | Prohibido | **Manual / asistido por URL** |
| **Temu** | **No** (Partner Platform solo sellers/ISVs) | Solo vendedores registrados / investigadores DSA | N/A | No | No disponible vía API pública | Prohibición total de automatización afiliada | Prohibido + anti-bot agresivo | **Solo manual por URL** (baja prioridad por origen extra-UE) |

---

## 4. Recomendación justificada del 2.º comercio externo

### Decisión recomendada
1. **Segundo comercio recomendado para arquitectura multitienda y futura integración API autorizada:** **eBay España (`ebay.es`) mediante eBay Browse API**.
2. **Comercio complementario recomendado en modo manual/asistido para las familias piloto en España (especialmente electrónica y cables):** **PcComponentes (`pccomponentes.com`)**.
3. **Descartados para automatización:** **Temu** y **Miravia** (sin API pública de catálogo comprador y prohibición expresa de scraping; admitidos únicamente si el usuario introduce una URL manualmente).

### Justificación técnica y de cumplimiento
- **Por qué eBay (`ebay.es`) gana como 2.º comercio candidato:**
  1. **Única API abierta de catálogo para compradores sin barrera previa de ventas:** a diferencia de Amazon Creators API (que exige ≥10 ventas en 30 días y prohíbe extensiones sin permiso escrito), eBay Developers permite acceso inicial gratuito con 5.000 llamadas/día.
  2. **Soporte nativo de equivalencia y control aduanero:** admite consulta directa por **`gtin`** (EAN/UPC) y expone `itemLocation` (país de envío), `shippingOptions` y `condition` (`NEW` vs. `USED`), que encajan directamente con `Offer.gtin`, `Offer.shipFrom`, `Offer.condition` y las reglas de §1.1 y §6.1.
  3. **Riesgo claramente acotado:** su único bloqueo técnico para automatización en el MVP es la necesidad de custodiar el `Client Secret` de OAuth 2.0 en un backend ligero (fuera del MVP local-first) y verificar la conformidad contractual del caso de uso con el *eBay API License Agreement*.
- **Por qué PcComponentes merece soporte como perfil manual prioritario en España:**
  - En las familias piloto de electrónica y cables, PcComponentes es un referente directo en España con envío rápido desde península en catálogo propio; aunque no dispone de API directa en tiempo real para cliente, ofrece gran valor inmediato mediante el fallback manual por URL (y potencial vía feed Awin si en el futuro existiera backend aprobado).
- **Por qué no elegir Temu ni Miravia como 2.º comercio automatizado:**
  - Ninguno ofrece API pública de búsqueda de catálogo para terceros compradores, ambos prohíben el scraping y Temu replica la problemática de envíos extra-UE sin resolver el caso de uso de alternativa europea fiable.

---

## 5. Fallback manual por URL (diseño obligatorio del MVP)

Conforme a `docs/ESPECIFICACION.md` §1.1, §3.1 bis, §6 y AC14, **toda tienda sin API autorizada o bloqueada** —incluyendo **Amazon.es** y **eBay.es / PcComponentes** en el MVP local-first— operará mediante el proveedor manual/asistido (`OfferProvider.mode = 'manual'`):

1. **Entrada asistida del usuario:**
   - Para cada línea del carrito de AliExpress, el usuario puede pegar una URL de Amazon.es, eBay.es, PcComponentes o cualquier otro comercio soportado (o abrir la pestaña del producto y pulsar «Añadir oferta actual» si concedió `optional_host_permissions` o `activeTab`).
   - La extensión no rastrea ni hace scraping automático en segundo plano.
2. **Campos mínimos que recoge/confirma el usuario:**
   - Comercio (`marketplaceId`), URL del producto, título y variante/pack confirmados, estado (`new`/`used`/`refurbished`), precio unitario en EUR, gastos de envío conocidos (o marcar «desconocido»), país/origen de envío (`shipFrom`, marcando «desconocido» si vendedor tercero no lo aclara), y condiciones requeridas (`conditions`, p. ej. `amazon-prime` o cupón).
   - Opcionalmente, tras revisar la cesta en el comercio externo (sin comprar), el usuario introduce el **total observado de checkout** para ese pedido (`Quote.status = 'checkout-observed'`, `observedAt`).
3. **Reglas de evidencia y cobertura (AC12, AC14):**
   - Si faltan gastos de envío o existe vendedor tercero con origen fuera de UE/desconocido, el concepto se registra en `PurchasePlan.missingCosts`, el plan pasa a `status = 'incomplete'` y **nunca** se computa el cargo faltante como `0` ni se proclama ganador verificado.
   - En `PurchasePlan.coverage`, cada comercio habilitado informa exactamente su estado (`ok`, `manual`, `not-queried`, `blocked`, `error`). Un comercio `blocked` o `not-queried` **nunca** se presenta como «sin ofertas».
   - Las compras externas se presentan como **lista de compra por comercio con enlaces directos**; la extensión nunca modifica carritos externos ni inicia pagos (AC13).

---

## 6. Validaciones reales pendientes (`PENDIENTE DE VERIFICAR`)

Antes de cerrar M2 / E11–E15 con evidencia real, quedan pendientes con el operador:
1. **E11 (Amazon.es):** búsqueda manual por GTIN/EAN/MPN de al menos 1–3 artículos de las familias piloto y contraste de precio de ficha vs. pantalla de revisión del pedido (con y sin Prime, sin comprar).
2. **E12 (eBay.es y PcComponentes):** búsqueda manual del mismo GTIN/MPN, comprobación de disponibilidad en España y contraste ficha vs. checkout sin comprar.
3. **E14 (origen tercero desconocido):** comprobar cómo muestran Amazon.es / eBay.es / PcComponentes el vendedor efectivo y país de expedición para evitar falsas suposiciones de «envío desde UE».
4. **Decisión sobre backend ligero + credenciales (M2/M6):** si el usuario decide incorporar APIs automáticas en una fase posterior, tramitar credenciales propias de eBay Developers (y, para Amazon.es, confirmar si es viable solicitar permiso escrito para extensión bajo Amazon Associates).

---

## 7. Fuentes primarias consultadas (fecha de consulta: 2026-11-25)

- **[M1]** Amazon Creators API Documentation (sucesora de PA-API 5): https://affiliate-program.amazon.com/creatorsapi/docs/en-us/introduction *(consultado el 2026-11-25)*.
- **[M2]** Amazon Product Advertising API 5.0 Documentation (legacy / retirada 15/05/2026): https://webservices.amazon.com/paapi5/documentation/ *(consultado el 2026-11-25)*.
- **[M3]** Amazon Afiliados España — Acuerdo Operativo: https://afiliados.amazon.es/help/operating/agreement *(consultado el 2026-11-25)*.
- **[M4]** Amazon Afiliados España — Políticas del Programa (incluye Requisitos de Participación sobre aplicaciones/extensiones y caché de 24 h): https://afiliados.amazon.es/help/operating/policies *(consultado el 2026-11-25)*.
- **[S5 / M5]** AliExpress Open Platform / Alibaba Developer — `aliexpress.affiliate.product.query` y Portals: https://developer.alibaba.com/docs/api.htm?apiId=45803 ; https://open.aliexpress.com ; https://portals.aliexpress.com *(consultado el 2026-11-25)*.
- **[S10]** AliExpress — Términos de Uso de la plataforma: https://terms.alicdn.com/legal-agreement/terms/platform_service/20220531142242826/20220531142242826.html *(consultado el 2026-11-25)*.
- **[M6]** eBay Developers Program — Browse API Overview: https://developer.ebay.com/api-docs/buy/browse/ *(consultado el 2026-11-25)*.
- **[M7]** eBay Developers Program — Browse API `item_summary/search`: https://developer.ebay.com/api-docs/buy/browse/resources/item_summary/methods/search *(consultado el 2026-11-25)*.
- **[M8]** eBay Developers Program — OAuth Client Credentials, API Call Limits y API License Agreement: https://developer.ebay.com/api-docs/static/oauth-client-credentials-grant.html ; https://developer.ebay.com/develop/get-started/api-call-limits *(consultado el 2026-11-25)*.
- **[M9]** Miravia Open Platform y Programa de Afiliación: https://open.miravia.es ; https://www.miravia.es *(consultado el 2026-11-25)*.
- **[M10]** PcComponentes — Programa de afiliados y Marketplace: https://www.pccomponentes.com *(consultado el 2026-11-25)*.
- **[M11]** Awin — Product Feeds y herramientas de afiliación: https://www.awin.com *(consultado el 2026-11-25)*.
- **[M12]** Temu Partner Platform (EU Open Platform): https://partner.temu.com *(consultado el 2026-11-25)*.
- **[M13]** Temu España / UE — Términos de Uso (Whaleco Technology Limited): https://www.temu.com/spain/terms-and-conditions-p.html *(consultado el 2026-11-25)*.


## 8. Iteración multitienda 26/12/2026 — implementación y límites

- PcComponentes se añade a la matriz de comercios y al filtro del panel; `not-queried` si no hay oferta aportada, no «sin ofertas». Amazon.es y PcComponentes **no** tienen consulta de catálogo por API integrada. Se reutilizan las rutas de navegación pública que ya usaba el panel (el lector web de esta sesión no abrió las búsquedas: sin prueba de acceso real). Se genera enlace por referencia comercial mínima, atributos de SKU admitidos o palabras clave del título comercial; si contiene datos privados o no hay término útil, la portada, sin enviar títulos libres, cantidades, datos personalizados o IDs de sesión. El enlace se abre únicamente cuando lo decide el operador; respetar condiciones de acceso, sin extracción sistemática ni CAPTCHA.
- `get_cart_evidence`, `review_external_candidate`, `compare_multistore_checkout` proporcionan handoff por línea de una revisión efímera. Se contrastan las observaciones comerciales aportadas, no se certifica el origen de la ficha. A/B/A de sustitución única admite AliExpress restante + Amazon/PcComponentes/eBay; B debe incluir los totales completos por comercio de todas las partidas dentro del ámbito explícito. No se asigna descuento ni origen automáticamente, ni se resta el precio de la línea a un envío antiguo. Nivel fiscal C. Sin modificación de carritos ni pedidos.
- eBay: contrastado contrato oficial [Browse API OAS v1.20.4](https://developer.ebay.com/api-docs/master/buy/browse/openapi/3/buy_browse_v1_oas3.json), [getItem](https://developer.ebay.com/api-docs/buy/browse/resources/item/methods/getItem) y [guía de acceso Buy APIs](https://developer.ebay.com/develop/get-started/get-started-on-a-buying-application) el 26/12/2026. Se consulta una ficha de ID REST `v1|anuncio|variación` coincidente con el anuncio de búsqueda, a lo sumo una por búsqueda sin caché si hay presupuesto (OAuth + búsquedas + detalles ≤5 por análisis), no rutas de checkout. `brand`, `mpn`, `gtin` y aspectos `TypedNameValue` (`name`, `value`, `type: STRING`) de la variante únicamente si presentes y inequívocos; `lotSize` y disponibilidad estimada se muestran como tales, sin convertir esos campos en pack físico o stock confirmado. Un detalle contradictorio/error conserva el resumen parcial y activa pausa de 60 s; caché 60 s, tope diario anterior. No se envía ubicación/datos de comprador; el porte API no es cotización final.
- Pruebas SINTÉTICAS: catálogo Browse inyectado (sin credenciales) y herramientas MCP por stdio para cada tienda. Se rechazan errores de vendedor, pack, stock y pedidos faltantes, moneda y contexto; no se ha consultado Browse producción o sandbox auténtico ni se ha vuelto a abrir el navegador del operador. E11–E15 siguen pendientes de sesión legítima, con cotizaciones reales de cada pedido, sin comprar. No extrapolar del ensayo AliExpress BB/AB de 6,05 € a otras tiendas.
