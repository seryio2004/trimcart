# Validación de TrimCart por Dot

Valida la beta con la PR #9 integrada. Lee AGENTS.md, docs/ESTADO.md, docs/PLAN.md y docs/ESPECIFICACION.md. Usa el ZIP nuevo de las fases 1 y 2, con manifiesto 0.1.0, cuatro permisos y sin permisos de host opcionales. Si solo tienes el ZIP anterior, identifica la versión ensayada y marca pendiente la instalación del paquete nuevo. Registra el SHA-256 del archivo. Escribe solo un informe nuevo bajo docs/ y una entrada en ESTADO.md. Sin commits.

1. Instala el ZIP en un perfil limpio de Chrome. Prueba Solo navegador, sin claves, API ni MCP. Comprueba el ejemplo, la captura, una oferta manual, el bloqueo y el borrado de datos.
2. Con el operador presente y sesión autorizada, prueba una cesta real de 15–20 productos de AliExpress España. Contrasta selección, cantidades, variantes, packs, vendedores y tandas de cinco cuando haya catálogo disponible. Respeta pausas y límites.
3. Comprueba al menos una alternativa de Amazon.es, PcComponentes o eBay.es si hay acceso. Anota equivalencia, stock, vendedor, portes, descuentos y gastos pendientes. Prueba MCP si está disponible. Distingue lo encontrado por catálogo, agente y operador.
4. Si hay una alternativa exacta y el operador aporta cotizaciones, comprueba A/B/A sin comprar. A es el total original, B suma todos los pedidos necesarios y A repetida confirma estabilidad. Registra céntimos enteros. Si faltan costes o A cambia, no atribuyas ahorro. Un resultado sin ahorro también es válido.
5. Comprueba la recuperación ante un proveedor no disponible y la respuesta con cesta grande. Documenta tiempos, versiones, pasos reproducibles, resultados y bloqueos. Separa datos reales de SINTÉTICOS.

Nunca pidas ni pagues, ni leas cookies, tokens, contraseñas, direcciones o datos de pago. No cambies la cesta por tu cuenta. Sin scraping masivo ni evasión de CAPTCHA. Si falta acceso, detente en ese paso y documenta el bloqueo. Entrega un informe anonimizado con incidencias por gravedad y recomendación de publicación.
