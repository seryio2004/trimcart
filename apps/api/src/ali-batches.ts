import { createHash, randomUUID } from 'node:crypto';
import { HttpError, isRecord, parseConstraints, type AliBatchState, type analyze } from './comparison';
import type { AliCatalog } from './aliexpress';
import type { EbayProvider } from './ebay';

export const ALI_BATCH_TTL_MS = 5 * 60_000;
type Analysis = Awaited<ReturnType<typeof analyze>>;
export interface AliBatchSummary {
  id: string; expiresAt: string; total: number; consulted: number; successful: number; errors: number;
  remaining: number; otherNotQueried: number; requestsThisBatch: number; cooldown: boolean; resumeAfter?: string;
}
interface Session {
  id: string; owner: string; hash: string; expiresAt: number; ali: AliCatalog; ebay: EbayProvider;
  attempts: AliBatchState; busy: boolean;
}
/** Un único contexto efímero por instancia del proveedor. No guarda el carrito o cuerpo HTTP. */
export class AliBatches {
  #session: Session | undefined;
  #timer: ReturnType<typeof setTimeout> | undefined;
  constructor(private readonly now = Date.now) {}
  clear(owner?: string) {
    if (owner !== undefined && this.#session?.owner !== owner) return;
    this.#session = undefined;
    clearTimeout(this.#timer);
  }
  begin(body: unknown, owner: string | undefined, ali: AliCatalog | undefined, ebay: EbayProvider) {
    const request = isRecord(body) ? body : {};
    const token = request.aliBatchId;
    const continuation = token !== undefined;
    const eligible = request.aliBatch === true && request.demo === false && request.manualOnly !== true &&
      owner?.startsWith('chrome-extension://') && ali?.enabled && isRecord(request.snapshot) &&
      request.snapshot.market === 'ES-peninsula' && parseConstraints(request.constraints).enabledMarketplaces.includes('aliexpress') &&
      // Una tanda de AliExpress nunca vuelve a consultar otro proveedor activo.
      !(ebay.mode === 'ebay-api' && parseConstraints(request.constraints).enabledMarketplaces.includes('ebay-es'));
    if (!continuation) this.clear(); // nuevo análisis, edición, recaptura o modo sin tandas invalida lo anterior
    if (!eligible) {
      if (continuation && this.#session?.owner === owner && this.#session?.id === token) this.clear();
      if (continuation) throw new HttpError(409,'La tanda ya no está disponible. Vuelve a optimizar la cesta.');
      return;
    }
    const { aliBatchId: _token, ...context } = request;
    // Huella estricta de todo el contexto de la petición, sin retener su contenido.
    // Cualquier diferencia (incluida una reordenación) exige comenzar un análisis nuevo.
    const hash = createHash('sha256').update(JSON.stringify(context)).digest('hex');
    const previous = this.#session;
    if (continuation && previous?.owner === owner && previous?.id === token &&
      (previous.hash !== hash || previous.ali !== ali || previous.ebay !== ebay || previous.expiresAt <= this.now())) this.clear();
    if (continuation && (typeof token !== 'string' || !previous || previous.id !== token || previous.owner !== owner ||
      previous.hash !== hash || previous.ali !== ali || previous.ebay !== ebay || previous.expiresAt <= this.now() || previous.busy))
      throw new HttpError(409,'La tanda ha cambiado, está en curso o ha caducado. Vuelve a optimizar la cesta si es necesario.');
    const session: Session = continuation ? previous! : {
      id: randomUUID(), owner: owner!, hash, ali: ali!, ebay, expiresAt: this.now() + ALI_BATCH_TTL_MS, attempts: new Map(), busy: false,
    };
    if (!continuation) {
      this.#session = session;
      this.#timer = setTimeout(() => { if (this.#session === session) this.clear(); }, ALI_BATCH_TTL_MS);
      this.#timer.unref();
    }
    session.busy = true;
    const attempts: AliBatchState = new Map(session.attempts);
    return {
      attempts,
      finish: (data: Analysis): AliBatchSummary => {
        if (this.#session !== session || session.expiresAt <= this.now()) {
          if (this.#session === session) this.clear();
          throw new HttpError(409,'La tanda ha caducado o fue sustituida. Vuelve a optimizar la cesta.');
        }
        session.attempts = attempts;
        session.busy = false;
        const queries = data.snapshot.lines.filter(l => l.selected && !l.locked && !data.constraints.lockedLineIds.includes(l.lineId))
          .map(l => data.aliQueries[l.lineId]!);
        const consulted = queries.filter(q => q.attempted || q.reused);
        const cooldown = queries.some(q => q.skipped === 'cooldown' || (q.attempted && q.status === 'error')); // incluso si el error fue la última línea
        return {
          id: session.id, expiresAt: new Date(session.expiresAt).toISOString(), total: queries.length,
          consulted: consulted.length, successful: consulted.filter(q => q.status === 'ok').length,
          errors: consulted.filter(q => q.status === 'error').length,
          remaining: queries.filter(q => q.skipped).length,
          otherNotQueried: queries.filter(q => !q.attempted && !q.reused && !q.skipped).length,
          requestsThisBatch: queries.filter(q => q.attempted).length,
          cooldown, ...(cooldown ? { resumeAfter: new Date(this.now() + 60_000).toISOString() } : {}),
        };
      },
      abort: () => { if (this.#session === session) this.clear(); },
    };
  }
}
