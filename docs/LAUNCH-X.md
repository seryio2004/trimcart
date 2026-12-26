# Kit de lanzamiento para El Reto X (`@adrian_dev`) — TrimCart

> **Tono:** directo, honesto, de builder en público, cifras reales medidas el 14/12/2026 en checkout de AliExpress España, cero humo, cero hashtags de relleno. Cada tuit está verificado en **≤ 280 caracteres** para publicar sin X Premium.

---

## 1. Hilo principal en español (para el reto de `@adrian_dev`)

### Tuit 1 (Gancho + vídeo tráiler nativo 1080p — SIN enlace externo para no frenar el alcance)
```text
Para el reto de @adrian_dev:

Pedí 108 € en piezas de AliExpress y aduanas UE me clavó 36,30 € en tasas (6 × 6,05 €).

Así que monté TrimCart: extensión Chrome + servidor MCP open-source que audita tu cesta, evita duplicar tasas y busca alternativas reales.

Tráiler:
```
*(279 chars)*

### Tuit 2 (La prueba real en checkout — dato verificable)
```text
Lo más loco que medí en checkout real en España (14/12/2026):

2× BME280 en 2 vendedores distintos: 12,09 € de tasas (16,71 € total)
2× BME280 en el MISMO anuncio: 6,04 € de tasas (10,41 € total)

Mismo sensor. 38 % más barato solo por no partir vendedores.
```
*(265 chars)*

### Tuit 3 (Por qué NO es un wrapper de LLM)
```text
El motor NO usa un LLM para las cuentas.

Un LLM te cambia un ESP32 por un ESP8266, asume Prime y se inventa el envío gratis.

@cp/core es TypeScript determinista en céntimos enteros: envío ausente ≠ 0 €, 5 V ≠ 3.3 V, pack ×2 ≠ ×1 y búsqueda beam con 184 tests.
```
*(271 chars)*

### Tuit 4 (Extensión Solo navegador + servidor MCP para agentes)
```text
El mismo motor corre en dos sitios:

1. Extensión Chrome MV3 (Solo navegador): lee tu cesta real de AliExpress España, avisa de tasas UE, captura cualquier ficha en 1 clic (JSON-LD) y enlaza almacenes UE.
2. Servidor MCP (stdio + --extension) para Claude, Cursor y Codex.
```
*(278 chars)*

### Tuit 5 (Privacidad y transparencia radical)
```text
Reglas de privacidad que no quise romper:

- permisos mínimos MV3 (activeTab, scripting, storage, sidePanel)
- cero cookies, cero scraping masivo, nunca toca checkout ni pagos
- nivel fiscal C honesto: no se inventa aranceles que no puede probar
- MIT open-source
```
*(269 chars)*

### Tuit 6 (Landing + GitHub + CTA)
```text
Código abierto (MIT), landing interactiva con nuestra nueva mascota y ZIP listo para Chrome:

Repo: https://github.com/seryio2004/trimcart
Landing: <URL_LANDING>

¿Qué tienda europea añadirías después de AliExpress, eBay UE, Amazon.es y PcComponentes?
```
*(259 chars con dominio corto)*

---

## 2. Alternativa en inglés (alcance internacional)

### Tweet 1 (Hook + native trailer — NO external link)
```text
EU customs now charges ~€6.05 per category on AliExpress orders under €150.

My €108 electronics cart had €36.30 in import fees.

So I built TrimCart: an open-source Chrome extension + MCP server that audits your cart and trims wasted fees.

Trailer below:
```
*(264 chars)*

### Tweet 2 (Real checkout proof)
```text
The crazy part I measured live at Spain checkout (Dec 14, 2026):

2× BME280 from 2 sellers: €12.09 in import fees (€16.71 total)
2× BME280 from the SAME listing: €6.04 in fees (€10.41 total)

Same exact sensor. 38% cheaper just by not splitting sellers.
```
*(261 chars)*

### Tweet 3 (Deterministic core, not an LLM wrapper)
```text
I didn't let an LLM do the math.

LLMs swap an ESP32 for an ESP8266, assume Prime, and hallucinate €0 shipping.

@cp/core is deterministic TypeScript in integer cents: missing shipping ≠ €0, 5V ≠ 3.3V, pack ×2 ≠ ×1, beam search, 184 unit tests + 11 Chromium E2E.
```
*(275 chars)*

### Tweet 4 (Chrome MV3 + MCP + Privacy + Repo)
```text
Same engine runs in two places:
- Chrome MV3 extension (zero-setup local mode, activeTab only, 0 cookies, 1-click JSON-LD offer capture)
- stdio MCP server (--extension bridge) for Claude, Cursor & Codex

MIT open-source:
https://github.com/seryio2004/trimcart
```
*(266 chars)*

---

## 3. Activos generados para el Reto X

| Activo | Ruta | Uso |
| --- | --- | --- |
| Tráiler 1080p 60 fps | `trailer/salida/trimcart-trailer.mp4` | Subir nativo en el Tuit 1 |
| Copia web 720p | `landing/assets/trimcart-trailer-720p.mp4` | Modal «Ver tráiler» en la landing |
| Portada del vídeo | `trailer/salida/portada-x.png` | Miniatura del vídeo en X (1920×1080) y poster del modal |
| Tarjeta social / OG | `landing/assets/og-trimcart.png` | `og:image` / `twitter:image` (1200×630) y Social Preview en GitHub |
| Mascota TrimCart (3 poses) | `landing/assets/mascot-{snip,inspect,wave}.png` | Landing, tráiler, tarjeta social y avatar |
| Imágenes del README | `docs/trimcart-hero.png`, `docs/trimcart-customs.png` | Portada visual del repositorio en GitHub |

---

## 4. Configuración recomendada del repositorio en GitHub

- **Description:** `Open-source Chrome MV3 extension + MCP server that audits AliExpress Spain carts, flags EU import fees, and compares verified offers in integer cents.`
- **Website:** URL donde despliegues `landing/` (Cloudflare Pages / GitHub Pages).
- **Topics:** `chrome-extension`, `mcp`, `aliexpress`, `price-comparison`, `eu-customs`, `typescript`, `open-source`
- **Social Preview:** subir `landing/assets/og-trimcart.png` en *Settings → General → Social preview*.

---

## 5. Checklist antes de publicar

- [ ] Adjuntar `trailer/salida/trimcart-trailer.mp4` al Tuit 1 (y `trailer/salida/portada-x.png` si el editor de X permite elegir portada).
- [ ] (Opcional) Si quieres versión con voz en off como SynthDojo/Gantry, ejecutar `ELEVENLABS_API_KEY=... node trailer/scripts/voz.mjs graba` y remezclar/re-renderizar con `trailer/scripts/musica.py` + `trailer/scripts/pelicula.sh`.
- [ ] Desplegar `landing/` y sustituir `<URL_LANDING>` en el Tuit 6 y en los `og:url` / `canonical` si usas dominio propio.
- [ ] Verificar con el Card Validator / borrador de X que carga `og-trimcart.png` sin cortar el titular.
- [ ] Comprobar que `git status` no tiene `.env` ni claves rastreadas.
- [ ] Publicar entre 10:00–12:00 CET o 16:00–18:00 CET (máximo solape España + LATAM/US tech).
