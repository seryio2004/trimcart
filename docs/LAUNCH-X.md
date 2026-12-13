# Kit de lanzamiento en X — AliCart Optimizer

**Objetivo:** Máxima visibilidad orgánica en X (comunidad dev / IA / makers / España-Europa) sin monetización.  
**Propuesta diferencial:** Un mismo motor económico determinista en TypeScript (`@cp/core`) que funciona **a la vez** como **Extensión de Chrome (MV3)** para humanos y como **Servidor MCP** para agentes de IA, permitiendo tanto optimizar un carrito entero como elegir cualquier producto y pulsar **«Opción más barata»** comparando AliExpress frente a otras tiendas.

---

## 3 ángulos de *hook* para elegir

### Opción A — Ángulo arquitectura IA + Dev (el más potente en X tech)
> He construido una herramienta open-source que funciona **a la vez como extensión de Chrome y como servidor MCP para Claude/Cursor**.
>
> Eliges cualquier producto (o tu carrito de AliExpress), pulsas un botón y te busca la opción más barata comparando AliExpress vs Amazon/eBay/otras tiendas.
>
> Lo interesante: **el LLM no suma ni un céntimo**. Todo el cálculo va en un motor determinista en TypeScript (céntimos enteros, optimización combinatoria, matching que descarta ESP8266 cuando pides un ESP32 y nunca asume que tienes Prime).
>
> 🎥 Demo de 25 s (Chrome a la izq, agente con MCP a la der) 👇

### Opción B — Ángulo ahorro real / Aranceles UE 2026 (el más potente en público general / makers)
> A partir de julio 2026 la UE añade 3 € por categoría aduanera (+2 € de gestión AEAT en noviembre) a paquetes <150 € de fuera de la UE.
>
> Comprar todo en AliExpress ya no siempre sale más barato.
>
> He hecho **AliCart Optimizer** (open-source, 0 €): extensión de Chrome + MCP para agentes. Le pasas un producto o tu carrito y te dice al céntimo qué comprar en AliExpress, qué en eBay/Amazon y qué ofertas son trampa (packs distintos, voltajes distintos, precios solo-Prime).
>
> Código y demo aquí 👇

### Opción C — Ángulo "Por qué no usar un LLM para comparar precios" (polémica sana / alto engagement)
> Le pedí a un LLM que comparara mi carrito de AliExpress con otras tiendas.
> - Confundió un ESP8266 de 3,90 € con un ESP32.
> - Metió un precio de Amazon Prime que no tengo.
> - Sumó mal los gastos de envío al dividir el pedido.
>
> Así que separé las responsabilidades: **motor determinista en TypeScript** para las matemáticas y el matching + **MCP** para que el agente solo orqueste + **extensión Chrome MV3** para usarlo a 1 clic.
>
> 100% open-source, cero scraping ilegal, cero acceso a cookies o pagos 👇

---

## Guion de vídeo corto (25 segundos, ideal sin audio o con subtítulos grandes)

| Segundo | Pantalla | Qué se ve | Texto en pantalla (subtítulo) |
| --- | --- | --- | --- |
| **0–4 s** | Chrome + Side Panel | Carrito de AliExpress con 4 productos (ESP32, cable USB-C, sensor BME280 3.3 V, multímetro) | *"¿Sale más barato dividir tu carrito entre tiendas?"* |
| **4–10 s** | Side Panel | Clic en **Analizar carrito** → aparece `Antes → Después`, ahorro en EUR y tarjetas de **trampas descartadas** (*ESP8266 ≠ ESP32*, *5 V ≠ 3.3 V*, *Pack de 2 ≠ 1*) | *"Rechaza clones falsos y calcula envío real al céntimo"* |
| **10–16 s** | Side Panel (modo producto libre) | Escribir un producto cualquiera y pulsar **«Opción más barata»** → compara AliExpress vs eBay/Amazon/manual y destaca el ganador con enlace directo | *"O elige cualquier producto → 1 clic → opción más barata"* |
| **16–23 s** | Claude / Cursor / terminal | Prompt: *"Busca la opción más barata para un sensor BME280 3.3V comparando AliExpress con otras tiendas"* → llamada MCP `compare_product` / `analyze_cart` → tabla Markdown limpia | *"Mismo motor, ahora como MCP para tu agente IA"* |
| **23–25 s** | Repo GitHub | `github.com/<usuario>/comparadorPrecios` + badges `Open Source · Chrome MV3 · MCP · 0 cookies` | *"Open-source. Link en el hilo 👇"* |

---

## Hilo sugerido (4 tuits cortos)

1. **Tuit 1 (Hook + Vídeo de 25 s):** usar Opción A, B o C + vídeo nativo subido a X (nunca enlace externo en el primer tuit para no penalizar alcance).
2. **Tuit 2 (Cómo funciona por dentro):** diagrama de `@cp/core` sirviendo a `apps/extension` y `apps/mcp`. Destacar 3 detalles técnicos que gustan a devs: céntimos enteros, ausencia ≠ 0, permisos MV3 mínimos (`activeTab`, sin `<all_urls>` ni `cookies`).
3. **Tuit 3 (Honestidad técnica):** explicar claramente qué es live (eBay Browse API vía proxy local) y qué es manual/asistido (Amazon prohíbe su API en extensiones; AliExpress sin scraping agresivo ni bypass de anti-bot). La transparencia técnica genera mucha confianza en X.
4. **Tuit 4 (Link al repo + CTA):** enlace a GitHub, cómo probarlo en 60 segundos y pregunta abierta (*"¿Qué otra tienda de España/UE añadirías primero como adaptador: PcComponentes, Miravia o Wallapop?"*).

---

## Checklist pre-publicación (obligatorio antes de tuitear)

- [ ] `apps/api/.env` **NO** está trackeado en git (`git status` limpio de secretos).
- [ ] `npm run typecheck && npm test && npm run build && npm run test:e2e` todo en verde.
- [ ] `comparador-precios-extension.zip` regenerado con `npm run package`.
- [ ] `apps/mcp` probado de extremo a extremo en al menos un cliente real (Claude Desktop / Cursor / Claude Code).
- [ ] En el vídeo y capturas queda visible la insignia `SINTÉTICO` donde se usen datos de demo (o `eBay API` si se graba con credenciales reales).
- [ ] Ninguna captura muestra direcciones personales, cookies, tokens ni datos de pago.
