# Kit de lanzamiento para El Reto X (`@adrian_dev`) — TrimCart

> **Qué se puede publicar:** las cifras de checkout son cotizaciones manuales reales en España, no compras, ni resultados automáticos de TrimCart. El panel compara importes conocidos; los ejemplos de la extensión llevan la etiqueta **SINTÉTICO**. **Nivel fiscal C:** no se deducen códigos HS/NC/TARIC ni grupos por vendedor.
>
> **Contraste con precio y portes controlados (26/12/2026):** BB (dos unidades de B) frente a AB (una de cada anuncio/vendedor). Mismo subtotal **34,58 €**, mismo **envío gratis**; totales **40,63 € frente a 46,68 €**. Los **6,05 € exactos** corresponden íntegramente a la diferencia en «Gastos de importación estimados» (6,05 € frente a 12,10 €). AA y AB se repitieron; BB se leyó una vez. [Tabla de siete lecturas y límites](ENSAYO-REAL-ALIEXPRESS-2026-12-26.md).

---

## 1. Hilo principal en español (para el reto de `@adrian_dev`)

### Tuit 1 (Gancho + vídeo tráiler nativo 1080p — SIN enlace externo para no frenar el alcance)
```text
Para el reto de @adrian_dev:

Con 108,34 € en piezas, el checkout de AliExpress España me mostró 36,30 € de importación estimada. No hice el pedido.

Monté TrimCart: extensión de Chrome + servidor MCP de código abierto para comparar ofertas sin inventarse tasas.

Tráiler:
```

### Tuit 2 (La prueba real en checkout — dato verificable)
```text
España, 14/12/2026: dos módulos anunciados como BME280.

Dos vendedores: 16,71 € total; 12,09 € de importación estimada.
Un anuncio: 10,41 €; 6,04 € de importación.

Los 6,30 € de diferencia son 6,05 € de importación y 0,25 € de piezas. No vimos códigos HS.
```

### Tuit 3 (Por qué NO es un wrapper de LLM)
```text
El motor NO usa un LLM para las cuentas.

No quiero que cambie un ESP32 por un ESP8266, asuma Prime ni invente el envío gratis.

@cp/core trabaja en céntimos enteros: envío ausente ≠ 0 €, 5 V ≠ 3,3 V y pack ×2 ≠ ×1. Búsqueda acotada. 202 pruebas unitarias/de integración.
```

### Tuit 4 (Extensión Solo navegador + servidor MCP para agentes)
```text
El mismo motor corre en dos sitios:

1. Extensión Chrome MV3: lee tu cesta al pedírselo, muestra avisos de importación y captura fichas compatibles. Los enlaces a ofertas UE no certifican el origen.
2. Servidor MCP (stdio + --extension) para Claude, Cursor y Codex.
```

### Tuit 5 (Privacidad y transparencia radical)
```text
Privacidad y límites de TrimCart:

- Permisos MV3 mínimos: activeTab, scripting, storage, sidePanel.
- No lee cookies ni pulsa pedir o pagar.
- Nivel fiscal C: no calcula aranceles ni promete que ahorres impuestos. Tú contrastas los totales en el checkout.
- Código abierto MIT.
```

### Tuit 6 (Landing + GitHub + CTA)
```text
Código abierto (MIT), landing interactiva con nuestra nueva mascota y ZIP listo para Chrome:

Repo: https://github.com/seryio2004/trimcart
Landing: <URL_LANDING>

¿Qué tienda europea añadirías después de AliExpress, eBay UE, Amazon.es y PcComponentes?
```

### Tuit 7 (Control del 26/12 + evidencia para quien quiera reproducirlo)
```text
España, 26/12: 2 módulos BME280 3,3 V anunciados. Subtotal 34,58 €, envío gratis en ambas cestas.

2 del anuncio B: 40,63 €. Uno de A y otro de B: 46,68 €. Los 6,05 € de diferencia estaban en la importación estimada. Cotización manual, no compra.

https://github.com/seryio2004/trimcart/blob/main/docs/ENSAYO-REAL-ALIEXPRESS-2026-12-26.md
```

---

## 2. Alternativa en inglés (alcance internacional)

### Tweet 1 (Hook + native trailer — NO external link)
```text
My AliExpress Spain checkout showed €36.30 in estimated import charges on €108.34 of goods. I didn't place the order.

I built TrimCart: an open-source Chrome extension + MCP server to compare cart totals. It doesn't calculate customs duties or guarantee tax savings.

Trailer:
```

### Tweet 2 (Real checkout proof)
```text
Spain, Dec 26: two modules advertised as BME280 3.3 V. Same €34.58 subtotal and free shipping.

Two from one listing: €40.63. One from each of two sellers: €46.68. All €6.05 of the gap was in quoted import charges. Manual checkout test, no order; no HS codes observed.
```

### Tweet 3 (Deterministic core, not an LLM wrapper)
```text
No LLM does the math. I want to compare ESP32 with ESP32, not ESP8266, without assuming Prime or free shipping.

@cp/core uses integer cents: missing shipping ≠ €0, 5 V ≠ 3.3 V, a two-pack ≠ one. Bounded beam search on large carts; 202 unit/integration tests.
```

### Tweet 4 (Chrome MV3 + MCP + Privacy + Repo)
```text
Same engine in two places:
- Chrome MV3: zero-setup local mode, activeTab read, no cookies, offer capture from supported product pages.
- stdio MCP server (--extension bridge) for Claude, Cursor & Codex.

Open source (MIT):
https://github.com/seryio2004/trimcart
```

---

## 3. Activos generados para el Reto X

Las rutas de vídeo y landing son de producción local, no entregables de este repositorio. Antes de publicar, revisar los rótulos y la locución con el mismo criterio que el hilo: «cotización», no «pagué», y ninguna tarifa fija deducida por vendedor. Comprobar también en el borrador de X los enlaces y el límite de caracteres antes de publicar. Una cifra histórica no es un resultado automático del panel.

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
- **Social Preview:** tras comprobar sus cifras y rótulos, subir `landing/assets/og-trimcart.png` en *Settings → General → Social preview*.

---

## 5. Checklist antes de publicar

- [ ] Distinguir en pantalla la demo SINTÉTICA del ensayo manual; no ilustrar la cifra real como si la hubiera descubierto el panel. No publicar materiales cuya versión no se haya revisado.
- [ ] Adjuntar `trailer/salida/trimcart-trailer.mp4` al Tuit 1 (y `trailer/salida/portada-x.png` si el editor de X permite elegir portada).
- [ ] (Opcional) Si quieres versión con voz en off como SynthDojo/Gantry, ejecutar `ELEVENLABS_API_KEY=... node trailer/scripts/voz.mjs graba` y remezclar/re-renderizar con `trailer/scripts/musica.py` + `trailer/scripts/pelicula.sh`.
- [ ] Desplegar `landing/` y sustituir `<URL_LANDING>` en el Tuit 6 y en los `og:url` / `canonical` si usas dominio propio.
- [ ] Verificar con el Card Validator / borrador de X que carga `og-trimcart.png` sin cortar el titular.
- [ ] Comprobar que `git status` no tiene `.env` ni claves rastreadas.
- [ ] Publicar entre 10:00–12:00 CET o 16:00–18:00 CET (máximo solape España + LATAM/US tech).
