# Instrucciones del proyecto — comparadorPrecios (AliCart Optimizer)

**Al empezar cualquier tarea, lee `docs/ESTADO.md` y `docs/PLAN.md`; actualiza `docs/ESTADO.md` al terminar.**
Especificación completa y vinculante: `docs/ESPECIFICACION.md` (v1.1). Ante conflicto, manda la especificación.

## Papeles
| Agente | Papel |
| --- | --- |
| `claude` | Coordinador: plan, contratos comunes, diseño UX, revisión, integración y commits en `main`. |
| `gpt` (Codex) | Implementación: core (pricing, matching, optimizer, transactions), extensión MV3, adaptadores, pruebas, CI. |
| `gemini` | Investigación y documentación: discovery fiscal y multitienda, condiciones de uso, privacidad, ADR de evidencia. |

## Reglas no negociables (spec §0, §8, §9)
- No inventar endpoints, selectores, campos, códigos HS ni capacidades de API. Datos simulados: marcar `SINTÉTICO`.
- Nunca pulsar pedir/pagar; nunca leer cookies, tokens, contraseñas, datos de pago ni direcciones.
- No sortear CAPTCHA, anti-bot ni límites. No scraping masivo. Si falta acceso → modo asistido y bloqueo documentado.
- Importes en céntimos enteros; dato ausente ≠ 0. No sumar IVA/recargos dos veces.
- Permisos MV3 mínimos: `activeTab`, `scripting`, `storage`, `sidePanel`; dominios de tiendas como permisos opcionales. Prohibido `<all_urls>`, `cookies`, `debugger`, `eval`, código remoto.
- `packages/core/src/domain/types.ts` es contrato compartido: no editarlo sin pedirlo al coordinador.
- Cada agente edita solo las rutas de su encargo (ver `docs/PLAN.md`). No hacer commits; deja el trabajo en el árbol y resume en `docs/ESTADO.md`.
- Gestor: npm workspaces (pnpm no está instalado; no instalar herramientas globales sin consultar).
- Comprobaciones antes de entregar: `npm run typecheck && npm test` (y `npm run build` si aplica).
