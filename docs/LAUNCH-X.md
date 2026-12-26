# Lanzamiento de TrimCart en X

Lanzamiento propio, con el inglés como idioma principal y el español como alternativa. Cada bloque cabe en 280 caracteres.

**Reglas de rigor**
- Las cifras de checkout son cotizaciones hechas a mano en España, sin comprar. No las encontró TrimCart por sí solo.
- No repartir el importe de importación en «tasas»: AliExpress solo muestra el total. No se vieron códigos HS/NC/TARIC. **Nivel fiscal C.**
- La búsqueda automática no ha demostrado todavía un ahorro de principio a fin. El flujo con agente es asistido.
- Los ejemplos del panel llevan la etiqueta **SINTÉTICO**.

Fuentes: [cotizaciones del 26/12](ENSAYO-REAL-ALIEXPRESS-2026-12-26.md), [prueba de catálogo](ENSAYO-CATALOGO-REAL-18-LINEAS-2026-12-26.md) y [ensayo del 14/12](discovery.md#81-resultados-medidos-eur).

## 1. English thread

### 1 · Hook + native video (`trimcart-trailer-en.mp4`, no link)
```text
€108 of parts from AliExpress. Then the checkout added €36.30 in estimated import charges.

So I built TrimCart: a free, open-source Chrome extension that helps you compare your cart before you pay.

Sound on 🔊
```

### 2 · The checkout test
```text
I compared two baskets by hand, same day, nothing bought:

Two sellers: €46.68
One listing: €40.63

Same €34.58 subtotal. Free shipping on both. The whole €6.05 gap was in the import charges AliExpress estimated.

You only see it if you compare totals.
```

### 3 · Cheap is not the same
```text
My favourite test: the catalogue found "our" DHT22 sensor for €0.77.

It was a DHT11.

TrimCart won't treat a cheap lookalike as a match. Variant, pack and condition must agree. And if shipping is unknown, it stays pending. It's never €0.
```

### 4 · How it works
```text
- One click reads your AliExpress Spain cart, inside Chrome
- Capture an offer from another store, check it, and the total updates
- No LLM does the math: it's plain code, in whole cents
- No cookies read, no orders placed
- English and Spanish
```

### 5 · Agents
```text
Got an AI agent? TrimCart has a local MCP server.

With your permission, the agent looks at product pages. TrimCart checks that the variant, pack and stock it reports match your cart.

You have the last word.
```

### 6 · Honest limits
```text
What it doesn't do yet:

- Calculate customs duties
- Prove automatic savings end to end: in a real test with 18 listings, it confirmed 0 equivalent alternatives
- Search catalogues without your own API keys

I'd rather say it than fake a "-38%" badge.
```

### 7 · Links + goal
```text
Free and MIT licensed.

Site: https://trimcart.continuousdisintegration.com
Code: https://github.com/seryio2004/trimcart

If it reaches 100 ★, I'll consider the Chrome Web Store and hosting the API, so nobody needs their own keys.

Which store should I add next?
```

## 2. Hilo en español

### 1 · Gancho + vídeo nativo (`trimcart-trailer.mp4`, sin enlace)
```text
108 € en piezas de AliExpress. Y el checkout sumó 36,30 € de importación estimada.

Así que hice TrimCart: una extensión de Chrome gratuita y de código abierto para comparar tu cesta antes de pagar.
```

### 2 · La prueba en el checkout
```text
Comparé dos cestas a mano, el mismo día y sin comprar:

Dos vendedores: 46,68 €
Un solo anuncio: 40,63 €

Mismo subtotal (34,58 €) y envío gratis en las dos. Los 6,05 € de diferencia estaban en la importación estimada.

Solo se ve si comparas totales.
```

### 3 · Barato no es igual
```text
Mi prueba favorita: el catálogo encontró «nuestro» sensor DHT22 por 0,77 €.

Era un DHT11.

TrimCart no da por bueno un parecido barato: variante, pack y estado deben coincidir. Y si falta el envío, queda pendiente. Nunca es 0 €.
```

### 4 · Cómo funciona
```text
- Un clic lee tu cesta de AliExpress España, dentro de Chrome
- Captura una oferta de otra tienda, revísala y rehace el total
- Las cuentas no las hace un LLM: es código, en céntimos enteros
- No lee cookies ni hace pedidos
- En español e inglés
```

### 5 · Agentes
```text
¿Usas un agente de IA? TrimCart trae un servidor MCP local.

Con tu permiso, el agente mira las fichas. TrimCart comprueba que la variante, el pack y el stock que aporta cuadran con tu cesta.

Tú tienes la última palabra.
```

### 6 · Límites
```text
Lo que todavía no hace:

- Calcular aranceles
- Demostrar ahorro automático de principio a fin: en una prueba real con 18 anuncios confirmó 0 alternativas equivalentes
- Buscar en catálogos sin tus propias claves de API

Prefiero decirlo.
```

### 7 · Enlaces + meta
```text
Gratis y con licencia MIT.

Web: https://trimcart.continuousdisintegration.com/es/
Código: https://github.com/seryio2004/trimcart

Si llega a 100 ★, me plantearé la Chrome Web Store y alojar la API para que nadie necesite sus claves.

¿Qué tienda añado?
```

## 3. Material

| Pieza | Dónde está |
| --- | --- |
| Vídeos 1080p (EN y ES) y portadas | Portátil, `trailer\salida\` (fuera de Git) |
| Copias web 720p | `landing/assets/trimcart-trailer{-en,}-720p.mp4` |
| Tarjetas para compartir | `landing/assets/og-trimcart{-en,}.png` (1200×630) |
| Imágenes del README | `docs/trimcart-{hero,customs}{-en,}.png` |

## 4. GitHub

- **Description:** `Open-source Chrome extension + MCP server to compare AliExpress Spain carts before you pay. Whole cents, no cookies, no orders.`
- **Website:** `https://trimcart.continuousdisintegration.com`
- **Topics:** `chrome-extension`, `mcp`, `aliexpress`, `price-comparison`, `typescript`, `open-source`
- **Social preview:** `landing/assets/og-trimcart-en.png`

## 5. Antes de publicar

- [ ] La web responde en el dominio, en inglés y en `/es/`, y reproduce los dos tráileres.
- [ ] La tarjeta se ve bien al pegar el enlace en un borrador de X.
- [ ] Vídeo subido como archivo nativo en el primer mensaje, con su portada.
- [ ] El ZIP o los pasos de instalación funcionan desde un clon limpio.
