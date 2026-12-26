import { useState } from 'react';
import { normalizeText, type CartSnapshot } from '@cp/core';
import { totalContext, type ManualTotal } from '../../../api/src/manual-total';
import type { CapturedCartLine } from '../shared/messages';
import { Fields, euros, identity, parseEuros, type ProductDetails } from './Fields';
import { money, time } from './format';
import { t } from '../i18n';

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
    !(line.gtin || (line.brand && line.mpn)) && t('GTIN o marca y modelo'),
    !saved?.packSize && t('pack'), !saved?.condition && t('estado'),
    line.unitPriceCents === undefined && t('precio'),
  ].filter(Boolean);
  return <div className="review">
    <small>{missing.length ? t('Por completar: {0}', missing.join(', ')) : t('Datos del original guardados. Revisa la equivalencia de cada oferta.')}</small>
    {saved?.shippingCents !== undefined && <small>{t('Envío independiente confirmado: {0}', money(saved.shippingCents))}</small>}
    <details className="original-review" key={JSON.stringify(saved)}>
      <summary>{saved ? t('Editar datos del original') : t('Completar datos del producto')}</summary>
      <form className="entry" onSubmit={event => {
        event.preventDefault();
        try {
          const next = identity(new FormData(event.currentTarget));
          if (Object.keys(next.variant ?? {}).some(key => Object.keys(variant).some(k => normalizeText(k) === normalizeText(key))))
            throw new Error(t('Los atributos capturados se conservan. Añade solo atributos nuevos.'));
          if (next.shippingCents !== undefined && next.unitPriceCents === undefined)
            throw new Error(t('Indica también el precio por unidad.'));
          setError('');
          change(next);
          event.currentTarget.closest('details')?.removeAttribute('open');
        } catch (e) { setError((e as Error).message); }
      }}>
        <small>{t('Usa la referencia del artículo original. El pack indica las unidades de cada artículo, no la cantidad del carrito.')}</small>
        {Object.keys(variant).length > 0 && <small>{t('Variante capturada: {0}', Object.entries(variant).map(([k,v]) => k + '=' + v).join('; '))}</small>}
        <Fields original initial={saved ?? initial} importNotice={!!line.importDutyNotice} />
        {error && <p className="warn" role="alert">{error}</p>}
        <button className="primary">{t('Guardar original y recalcular')}</button>
        {saved && <button className="link" type="button" onClick={() => { setError(''); change(); }}>{t('Restaurar datos capturados')}</button>}
      </form>
    </details>
  </div>;
}

export function CartTotal({ snapshot, value, change }: {
  snapshot: CartSnapshot; value: ManualTotal | undefined; change: (next?: ManualTotal) => void;
}) {
  const [error, setError] = useState('');
  return <details className="cart-total" key={value?.observedAt ?? 'empty'}>
    <summary>{value ? t('Total manual de la cesta · {0}', money(value.totalCents)) : t('Confirmar total de la cesta')}</summary>
    <form className="entry" onSubmit={event => {
      event.preventDefault();
      try {
        const totalCents = parseEuros(String(new FormData(event.currentTarget).get('total')));
        setError('');
        change({ totalCents, observedAt: new Date().toISOString(), context: totalContext(snapshot) });
      } catch (e) { setError((e as Error).message); }
    }}>
      <small>{t('Copia el importe final de los productos seleccionados, con cupones, IVA, envío y recargos incluidos. Si falta algún coste, déjalo pendiente.')}</small>
      <label>{t('Total final en AliExpress (€)')}<input name="total" inputMode="decimal" required placeholder={euros(0)} /></label>
      <small>{t('Cotización manual de esta cesta, válida 15 minutos en el panel. Si cambias de anuncio o vendedor, comprueba los gastos de importación, descuentos y portes de la nueva combinación.')}</small>
      {error && <p className="warn" role="alert">{error}</p>}
      <button className="primary">{t('Confirmar total y recalcular')}</button>
      {value && <button type="button" className="link" onClick={() => { setError(''); change(); }}>{t('Quitar total de las {0}', time(value.observedAt))}</button>}
    </form>
  </details>;
}
