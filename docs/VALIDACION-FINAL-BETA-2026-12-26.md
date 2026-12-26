# Validación real de cierre de beta — 2026-12-26

## Alcance y entorno

Protocolo [PROMPT-DOT-VALIDACION.md](PROMPT-DOT-VALIDACION.md), revisión del lector `be5d59c5efbb138149ed5eeade5ea271e7755483`. La revisión de main al preparar este informe es `77ff5b7`: el único commit intermedio cambia despliegue/documentación, no el lector, el prompt ni el ZIP (mismos blobs). Ensayo real en Chrome Windows, fecha 26/12/2026, aproximadamente 21:08–21:13 CET. Archivo `trimcart-validacion.zip` SHA-256 `11863ed7381071d741cb7572c10bf32decad0fbdfb63cc349ae3f0b82f08db17` comprobado, 12 archivos, MV3 0.1.0, permisos activeTab/scripting/storage/sidePanel, sin hosts opcionales. Se actualizó únicamente la instalación de prueba existente, preservando la extracción anterior fuera de la ruta activa; comparación de los 12 archivos con el ZIP idéntica y recarga individual de la extensión. La aparición de L01-v1 en la interfaz confirma que no se utilizó el panel anterior.

Modo **Solo navegador**, **Nivel fiscal C**. El operador autorizó continuar autónomamente; se emplearon exclusivamente casillas temporales de selección, sin añadir/eliminar líneas, cambiar cantidades, variantes, iniciar checkout ni pagar. No se consultaron cookies, claves, direcciones ni datos de pago, ni se publican identificadores de cesta/producto/vendedor o capturas. No se modificó código ni se desplegó nada.

## 1. Lectura real y cotejo

Con la página recién abierta, antes de bajar, el lector rechazó 10/13 y pidió cargar el resto, sin presentar totales: B-02 sigue pasando. Tras bajar al final y dejar cargar, se hicieron tres lecturas de la misma cesta. Se registró el texto exacto del diagnóstico anónimo.

| Estado | Código visible del panel | Resultado |
| --- | --- | --- |
| Ninguno | `L01-v1 rows=13 total=13 end=1 lines=11 soldout=2 selected=0 store=0 price=11 sku=10 item=11 free=1 paid=3 other=0 none=7 subtotal=unknown` | pasa recuentos; subtotal no aplicable |
| Uno | `L01-v1 rows=13 total=13 end=1 lines=11 soldout=2 selected=1 store=1 price=11 sku=10 item=11 free=1 paid=3 other=0 none=7 subtotal=match` | pasa; envío gratis de esa línea |
| Todos | `L01-v1 rows=13 total=13 end=1 lines=11 soldout=2 selected=11 store=11 price=11 sku=10 item=11 free=1 paid=3 other=0 none=7 subtotal=match` | pasa recuentos y subtotal; portes parciales |

En los tres estados: 11 + 2 = 13, rows = total = 13, selected = store, price = item = lines = 11. Se observó directamente el botón de tienda Continuar (0), (1), (11), sin pulsarlo. En estados con selección, la comprobación del subtotal y selección indicó coincidencia con el resumen de AliExpress. El estado total muestra en la tienda subtotal, envío agregado y descuentos extra; sus importes no se reproducen aquí. No se muestra ahorro ni total final comparable. `sku=10` indica una línea sin SKU visible, no prueba de una variante perdida ni de identidad de todo el contenido.

### B-03: portes

`free=1 paid=3 other=0 none=7` en los tres estados. La cifra anterior de siete portes sin confirmar **persiste**; no se puede certificar que B-03 haya resuelto esta cesta. El contraste manual mostró las cuatro primeras líneas del grupo de vendedores con envío explícito (uno gratis, tres con coste) y una cabecera Choice con umbral de envío gratis para el siguiente grupo; se observaron filas Choice sin coste por línea. Esto apoya que parte de la ausencia puede corresponder a portes de grupo, no necesariamente a un fallo del nuevo parser. No se verificaron individualmente todos los siete ausentes, ni se atribuye cero a ninguno. La advertencia del panel sigue siendo apropiada. La cotización agregada no acredita la distribución de los costes entre pedidos ni que el checkout coincida con el resumen del carrito.

### Contraste individual

Muestra de conveniencia de tres líneas visibles (no sorteo de toda la cesta ni segunda revisión independiente por el operador). Comparé visualmente tienda y pestaña Productos tras capturar:

| Línea anónima | Cantidad coincide | Variante coincide | Precio unitario coincide | Envío explícito coincide |
| --- | --- | --- | --- | --- |
| 1 | Sí | Sí | Sí | Gratis |
| 2 | Sí | Sí | Sí | De pago |
| 3 | Sí | Sí | Sí | De pago |

Una cuarta línea de pago también coincidió al contrastar las vistas. Las tres verificaciones requeridas se realizaron por el agente con autorización de operar autónomamente; falta la comprobación independiente por el operador y no se extrapola identidad/pack/variante a las siete líneas restantes. La lectura agregada cumple el criterio L01, no es una certificación exhaustiva de identidad física.

## 2. Catálogo y multitienda

- API local configurada en el panel para 127.0.0.1:8787: sin listener accesible desde Windows. Se comprobó también el puerto de la API propia en las rutas autorizadas: LAN no accesible; la ruta Tailscale respondía HTTP 200 con HTML a /health, no el JSON esperado, y no se pudo validar /api/marketplaces. No se activó el puente ni se transmitió la cesta a un servicio no verificado. Cero llamadas de catálogo, cero tandas reales: **bloqueado por disponibilidad del servicio**, no por un resultado del motor. No se leyó ni solicitó ninguna clave.
- Alternativa localizada **por búsqueda pública del agente**, no por catálogo de TrimCart ni por MCP. En eBay.es se encontró una ficha del mismo modelo comercial y color seleccionado que la línea 1; nuevo, más de 10 unidades anunciadas para el anuncio, vendedor profesional distinto, origen China. Una ficha indexada hoy muestra 5.960 céntimos de precio orientativo convertido desde GBP y 1.420 de envío orientativo, suma 7.380 céntimos. Una segunda ficha de la variante seleccionada (índice de la última semana) muestra 6.348 + 1.445 = 7.793 céntimos, importación incluida según el anuncio. No se extrapola stock exacto de variante, pack/accesorios, precio en EUR ejecutable, destino peninsular ni gastos finales. La primera suma está cerca del precio unitario publicado de la línea original, la segunda lo supera; ninguna es una cotización comparable. Amazon no accesible mediante el lector público; no se sorteó bloqueo. No se añadió oferta manual ni se modificó ninguna cesta externa.
- Resultado de equivalencia: **candidato aproximado, no exacto probado**; faltan datos sobre identidad/pack/estado original y portes a destino común. No se realizó A/B/A porque no hay alternativa exacta con cotizaciones completas. Ningún ahorro nuevo atribuible ni resultado negativo de una cotización A/B/A.

## 3. Incidencias y recomendación

| Gravedad | Observación | Estado |
| --- | --- | --- |
| Alta para lanzamiento general | Siete portes sin importe individual; comparar solo precios de línea no acredita coste final. | Abierta: distinguir portes de grupo Choice, costes explícitos y desconocidos; nunca imputar cero sin evidencia. |
| Alta para promesa de búsqueda automática | Las dos tandas reales con API/MCP no pudieron ejecutarse; sin equivalencia exacta y A/B/A completo. | Pendiente servicio operativo y cotizaciones. |
| Media | Una de once líneas sin SKU visible y contraste de conveniencia, no validación independiente completa. | Pendiente muestreo adicional con operador. |
| Resuelta para esta cesta | B-01 agotados / B-02 carga parcial / nuevo cotejo selección y subtotal. | 3/3 códigos L01 pasan; rechazo parcial comprobado. |

**Recomendación: PUBLICAR CON LÍMITES (beta experimental asistida).** Funciona la captura agregada real y el nuevo cotejo; se preserva el rechazo ante cargas parciales. Es correcto mostrar que se detectan costes pendientes. No presentar el motor como una solución que ahorra automáticamente en una cesta real grande ni como clasificación HS/TARIC probada. El contraste histórico de 605 céntimos de gastos de importación cotizados manualmente en BB/AB sigue siendo evidencia independiente de una oportunidad, no de un ahorro automáticamente encontrado ni de un importe pagado. Nivel fiscal C.

Restaurada la selección original: tienda `Continuar (0)`, cesta 13; recaptura final del panel 0/11 y 2 agotados. No se hizo compra, checkout, alteración de contenidos, subida de datos de cesta ni cambio de código. Las cifras de pruebas automáticas (222 Vitest y 28 E2E) proceden del registro de desarrollo de la revisión probada; no se volvieron a ejecutar en este ensayo de aceptación de ZIP.
