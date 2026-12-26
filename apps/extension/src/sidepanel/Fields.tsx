import { normalizeAttribute, normalizeVariantKey, parseEuro } from '@cp/core';
import type { ManualOffer } from './api';
import { lang, t } from '../i18n';

export type ProductDetails = Pick<ManualOffer, 'brand' | 'mpn' | 'gtin' | 'packSize' | 'condition' | 'variant' | 'unitPriceCents' | 'shippingCents'>;

export const field = (form: FormData, key: string) => String(form.get(key) ?? '').trim();
export function parseEuros(value: string) {
  if (!/^\d+([.,]\d{1,2})?$/.test(value.trim())) throw new Error(t('Introduce euros con dos decimales como máximo.'));
  const cents = parseEuro(value);
  if (cents > 1_000_000_000) throw new Error(t('El importe es demasiado grande.'));
  return cents;
}
export function identity(form: FormData): ProductDetails {
  const pack = field(form, 'pack');
  if (pack && (!Number.isSafeInteger(Number(pack)) || Number(pack) < 1)) throw new Error(t('Pack inválido.'));
  const condition = field(form, 'condition') as ManualOffer['condition'];
  const seen = new Map<string, string>();
  const variant = Object.fromEntries(field(form, 'variant').split(';').filter(part => part.trim()).map(pair => {
    const [key, value, ...rest] = pair.split('=');
    if (!key?.trim() || !value?.trim() || rest.length) throw new Error(t('Usa el formato color=rojo; talla=M'));
    const normalizedKey = normalizeVariantKey(key), normalizedValue = normalizeAttribute(value);
    if (!normalizedKey) throw new Error(t('Cada atributo debe tener una clave única.'));
    if (seen.has(normalizedKey) && seen.get(normalizedKey) !== normalizedValue)
      throw new Error(t('La variante contiene datos contradictorios. Revisa las opciones.'));
    seen.set(normalizedKey, normalizedValue);
    return [key.trim(), value.trim()];
  }));
  return {
    ...Object.fromEntries(['gtin','brand','mpn'].map(k => [k, field(form,k)]).filter(([,v]) => v)),
    ...(field(form, 'unitPriceCents') ? { unitPriceCents: parseEuros(field(form, 'unitPriceCents')) } : {}),
    ...(field(form, 'shippingCents') ? { shippingCents: parseEuros(field(form, 'shippingCents')) } : {}),
    ...(pack ? { packSize: Number(pack) } : {}), ...(condition ? { condition } : {}), variant,
  };
}
export const euros = (n?: number) => n === undefined ? '' : (n / 100).toFixed(2).replace('.', lang === 'es' ? ',' : '.');
export function Fields({ initial = {}, original = false, importNotice = false }: {
  initial?: ProductDetails; original?: boolean; importNotice?: boolean;
}) {
  return <div className="inputs">
    <label>{t('Marca')}<input name="brand" maxLength={200} defaultValue={initial.brand} /></label>
    <label>{t('Modelo / MPN')}<input name="mpn" maxLength={200} defaultValue={initial.mpn} /></label>
    <label>GTIN<input name="gtin" inputMode="numeric" maxLength={200} defaultValue={initial.gtin} /></label>
    <label>{t('Unidades por pack')}<input name="pack" type="number" min="1" defaultValue={initial.packSize} /></label>
    <label>{t('Estado')}<select name="condition" defaultValue={initial.condition ?? ''}><option value="">{t('Sin confirmar')}</option><option value="new">{t('Nuevo')}</option>
      <option value="used">{t('Usado')}</option><option value="refurbished">{t('Reacondicionado')}</option></select></label>
    <label>{original ? t('Otros atributos') : t('Variante')}<input name="variant" placeholder={t('color=rojo')}
      defaultValue={Object.entries(initial.variant ?? {}).map(([k,v]) => k + '=' + v).join('; ')} /></label>
    <label>{t('Precio unitario (€)')}<input name="unitPriceCents" inputMode="decimal" defaultValue={euros(initial.unitPriceCents)} /></label>
    {!importNotice && <label>{t('Envío total (€)')}<input name="shippingCents" inputMode="decimal" placeholder={t('Sin confirmar')} defaultValue={euros(initial.shippingCents)} /></label>}
    <small>{importNotice ? t('Hay un aviso de importación. Confirma el total completo en la auditoría de la cesta.') :
      t('Indica el envío solo si este pedido es independiente y precio más portes cubren el coste final. Escribe 0 si es gratis.')}</small>
  </div>;
}
