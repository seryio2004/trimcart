> Archivo histórico de diseño. Consulta la [política vigente](privacy.md).

# Privacidad, permisos MV3 y cumplimiento normativo

- **Fecha de referencia:** 2026-11-25
- **Alcance:** MVP local-first de **AliCart Optimizer** (nombre provisional) — extensión de Chrome Manifest V3, mercado inicial España peninsular (`EUR`)
- **Responsable:** `gemini` (W1-disc) · Especificación vinculante: [`docs/ESPECIFICACION.md`](ESPECIFICACION.md) (§5.1, §8, §9, AC08)

> **Aviso:** Este documento define la arquitectura de privacidad, el modelo de permisos mínimos y la lista de requisitos normativos y de Chrome Web Store aplicables al proyecto. No constituye asesoramiento jurídico; antes de una publicación pública en Chrome Web Store (hito M6) debe revisarse el texto definitivo de la política de privacidad pública y la disponibilidad de marca.

---

## 1. Principios de privacidad del MVP

1. **Local-first estricto:** todo el análisis del carrito, la normalización, el motor de equivalencias y el optimizador se ejecutan íntegramente en el navegador del usuario.
2. **Sin backend ni cuentas propias en el MVP:** la extensión no requiere registro, no crea perfiles de usuario, no envía el contenido del carrito a servidores propios ni a terceros, y no incorpora analítica ni telemetría.
3. **Bajo acción explícita del usuario:** la extensión permanece en modo lectura por defecto y no inspecciona pestañas en segundo plano ni intercepta tráfico de red sin acción explícita del usuario.
4. **Minimización y caducidad:** solo se guarda en almacenamiento local del navegador (`chrome.storage.local`) el estado estrictamente necesario para operar y sobrevivir a la suspensión del service worker MV3, con caducidad definida y borrado completo en un clic.

---

### Actualización sobre el puente local opcional MCP (26/12/2026)

El modo **Solo navegador** sigue siendo el predeterminado. Al activar explícitamente el puente, el panel envía el análisis al interlocutor local (`127.0.0.1`/`localhost`). Además del resumen de ganadores ya disponible, `get_cart_evidence` devuelve únicamente las referencias comerciales de líneas seleccionadas y sus candidatos, estado de cobertura, procedencia, hora de consulta y enlaces directos sin parámetros de seguimiento; no expone la huella de la cesta, la carga HTTP ni las líneas sin seleccionar. `review_catalog_candidate` evalúa datos de ficha aportados por agente/usuario sin consulta, almacenamiento adicional o modificación de la cesta. No se debe aportar información de sesión, dirección, campos personalizados ni pago. El resultado compartido caduca a los cinco minutos, al sustituir o limpiar el análisis o al cerrar el proceso; las copias que ya haya recibido un cliente MCP se rigen por la configuración de ese cliente. Las tandas explícitas de catálogo de AliExpress conservan en memoria un solo contexto por instancia del proveedor: huella criptográfica de la petición (no el cuerpo HTTP), origen de extensión, identificador aleatorio, estado y candidatos públicos de cada consulta efectivamente realizada. La caducidad es absoluta de cinco minutos. No se conserva el carrito completo ni se aceptan resultados de caché del cliente; cada nueva lectura comprueba que las partidas siguen iguales. Los cambios de contexto o el borrado invalidan la tanda y nunca se hacen peticiones automáticas por el temporizador. El aviso del panel y el README reflejan esta transferencia optativa. El catálogo configurado puede recibir consultas de productos: se priorizan únicamente términos de SKU comercial de una lista restringida y con modelo ya visible en el título, nunca grabados ni texto de personalización. `compare_checkout_evidence` compara tres cotizaciones y partidas comerciales aportadas para una sustitución exacta y revisión vigente; no autentica, abre o guarda el checkout ni solicita dirección, sesión o pago. No se incorporan permisos ni conexiones nuevos. En `externalSearch` se facilitan destinos públicos de búsqueda asistida, sin abrirlos ni transmitir consultas; referencia comercial mínima o portada, sin texto personalizado. Las revisiones multitienda `review_external_candidate` y `compare_multistore_checkout` no almacenan candidatos extra ni escriben carritos, y aceptan datos de producto y vendedor comercial aportados, no nombres ni identificadores del comprador. Los detalles Browse opcionales usan exclusivamente ID REST de candidato ya recibido, con el mismo límite de llamadas y caché de datos comerciales permitidos; no se envían códigos postales, dirección ni contexto de comprador.

## 2. Inventario de datos tratados y datos prohibidos

### 2.1. Datos tratados localmente en el MVP (`chrome.storage.local`)

| Categoría de dato | Campos concretos (`types.ts`) | Finalidad | ¿Sale del dispositivo? | Retención / TTL |
|---|---|---|---|---|
| **Preferencias y restricciones del usuario** | `UserConstraints` (`exactMatchesOnly`, `minSellerRating`, `maxDeliveryDate`, `lockedLineIds`, `includeEuWarehouses`, `minSavingsCents`, `enabledMarketplaces`, `ownedMemberships`) | Recordar los filtros elegidos por el usuario entre sesiones y al suspenderse el service worker. | **No** | Hasta modificación, borrado manual o desinstalación. |
| **Snapshot mínimo del carrito** | `CartSnapshot` / `CartLine` (`lineId`, `marketplaceId`, `productId`, `skuId`, `sellerId`, `title`, `variant`, `quantity`, `selected`, `url` limpia, `unitPriceCents`, `gtin`/`mpn`/`brand`, `imageUrl`) | Mostrar el carrito analizado, compararlo y detectar cambios de contexto antes de aplicar sugerencias. | **No** | **Máximo 24 horas** (o invalidación inmediata al iniciar un nuevo análisis / cambiar selección o mercado). |
| **Ofertas comparadas** | `Offer` (ofertas añadidas manualmente por URL o mediante adaptador autorizado, con `retrievedAt` y `evidence`) | Comparar alternativas en AliExpress, Amazon.es y otros comercios habilitados. | **No** | **Máximo 24 horas** (cumple además la regla de frescura de 24 h exigida por APIs comerciales como Amazon). |
| **Cotizaciones observadas o estimadas** | `Quote` (`totalCents`, desglose numérico, `includedInTotal`, `groups`, `fingerprint` técnico sin PII, `observedAt`) | Calcular totales por pedido y verificar cambios de precio. | **No** | **Máximo 24 horas** (invalidación inmediata si cambia el `fingerprint` de cesta o contexto). |
| **Estado de transacción local (cuando A6 esté habilitado)** | Plan de cambios y registro de estado (`pending` / `applied` / `verified` / `failed`) | Recuperación ante error o suspensión del service worker y restauración asistida (§8). | **No** | **Máximo 24 horas** tras finalizar/cancelar la operación (o borrado manual inmediato). |

### 2.2. Datos NUNCA leídos, solicitados ni almacenados (prohibición absoluta)

Conforme a `docs/ESPECIFICACION.md` §5.3, §8 y §9, la extensión **jamás** debe leer, registrar en logs, incluir en `fingerprint`, guardar en `chrome.storage` ni enviar fuera del navegador:
- Contraseñas, credenciales de acceso ni claves privadas.
- Cookies de sesión, tokens de autenticación (`Bearer`, OAuth, CSRF/XSRF) ni cabeceras HTTP de autenticación.
- Datos bancarios o de pago (números de tarjeta, CVV, IBAN, monederos, PayPal).
- Datos identificativos o de contacto del usuario (nombre y apellidos, dirección postal completa, correo electrónico, teléfono, NIF/DNI, identificador de cuenta/comprador).
- Historial de navegación fuera de la pestaña donde el usuario activa expresamente el análisis.

---

## 3. Retención local y mecanismo de borrado (AC08)

1. **Caducidad automática (TTL):**
   - Al arrancar el service worker o abrir el Side Panel, la extensión purga automáticamente todo snapshot, oferta temporal, cotización o registro de transacción con antigüedad superior a **24 horas**.
   - El `fingerprint` de sesión solo resume elementos técnicos de la cesta (líneas/SKU/cantidades, selección, mercado, contexto promocional/logístico), sin identificadores personales ni tokens.
2. **Borrado manual en un paso:**
   - El Side Panel debe incluir un control visible **«Borrar datos locales»** que ejecute `chrome.storage.local.clear()` (y limpie cualquier estado en memoria del service worker), con confirmación de borrado completado.
   - Debe ofrecerse también borrado selectivo del análisis actual sin perder las preferencias de usuario si este lo prefiere.
3. **Borrado automático al desinstalar:**
   - Al desinstalar la extensión en Chrome, el navegador elimina íntegramente el área `chrome.storage.local` asociada a la extensión sin dejar residuos en servidores externos (ya que no existen en el MVP).
4. **Verificación (AC08):**
   - La suite de pruebas debe incluir una prueba automatizada de borrado local que confirme que tras invocar la limpieza no permanecen snapshots, ofertas ni cotizaciones en almacenamiento, y una comprobación de que el paquete compilado (`dist/`) y los logs no contienen secretos ni PII.

---

## 4. Permisos Manifest V3 mínimos y justificación

### 4.1. Permisos declarados en el MVP

| Permiso en `manifest.json` | Tipo | Justificación técnica y de producto (para Chrome Web Store) | Alcance efectivo y salvaguarda |
|---|---|---|---|
| `activeTab` | Obligatorio | Leer el DOM visible del carrito de AliExpress (o la ficha abierta por el usuario en modo asistido) únicamente cuando el usuario pulsa expresamente el botón de la extensión. | Acceso temporal limitado a la pestaña activa tras gesto del usuario; **no** concede acceso en segundo plano ni lectura de tráfico HTTP; no muestra avisos invasivos al instalar. [P1, P2] |
| `scripting` | Obligatorio | Inyectar bajo demanda el script del adaptador de lectura en la pestaña activa solo cuando el usuario solicita analizar el carrito o capturar una ficha asistida. | Solo código empaquetado localmente en la extensión; prohibido inyectar código remoto. [P2, P3] |
| `storage` | Obligatorio | Persistir localmente en `chrome.storage.local` las preferencias del usuario (`UserConstraints`), los snapshots/ofertas con TTL ≤ 24 h y el estado recuperable de tareas ante la suspensión del service worker MV3. | Datos estrictamente locales y no sensibles; borrado completo en un clic. [P2] |
| `sidePanel` | Obligatorio | Mostrar la interfaz de análisis, restricciones, comparativa multitienda y confirmación de acciones en el Panel Lateral nativo de Chrome. | Mantiene la UI separada del sitio web sin alterar ni imitar el diseño oficial de AliExpress. [P4] |
| `optional_host_permissions` | Opcional (en tiempo de ejecución) | Dominios específicos de cada comercio soportado (p. ej. `https://*.aliexpress.com/*`, `https://www.amazon.es/*`, `https://www.ebay.es/*`, `https://www.pccomponentes.com/*`), solicitados mediante `chrome.permissions.request()` únicamente si el usuario habilita dicha integración. | No exigir permisos de Amazon ni de otros comercios a quien solo utilice AliExpress; revocables desde Chrome o desde los ajustes de la extensión. [P2] |

### 4.2. Permisos y prácticas explícitamente prohibidos en el MVP

| Elemento prohibido | Motivo |
|---|---|
| `<all_urls>`, `https://*/*`, `http://*/*` | Vulnera el principio de mínimo privilegio y provoca escrutinio/rechazo en Chrome Web Store. [P5] |
| `cookies` | Innecesario y prohibido por las reglas de seguridad (§8); la extensión nunca lee ni manipula cookies ni sesiones. |
| `debugger` | Innecesario en producto; la inspección de red de Fase 0 se realiza manualmente por el operador en DevTools (§5.1). |
| `history`, `bookmarks`, `browsingData`, `webRequest` | Exceden la finalidad única de la extensión. |
| `eval`, `new Function`, scripts remotos | Prohibidos por Manifest V3 y la política de seguridad de Chrome Web Store. [P3] |
| Secretos de API en el paquete MV3 | Cualquier clave secreta en una extensión cliente queda expuesta públicamente; prohibido (§5.1). |

---

## 5. Cumplimiento RGPD, LOPDGDD y LSSI-CE (España / UE)

### 5.1. Marco RGPD (Reglamento (UE) 2016/679) y LOPDGDD (LO 3/2018)
- **Tratamiento exclusivamente en el dispositivo del usuario (MVP):** en el MVP local-first, el desarrollador no recibe, recoge, aloja ni accede a datos personales de los usuarios; tampoco existen encargados de tratamiento ni transferencias internacionales de datos.
- **Principios aplicados por diseño (art. 5 y art. 25 RGPD):**
  - *Limitación de la finalidad:* únicamente analizar y comparar la cesta a petición del usuario.
  - *Minimización:* solo datos de producto/precio/oferta y preferencias; exclusión de PII y datos financieros (§2.2).
  - *Limitación del plazo de conservación:* TTL ≤ 24 h para snapshots/ofertas/cotizaciones.
- **Transparencia y derechos del interesado (arts. 12–22 RGPD):** la extensión informará claramente antes de usarla (en la ficha y en el Side Panel) de que el procesamiento es local, qué datos se guardan en el navegador y cómo borrarlos al instante. Al residir todos los datos en el propio dispositivo, el usuario ejerce de forma inmediata y autónoma el acceso, rectificación y supresión desde el Side Panel.
- **Condición para cualquier evolución futura con backend (post-MVP):** si en una fase posterior se añade un proxy backend opcional para firmar llamadas a APIs oficiales (p. ej. eBay Browse API), dicho proxy deberá diseñarse bajo minimización estricta —recibiendo únicamente consultas técnicas de producto (GTIN/MPN/término normalizado y mercado), **nunca** el carrito completo, ni direcciones, ni identificadores de sesión o usuario— y requerirá actualizar esta política, definir base jurídica (art. 6 RGPD), plazo de conservación de logs y canal de ejercicio de derechos antes de activarse.

### 5.2. Artículo 22.2 de la LSSI-CE (criterio AEPD sobre almacenamiento local)
- El art. 22.2 de la Ley 34/2002 (LSSI-CE) regula el almacenamiento y recuperación de datos en equipos terminales, abarcando cookies y tecnologías equivalentes como `localStorage` y `chrome.storage`. [P8]
- Conforme al art. 22.2 LSSI-CE y las guías de la AEPD, el almacenamiento estrictamente técnico y necesario para prestar un servicio **expresamente solicitado por el usuario** (como guardar las preferencias y el estado operativo local de una extensión que el usuario instaló y accionó deliberadamente) está **exento del consentimiento de cookies no técnicas**, **pero sigue sujeto al deber de transparencia** (informar qué almacena, con qué finalidad y durante cuánto tiempo). [P8]
- **Línea roja:** incorporar analítica de terceros, huella digital (*fingerprinting*) o cookies publicitarias/de afiliación en segundo plano rompería esta exención y queda expresamente prohibido en el MVP.

---

## 6. Requisitos de Chrome Web Store (preparación M5 / M6)

| Política de Chrome Web Store | Requisitos aplicables | Cumplimiento en AliCart Optimizer |
|---|---|---|
| **Finalidad única (Single Purpose)** [P5] | La extensión debe tener un único propósito claro y comprensible, sin empaquetar utilidades ajenas. | Propósito único declarado: *«Analizar el carrito del usuario en AliExpress y comparar alternativas equivalentes en comercios habilitados para evaluar el coste total de compra sin realizar pedidos ni pagos»*. |
| **Privacidad de Datos de Usuario y Uso Limitado (Limited Use)** [P5, P6] | Recoger solo datos estrictamente necesarios para la finalidad declarada; prohibido vender datos, usarlos para publicidad personalizada, brokers o solvencia; declarar con precisión las prácticas en la pestaña *Privacy Practices* del Developer Dashboard, incluso si el dato es solo local. | En el MVP se declara recopilación nula hacia servidores externos y tratamiento exclusivamente local de contenido de producto bajo acción del usuario, sin lectura humana ni transferencia a terceros. |
| **Permisos mínimos** [P2, P5] | Solicitar el conjunto más estrecho posible de permisos y justificar cada uno en el Developer Dashboard. | `activeTab`, `scripting`, `storage`, `sidePanel` + `optional_host_permissions` por comercio (§4.1). |
| **Requisitos Manifest V3** [P3] | Prohibido código remoto ejecutable, ofuscación maliciosa y uso de `eval`; gestión explícita de suspensión del service worker. | Bundle local verificable construido con Vite + TypeScript; estado persistido en `chrome.storage.local`. |
| **Política de Afiliación (Affiliate Ads)** [P7] | *(Solo si se monetiza en el futuro; **desactivado en el MVP**.)* Exige: (1) divulgación destacada en la ficha de Chrome Web Store, antes de instalar y dentro de la UI; (2) **beneficio directo y transparente** para el usuario; (3) acción pertinente del usuario antes de incluir enlaces; (4) prohibición absoluta de inyectar/modificar enlaces o cookies de afiliado silenciosamente en segundo plano. | **MVP sin afiliación ni monetización.** Si se añade en el futuro: divulgación obligatoria, ranking estrictamente independiente de comisiones, sin inyección silenciosa y previa validación contractual con cada comercio (en particular, Amazon Associates prohíbe extensiones sin permiso escrito). |
| **Propiedad intelectual y no suplantación** [P5] | Prohibido usar marcas registradas o diseños que induzcan a creer que la extensión es oficial de una plataforma. | UI propia en el Side Panel que no imita a AliExpress (§4). **Acción pendiente antes de M6:** revisar el nombre provisional *«AliCart Optimizer»* (prefijo «Ali») para evitar conflictos de marca con AliExpress. |

---

## 7. Checklist de verificación previa a M5 / M6

- [ ] `manifest.json` contiene únicamente `activeTab`, `scripting`, `storage`, `sidePanel` y `optional_host_permissions` acotados.
- [ ] Cero referencias a `<all_urls>`, `cookies`, `debugger`, `eval`, `new Function` o carga de scripts remotos.
- [ ] Cero secretos, tokens, cookies o PII en código fuente, `dist/`, fixtures y logs (AC08).
- [ ] Botón «Borrar datos locales» funcional y cubierto por test automatizado; caducidad ≤ 24 h verificada.
- [ ] Política de privacidad pública redactada y enlazada si se publica en Chrome Web Store (M6), coherente con la pestaña *Privacy Practices*.
- [ ] Validación de nombre/logotipo sin confusión de marca antes de distribución pública.

---

## 8. Fuentes primarias consultadas (fecha de consulta: 2026-11-25)

- **[P1]** Chrome for Developers — `activeTab` y scripts bajo demanda: https://developer.chrome.com/docs/extensions/get-started/tutorial/scripts-activetab *(consultado el 2026-11-25)*.
- **[P2]** Chrome for Developers — Declaración de permisos y `optional_host_permissions`: https://developer.chrome.com/docs/extensions/develop/concepts/declare-permissions *(consultado el 2026-11-25)*.
- **[P3]** Chrome Web Store — Requisitos Manifest V3: https://developer.chrome.com/docs/webstore/program-policies/mv3-requirements *(consultado el 2026-11-25)*.
- **[P4]** Chrome for Developers — API Side Panel: https://developer.chrome.com/docs/extensions/reference/api/sidePanel *(consultado el 2026-11-25)*.
- **[P5]** Chrome Web Store — Developer Program Policies (Single Purpose, Permissions, User Data, Limited Use): https://developer.chrome.com/docs/webstore/program-policies/ *(consultado el 2026-11-25)*.
- **[P6]** Chrome Web Store — Developer Dashboard Privacy Practices: https://developer.chrome.com/docs/webstore/cws-dashboard-privacy *(consultado el 2026-11-25)*.
- **[P7]** Chrome Web Store — Affiliate Ads Policy: https://developer.chrome.com/docs/webstore/program-policies/affiliate-ads *(consultado el 2026-11-25)*.
- **[P8]** Agencia Española de Protección de Datos (AEPD) — RGPD y Guía sobre el uso de cookies / art. 22.2 LSSI-CE: https://www.aepd.es *(consultado el 2026-11-25)*.
