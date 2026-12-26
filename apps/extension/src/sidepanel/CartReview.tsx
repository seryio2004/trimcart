import { useState } from 'react';
import { normalizeText, type CartSnapshot } from '@cp/core';
import { totalContext, type ManualTotal } from '../../../api/src/manual-total';
import type { CapturedCartLine } from '../shared/messages';
import { Fields, identity, parseEuros, type ProductDetails } from './Fields';
import { money, time } from './format';

export type Reviews = ReadonlyMap<string, ProductDetails>;

export function reviewedCart(capture: CartSnapshot, reviews: Reviews): CartSnapshot {
  if (!reviews.size) return capture;
  const lines = capture.lines.map(line => {
    const details = reviews.get(line.lineId);
    if (!details) return line;
    const { shippingCents: _independent, ...identity } = details;
    return { ...line, ...identity, variant: { ...identity.variant, ...line.variant } };
  });
  return { ...capture, lines };
}

export function OriginalReview({ line, saved, change }: {
  line: CapturedCartLine; saved: ProductDetails | undefined; change: (next?: ProductDetails) => void;
}) {
  const [error, setError] = useState('');
  const { shippingCents: _observed, variant: allAttributes, ...initial } = line;
  const variant = Object.fromEntries(Object.entries(allAttributes).filter(([key]) => !Object.hasOwn(saved?.variant ?? {}, key)));
  const missing = [
    !(line.gtin || (line.brand && line.mpn)) && 'GTIN o marca y modelo',
    !saved?.packSize && 'pack', !saved?.condition && 'estado',
    line.unitPriceCents === undefined && 'precio',
  ].filter(Boolean);
  return <div className="review">
    <small>{missing.length ? 'Por completar: ' + missing.join(', ') : 'Datos del original guardados. Revisa la equivalencia de cada oferta.'}</small>
    {saved?.shippingCents !== undefined && <small>Envío independiente confirmado: {money(saved.shippingCents)}</small>}
    <details className="original-review" key={JSON.stringify(saved)}>
      <summary>{saved ? 'Editar datos del original' : 'Completar datos del producto'}</summary>
      <form className="entry" onSubmit={event => {
        event.preventDefault();
        try {
          const next = identity(new FormData(event.currentTarget));
          if (Object.keys(next.variant ?? {}).some(key => Object.keys(variant).some(k => normalizeText(k) === normalizeText(key))))
            throw new Error('Los atributos capturados se conservan. Añade solo atributos nuevos.');
          if (next.shippingCents !== undefined && next.unitPriceCents === undefined)
            throw new Error('Indica también el precio por unidad.');
          setError('');
          change(next);
          event.currentTarget.closest('details')?.removeAttribute('open');
        } catch (e) { setError((e as Error).message); }
      }}>
        <small>Usa la referencia del artículo original. El pack indica las unidades de cada artículo, no la cantidad del carrito.</small>
        {Object.keys(variant).length > 0 && <small>Variante capturada: {Object.entries(variant).map(([k,v]) => k + '=' + v).join('; ')}</small>}
        <Fields original initial={saved ?? initial} importNotice={!!line.importDutyNotice} />
        {error && <p className="warn" role="alert">{error}</p>}
        <button className="primary">Guardar original y recalcular</button>
        {saved && <button className="link" type="button" onClick={() => { setError(''); change(); }}>Restaurar datos capturados</button>}
      </form>
    </details>
  </div>;
}

export function CartTotal({ snapshot, value, change }: {
  snapshot: CartSnapshot; value: ManualTotal | undefined; change: (next?: ManualTotal) => void;
}) {
  const [error, setError] = useState('');
  return <details className="cart-total" key={value?.observedAt ?? 'empty'}>
    <summary>{value ? 'Total manual de la cesta · ' + money(value.totalCents) : 'Confirmar total de la cesta'}</summary>
    <form className="entry" onSubmit={event => {
      event.preventDefault();
      try {
        const totalCents = parseEuros(String(new FormData(event.currentTarget).get('total')));
        setError('');
        change({ totalCents, observedAt: new Date().toISOString(), context: totalContext(snapshot) });
      } catch (e) { setError((e as Error).message); }
    }}>
      <small>Copia el importe final de los productos seleccionados, con cupones, IVA, envío y recargos incluidos. Si falta algún coste, déjalo pendiente.</small>
      <label>Total final en AliExpress (€)<input name="total" inputMode="decimal" required placeholder="0,00" /></label>
      <small>Cotización manual de esta cesta, válida 15 minutos en el panel. Si cambias de anuncio o vendedor, comprueba los gastos de importación, descuentos y portes de la nueva combinación.</small>
      {error && <p className="warn" role="alert">{error}</p>}
      <button className="primary">Confirmar total y recalcular</button>
      {value && <button type="button" className="link" onClick={() => { setError(''); change(); }}>Quitar total de las {time(value.observedAt)}</button>}
    </form>
  </details>;
}
