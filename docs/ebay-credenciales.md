# Guía paso a paso: credenciales de eBay Developers Program (`apps/api`)

- **Última actualización y fecha de consulta de fuentes primarias:** 2026-11-25
- **Aplicación:** AliCart Optimizer (`apps/api`, servidor proxy local en `127.0.0.1:8787`)
- **API utilizada:** eBay **Browse API** (`GET /buy/browse/v1/item_summary/search`) con autenticación **OAuth 2.0 `client_credentials`** (`scope: https://api.ebay.com/oauth/api_scope`)

> **Importante:** Las credenciales de eBay son personales e intransferibles y requieren aceptar el *eBay Developers Program API License Agreement*. Ningún agente ni script crea cuentas ni acepta condiciones en tu nombre; debes completar este registro personalmente.

---

## 1. Requisitos previos y advertencia de seguridad

Antes de empezar, ten presentes estas reglas de seguridad del proyecto:

- **El archivo `apps/api/.env` NUNCA se versiona en Git ni se comparte** (ni en repositorios, ni en capturas de pantalla, ni en chats o incidencias). El `.gitignore` de la raíz ya ignora `.env*`, pero comprueba siempre `git status` antes de hacer cualquier commit.
- **Nunca pongas `EBAY_CLIENT_SECRET` ni tokens OAuth dentro de `apps/extension/`.** La extensión Chrome MV3 se ejecuta en el navegador del usuario y su código puede inspeccionarse; por seguridad y por contrato con eBay, el secreto debe residir exclusivamente en el proceso local `apps/api`.
- **Si alguna vez expones tu `Cert ID (Client Secret)` por accidente**, revócalo o genera uno nuevo de inmediato desde el portal de eBay (`Application Keys`) y actualiza tu `apps/api/.env`.
- Sin credenciales configuradas, `apps/api` sigue funcionando en modo **`synthetic`** (catálogo SINTÉTICO de demostración, sin realizar llamadas de red a eBay).

---

## 2. Paso 1 — Alta en eBay Developers Program

1. Abre el portal oficial de registro: [https://developer.ebay.com/signin?tab=register](https://developer.ebay.com/signin?tab=register) (o entra en [https://developer.ebay.com/](https://developer.ebay.com/) y pulsa **Register**).
2. Rellena tus datos de desarrollador (nombre, correo electrónico, nombre de usuario y contraseña).
3. Lee y acepta el **eBay Developers Program API License Agreement** ([https://developer.ebay.com/join/api-license-agreement](https://developer.ebay.com/join/api-license-agreement)).
4. Completa la verificación de correo / cuenta que solicite el portal.
5. **Espera la validación de la cuenta:** según la documentación oficial de eBay, la aprobación de una cuenta nueva suele tardar alrededor de **1 día laborable** (en algunos casos es casi inmediata, pero puede requerir revisión manual).

---

## 3. Paso 2 — Crear los keysets de Sandbox y Production

Una vez iniciada sesión en [https://developer.ebay.com/](https://developer.ebay.com/):

1. En la barra superior derecha, abre el menú **Hi, \<tu nombre\>** (o **My Account**) y selecciona **Application Keys** (acceso directo: [https://developer.ebay.com/my/keys](https://developer.ebay.com/my/keys)).
2. Si es la primera vez que entras, indica un **título de aplicación** descriptivo (por ejemplo, `AliCart Optimizer Local`) y pulsa **Create a keyset**.
3. Verás dos secciones o entornos separados:
   - **Sandbox** (`api.sandbox.ebay.com`): entorno de pruebas con cuentas y catálogo de prueba (límites amplios para desarrollo, pero **no** contiene los anuncios reales de `ebay.es`; una búsqueda válida puede devolver `0` resultados reales).
   - **Production** (`api.ebay.com`): entorno real con el catálogo vivo de **`ebay.es` (`EBAY_ES`)**.
4. Crea primero el keyset de **Sandbox** para verificar la integración técnica sin fricción y, cuando quieras consultar precios reales de `ebay.es`, crea el keyset de **Production**.

> **Nota:** Los keysets de Sandbox y Production son completamente independientes. Una clave de Sandbox **solo** funciona con `EBAY_ENV=sandbox`, y una clave de Production **solo** funciona con `EBAY_ENV=production`.

---

## 4. Paso 3 — Localizar `App ID (Client ID)` y `Cert ID (Client Secret)`

Dentro de **Application Keys**, bajo cada entorno (**Sandbox** y **Production**), eBay muestra tres identificadores:

| Etiqueta en el portal de eBay | Variable en `apps/api/.env` | ¿Se usa aquí? | Confidencialidad |
| --- | --- | --- | --- |
| **App ID (Client ID)** | `EBAY_CLIENT_ID` | **Sí** | Identifica tu app (no es secreto público crítico, pero trátalo con cuidado) |
| **Cert ID (Client Secret)** | `EBAY_CLIENT_SECRET` | **Sí** | **Estrictamente confidencial** (equivalente a una contraseña; nunca en cliente ni en Git) |
| **Dev ID** | *(no se usa)* | No | Solo necesario en APIs legacy; Browse API con OAuth 2.0 no lo requiere |

- No necesitas generar un **User Token** ni configurar un **RuName** (OAuth Authorization Code): `apps/api` usa exclusivamente el flujo **OAuth 2.0 `client_credentials`** de aplicación para consultar catálogo público de Browse API, sin iniciar sesión con cuentas de comprador/vendedor de eBay.

---

## 5. Paso 4 — Requisito obligatorio para Production: Marketplace Account Deletion o exención

Para cumplir normativas de privacidad (GDPR, CCPA, etc.), eBay exige que **toda aplicación con keyset de Production** esté suscrita a las **Marketplace Account Deletion / Closure Notifications** ([https://developer.ebay.com/marketplace-account-deletion](https://developer.ebay.com/marketplace-account-deletion)) **o haya declarado formalmente una exención (opt-out)**.

- Si creas un keyset de **Production** sin completar este paso, eBay suele dejar las claves de Production **deshabilitadas o marcadas como no conformes** hasta que configures un webhook o tramites la exención.

### Cómo solicitar la exención (si tu app NO guarda datos de usuarios de eBay)

Tal como está diseñado `apps/api` (ver ADR-0003 y `apps/api/src/ebay.ts`), el servidor local **no persiste ningún dato personal ni cuenta de usuarios de eBay**: únicamente consulta catálogo público vía Browse API y mantiene una caché volátil en memoria de 60 segundos con campos filtrados de oferta. Por tanto, puedes acogerte a la exención siguiendo estos pasos:

1. Inicia sesión en [https://developer.ebay.com/](https://developer.ebay.com/).
2. Ve al menú de tu cuenta (**Hi, \<tu nombre\>**) → **Alerts & Notifications** (o entra desde el aviso junto a tu keyset en **Application Keys**).
3. Asegúrate de estar en la pestaña o configuración de **Production**.
4. En las opciones de entrega de notificaciones de eventos (*Event Notification Delivery Method*), selecciona **Marketplace Account Deletion**.
5. Activa el interruptor **Not persisting eBay data** (o la opción de exención equivalente, *Exempted from Marketplace Account Deletion*).
6. En el cuadro de confirmación, pulsa **Confirm** / selecciona el motivo de exención **«I do not persist eBay data»**.
7. Si el formulario pide una breve explicación adicional, describe con veracidad el uso real (por ejemplo: *«Local personal price-comparison proxy querying public catalog listings via Browse API only; does not persist eBay user data or PII»*).
8. Pulsa **Submit**. El estado de cumplimiento del keyset de Production se actualizará y quedará habilitado.

> **Advertencia:** Declara la exención únicamente si efectivamente **no** almacenas datos de usuarios de eBay ni PII. Una declaración falsa puede conllevar la suspensión del keyset o de la cuenta de desarrollador. Si en una fase futura el proyecto persistiera datos de cuentas/usuarios de eBay, habría que retirar la exención e implementar el endpoint de notificación antes de guardar esos datos.

---

## 6. Paso 5 — Configurar `apps/api/.env`

1. Desde la raíz del repositorio, copia la plantilla `apps/api/.env.example` a `apps/api/.env`:

   ```bash
   cp apps/api/.env.example apps/api/.env
   ```

2. Abre `apps/api/.env` y rellena tus credenciales del entorno que quieras usar:

   ```dotenv
   # Copiar a apps/api/.env (ignorado por git). Nunca incluir secretos en la extensión.
   EBAY_CLIENT_ID=TU_APP_ID_CLIENT_ID
   EBAY_CLIENT_SECRET=TU_CERT_ID_CLIENT_SECRET
   EBAY_ENV=sandbox
   EBAY_MARKETPLACE_ID=EBAY_ES
   ```

### Significado de cada variable

- **`EBAY_CLIENT_ID`**: pega aquí tu **App ID (Client ID)** de Sandbox o de Production.
- **`EBAY_CLIENT_SECRET`**: pega aquí tu **Cert ID (Client Secret)** del **mismo** entorno que `EBAY_CLIENT_ID`.
- **`EBAY_ENV`**:
  - `sandbox` *(valor por defecto si se omite o se escribe otro valor)* → apunta a `https://api.sandbox.ebay.com`.
  - `production` → apunta a `https://api.ebay.com` (catálogo real).
- **`EBAY_MARKETPLACE_ID`**:
  - `EBAY_ES` *(valor por defecto)* → envía la cabecera `X-EBAY-C-MARKETPLACE-ID: EBAY_ES` para consultar eBay España. Debe seguir el formato `EBAY_*` en mayúsculas.

> **Comprobación de higiene Git:** ejecuta `git status` y verifica que `apps/api/.env` **no** aparece como archivo rastreado ni pendiente de subir. Nunca hagas `git add -f apps/api/.env`.

---

## 7. Paso 6 — Comprobar las credenciales con `npm run ebay:check -w apps/api`

Desde la raíz del proyecto, ejecuta:

```bash
npm run ebay:check -w apps/api
```

### Qué hace este comando

`apps/api/src/ebay-check.ts` lee `apps/api/.env`, solicita un token OAuth `client_credentials` (`https://api.ebay.com/oauth/api_scope`) y realiza **una única búsqueda de comprobación** en Browse API (`USB cable`, filtro `buyingOptions:{FIXED_PRICE}`), sin enviar ningún dato de carrito ni de usuario.

### Cómo interpretar la salida

1. **Credenciales válidas (`exit code 0`):**
   ```json
   {"mode":"ebay-api","env":"production","status":"ok","offers":3,"pricedOffers":3,"calls":2}
   ```
   - `calls: 2` corresponde a 1 llamada de token OAuth + 1 llamada de búsqueda Browse.
   - Si estás en `env: "sandbox"`, es normal obtener `"status":"ok"` con `"offers":0` o `"pricedOffers":0`, porque el catálogo Sandbox tiene pocos artículos de prueba en `EUR` para `EBAY_ES`. Lo que confirma que tus credenciales funcionan es `"mode":"ebay-api"` y `"status":"ok"`.

2. **Sin credenciales configuradas (`exit code 1`):**
   ```text
   Sin credenciales eBay: configurar EBAY_CLIENT_ID y EBAY_CLIENT_SECRET. No se ha llamado a la red.
   ```
   - Revisa que existe el archivo `apps/api/.env` (no solo `.env.example`) y que ambas variables tienen valor.

3. **Error de autenticación o entorno (`"status":"error"`, `exit code 1`):**
   Causas más frecuentes:
   - Mezclar claves de **Sandbox** con `EBAY_ENV=production` (o viceversa).
   - Claves de **Production** todavía deshabilitadas por no haber completado el paso 4 (**Marketplace Account Deletion** o su exención).
   - Espacios sobrantes o caracteres truncados al copiar `EBAY_CLIENT_ID` o `EBAY_CLIENT_SECRET`.
   - Cuenta de desarrollador todavía pendiente de aprobación inicial por parte de eBay.

---

## 8. Límites de cuota (5.000 req/día) y Application Growth Check

- **Cuota inicial por defecto en Production:** **5.000 llamadas/día** a nivel de aplicación para la **Browse API** ([https://developer.ebay.com/develop/get-started/api-call-limits](https://developer.ebay.com/develop/get-started/api-call-limits)).
- **Protecciones integradas en `apps/api`:**
  - Tope diario defensivo interno de **4.900 llamadas/día** (deja margen respecto a las 5.000 de eBay).
  - Presupuesto acotado por petición (máximo **5 llamadas** por búsqueda/análisis).
  - Caché en memoria de **60 segundos** de candidatos públicos y, si hay presupuesto, un detalle `getItem` por búsqueda sin caché; el token OAuth se reutiliza antes de su expiración. OAuth, búsqueda y detalle comparten las cinco llamadas. El comando de comprobación de credenciales usa un presupuesto de dos llamadas para no consultar detalles.
  - Enfriamiento temporal (*cooldown* de 60 s) si eBay devuelve error o límite alcanzado.
- **Cómo revisar tu consumo:**
  - En el portal de eBay Developers: sección **API Reports** de tu cuenta.
  - Programáticamente: método `getRateLimits` de la **Developer Analytics API**.
- **Cómo ampliar la cuota (*Application Growth Check*):**
  - Si en el futuro el uso legítimo se acerca al tope de 5.000 llamadas/día, puedes solicitar una ampliación **gratuita** completando el **Application Growth Check** desde tu panel de [developer.ebay.com](https://developer.ebay.com/).
  - En esa revisión eBay evalúa el cumplimiento del *API License Agreement* (incluidas las reglas de frescura de precios, aislamiento visual frente a contenido de terceros y custodia de claves), el uso eficiente de la API (caché, paginación/límites adecuados) y la necesidad técnica del volumen solicitado.

---

## 9. Fuentes primarias consultadas (2026-11-25)

- Registro en eBay Developers Program: https://developer.ebay.com/signin?tab=register
- Creación de cuenta y Application Keys: https://developer.ebay.com/api-docs/static/creating-edp-account.html · https://developer.ebay.com/my/keys
- OAuth 2.0 Client Credentials Grant: https://developer.ebay.com/api-docs/static/oauth-client-credentials-grant.html
- Marketplace Account Deletion / Closure Notifications: https://developer.ebay.com/marketplace-account-deletion
- API Call Limits y Application Growth Check: https://developer.ebay.com/develop/get-started/api-call-limits
- eBay Developers Program API License Agreement: https://developer.ebay.com/join/api-license-agreement
- Browse API (`item_summary/search`): https://developer.ebay.com/api-docs/buy/browse/resources/item_summary/methods/search

**Detalle de ficha:** [contrato Browse v1.20.4](https://developer.ebay.com/api-docs/master/buy/browse/openapi/3/buy_browse_v1_oas3.json) · [getItem](https://developer.ebay.com/api-docs/buy/browse/resources/item/methods/getItem). El detalle aporta referencias y aspectos si están presentes; lote y disponibilidad son estimaciones, no acreditan pack/stock exactos ni total de checkout. Implementación probada con fetch inyectado SINTÉTICO, no producción ni sandbox real.
