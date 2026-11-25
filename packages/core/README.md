# @cp/core

Motor TypeScript puro, salvo las llamadas explícitas a `QuoteProvider` inyectados por el consumidor.
No contiene adaptadores de tienda, red propia, persistencia ni automatismos de carrito.
Los datos en `tests/fixtures/core.synthetic.ts` son **SINTÉTICO**; no acreditan precios ni reglas comerciales reales.

## API

- `pricing`: `cents`, `parseEuro`, `multiplyCents`, `sumCents`, `quoteTotal`, `sumOrderTotals`, `savings`.
  Rechaza fracciones/desbordamientos. Un desglose con importes exige `includedInTotal` explícito;
  `totalCents` es la base y solo se suman componentes declarados fuera de ella. Descuentos positivos se restan.
- `matching`: `matchOffer`, `normalizeText`, `normalizeAttribute`. Comprueba identificadores universales,
  GTIN válido, MPN/marca, atributos críticos, pack y estado. No usa IDs/ASIN como referencias universales.
- `optimizer`: `optimize(snapshot, offersByLine, constraints?, options?)`, `evaluatePlan`,
  `groupOrders`, `orderFingerprint`, `offerKey`, `confirmedGroupCount`.
- `duties`: reglas inmutables versionadas de la especificación, `rulesAt`, `fiscalEligibility`.
  Desactivado por defecto. **No calcula ni añade impuestos** al optimizador. Pendiente G0/validación real.
- `transactions`: `planTransaction`, `transitionOperation`, `nextOperation`.
  Solo datos y funciones puras; no ejecutan operaciones, compras ni pagos.

`types.ts` permanece intacto. Como `CartLine` no declara pack/estado, el consumidor aporta
`options.matching[lineId] = { packSize, condition, criticalAttributes? }` con evidencia, sin presumir valores.
Si faltan, la coincidencia resulta `uncertain`. Una aprobación manual se acota por línea y `offerKey`,
y además requiere `exactMatchesOnly: false`. Los rechazos no se pueden aprobar.
Cantidad y precio son por pack de venta; nunca se convierte silenciosamente el número de unidades.

`OrderRule` declara portes por pedido, mínimo, umbral de envío gratis, membresía requerida para ese umbral,
IVA/importación/cargos adicionales y descuentos **no acumulables** (se usa el mayor elegible).
`finalCostsKnown: true` confirma que precio, portes y cargos explícitos cubren el coste completo:
los cargos adicionales omitidos están cubiertos o no aplican. Si falta esa garantía, el porte o el precio,
la cesta es `incomplete`; el total queda ausente. No se descuentan suscripciones nuevas gratis.
`appliesTo` permite reglas puras condicionadas a la composición del pedido, sin inventar reglas comerciales.
Para promociones acumulables/complejas o costes no aditivos se debe aportar un `QuoteProvider` autorizado.

Los pedidos se separan por plataforma, vendedor y clave logística opcional `orderGroup`.
Con vendedor desconocido se mantienen separados anuncios distintos. No se traslada agrupación entre tiendas.
Una cotización del proveedor debe devolver `orderGroupId = groupOrders(selections, options)[0].key` y
`fingerprint = orderFingerprint(snapshot, group, options)`, mercado EUR correcto y fecha vigente.
El fingerprint vincula SKU, variantes, cantidades, precios y condiciones con `snapshot.fingerprint` y
`options.contextKey`. El adaptador debe actualizar el fingerprint del snapshot cuando cambie el contexto
promocional/logístico o la selección. No introducir secretos en él. Caducidad predeterminada: 15 minutos;
`asOf` fija el instante reproducible de la evaluación (por defecto `snapshot.capturedAt`).
Una `baseline` solo vale para la cesta original completa si coincide su fingerprint, mercado y fecha;
un `contextKey` adicional invalida esa referencia hasta recapturarla.

La enumeración exhaustiva se limita a 4096 combinaciones y 10000 evaluaciones por defecto.
Para cestas mayores: beam de 64, con diversidad de plataformas, presupuesto de evaluaciones y desempate
estable. La heurística usa precio parcial: no demuestra el óptimo global ni modela todos los portes
al podar. El máximo por línea/comercio es 3 alternativas además de la original.
Se admiten hasta 5 solicitudes de cotización por defecto (configurable solo para mecanismos autorizados),
con caché local a la ejecución. Se cotizan primero referencia y escenarios destacados. Cada cesta
no cotizada que dependa de ese proveedor queda incompleta aunque tenga un precio orientativo local.
`QuoteProvider` puede consultar un servicio autorizado: el consumidor controla permisos/interacción.
El motor no considera la presencia de un proveedor como autorización para automatizar el checkout.

El resultado contiene `original`, hasta cuatro `plans` según objetivos y todos los `evaluatedPlans`
(incluidos incompletos y escenarios externos), número de evaluaciones/solicitudes y algoritmo empleado.
Una misma asignación puede aparecer para varios objetivos. Las propuestas de menos cambios/grupos
respetan el ahorro mínimo, y el coste sigue siendo el criterio principal del primer plan.
El cuarto objetivo solo existe con grupos/envíos explícitos u observados en todos los pedidos.
`coverage` lo declara el consumidor: por defecto tiendas `not-queried`; no se infiere cobertura exhaustiva.
La etiqueta es siempre «mejor combinación evaluada». `checkout-observed` acredita el total de esa cesta,
no un ahorro verificado contra una referencia sin revalidar, ni el mínimo de todo el mercado.
`evaluatePlan` es la primitiva de costes para selecciones ya validadas; `optimize` aplica matching y filtros.

El planificador de transacciones exige confirmación y fingerprint vigente. Ordena añadir → verificar →
retirar → verificar. Las compras externas generan lista; retirar originales por ellas exige autorización
separada. El reductor mantiene estados `pending/applied/verified/failed`, impide adelantar operaciones y
se detiene ante fallo. Recuperación asistida; no promete recuperar stock o promociones.
El consumidor debe serializar cualquier ejecución futura por cesta; aquí no existe ejecutor.

## Comprobación

Desde la raíz: `npm run typecheck && npm test`; `npm run lint` usa también `tsc --noEmit`.
Pruebas AC02/AC03/AC12: incompatibilidades, 40 cestas exhaustivas contrastadas con referencia independiente,
fixtures §7.3/§7.4 y sus cuatro variantes adversas, costes por pedido, membresías, contexto/fecha,
evidencia de grupos, presupuesto beam/cotizaciones y transacciones sin efectos.
