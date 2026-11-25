# ADR-0001 — Stack, alcance inicial y contratos

- Fecha: 2026-11-25 · Estado: aceptada (coordinador)
- Decisión: monorepo con npm workspaces (pnpm no instalado), TypeScript estricto, React + Vite para el Side Panel,
  Vitest y Playwright. Core puro sin dependencias de navegador. Sin backend ni telemetría en el MVP.
- Contratos: `packages/core/src/domain/types.ts`, derivados de spec §5.3 con añadidos: `marketplaceId` en `CartLine`,
  `includedInTotal` en `Quote`, `coverage` y `kind` en `PurchasePlan`, `UserConstraints`, `OfferProvider`, `QuoteProvider`.
- Modo fiscal: bloqueado (nivel C provisional) hasta G0.
- Consecuencias: los comandos de CI de la spec (`pnpm …`) se mapean a `npm run …`; migrar a pnpm requiere consulta.
