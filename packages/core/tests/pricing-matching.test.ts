import { describe, expect, it } from 'vitest';
import type { Quote } from '../src/domain/types';
import { cents, multiplyCents, parseEuro, quoteTotal, savings, sumCents, sumOrderTotals } from '../src/pricing';
import { matchOffer, normalizeAttribute, normalizeText } from '../src/matching';
import { capturedAt, line, offer, section73 } from '../../../tests/fixtures/core.synthetic';

function quote(overrides: Partial<Quote> = {}): Quote {
  return { marketplaceId: 'aliexpress', orderGroupId: 'order', fingerprint: 'synthetic', market: 'ES-peninsula', currency: 'EUR',
    totalCents: 1000, breakdownComplete: false, status: 'estimated', observedAt: capturedAt, ...overrides };
}
describe('pricing: céntimos y pedidos', () => {
  it.each([['12,50', 1250], ['0', 0], ['0.01', 1], ['-1.20', -120], ['23.60', 2360]])('convierte %s exactamente', (input, expected) => expect(parseEuro(input)).toBe(expected));
  it.each(['1.001', '', 'NaN', '1e3', '1 000', '1.2.3'])('rechaza decimal ambiguo %s', value => expect(() => parseEuro(value)).toThrow());
  it.each([1.1, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1])('rechaza importe no entero %s', value => expect(() => cents(value)).toThrow());
  it('detecta desbordamiento de suma y cantidad', () => {
    expect(() => sumCents([Number.MAX_SAFE_INTEGER, 1])).toThrow();
    expect(() => multiplyCents(Number.MAX_SAFE_INTEGER, 2)).toThrow();
    for (const n of [0, -1, 1.5, NaN]) expect(() => multiplyCents(1, n)).toThrow();
    expect(multiplyCents(125, 3)).toBe(375);
  });
  it('ausente ≠ cero y ahorro negativo', () => {
    expect(savings(undefined, 0)).toBeUndefined();
    expect(savings(0, 0)).toBe(0);
    expect(savings(100, 150)).toBe(-50);
    expect(sumOrderTotals([])).toBeUndefined();
    expect(quoteTotal(quote({ totalCents: 0 }))).toBe(0);
  });
  it('no duplica IVA ni recargos incluidos', () => {
    expect(quoteTotal(quote({ vatCents: 210, dutyCents: 300, handlingCents: 200, includedInTotal: ['vat', 'duty', 'handling'] }))).toBe(1000);
    expect(quoteTotal(quote({ vatCents: 210, dutyCents: 300, includedInTotal: ['vat'] }))).toBe(1300);
    expect(quoteTotal(quote({ discountsCents: 100, includedInTotal: [] }))).toBe(900);
    expect(quoteTotal(quote({ discountsCents: 100, includedInTotal: ['discounts'] }))).toBe(1000);
  });
  it('requiere metadatos para desgloses y rechaza importes inválidos', () => {
    expect(() => quoteTotal(quote({ vatCents: 210 }))).toThrow();
    expect(() => quoteTotal(quote({ dutyCents: -1, includedInTotal: [] }))).toThrow();
    expect(() => quoteTotal(quote({ totalCents: -1 }))).toThrow();
    expect(() => quoteTotal(quote({ totalCents: -1, shippingCents: 1, includedInTotal: [] }))).toThrow();
  });
  it('suma por pedido, detecta duplicados acotados por tienda', () => {
    expect(sumOrderTotals([quote(), quote({ marketplaceId: 'amazon-es', totalCents: 800 })])).toBe(1800);
    expect(() => sumOrderTotals([quote(), quote()])).toThrow();
  });
  it('§7.3 SINTÉTICO: 3750 → 2360, ahorro 1390', () => {
    expect(sumCents([section73.original.itemsCents, section73.original.chargesCents])).toBe(3750);
    expect(sumCents([section73.alternative.itemsCents, section73.alternative.chargesCents])).toBe(2360);
    expect(savings(3750, 2360)).toBe(section73.savingsCents);
  });
});
describe('matching determinista, AC02', () => {
  const source = line();
  const exact = offer(source, 'alternative', 900, 'amazon-es');
  const req = { packSize: 1, condition: 'new' as const };
  it('MPN y marca con unidades equivalentes entre tiendas', () => {
    expect(matchOffer(source, { ...exact, variant: { voltage: '5000 mV' } }, req).level).toBe('exact');
    expect(normalizeText('  CÁBLE USB-C ')).toBe('cable usb c');
    expect(normalizeAttribute('2,5 cm')).toBe('25mm');
    expect(normalizeAttribute('1 m x 10 cm')).toBe('1000mm x 100mm');
  });
  it('SINTÉTICO · mismo MPN/marca con claves de variante ES/EN y unidades equivalentes', () => {
    const original = {...source, variant:{voltaje:'5 V', color:'negro', longitud:'1 m'}};
    const candidate = {...exact, variant:{voltage:'5000 mV', colour:'negro', length:'100 cm'}};
    expect(matchOffer(original, candidate, req).level).toBe('exact');
    expect(matchOffer(original, {...candidate, variant:{...candidate.variant, voltage:'3.3 V'}},req).level).toBe('rejected');
  });
  it('SINTÉTICO · las claves duplicadas y contradictorias no autorizan una compra', () => {
    const original = {...source, variant:{voltage:'5 V'}};
    expect(matchOffer(original, {...exact,variant:{Voltage:'3 V',voltage:'5 V'}},req).level).toBe('uncertain');
    expect(matchOffer(original, {...exact,variant:{voltage:'5 V',voltaje:'3 V'}},req).level).toBe('uncertain');
    expect(matchOffer({...original,variant:{Voltage:'3 V',voltage:'5 V'}},exact,req).level).toBe('uncertain');
    expect(matchOffer(original, {...exact,variant:{voltage:'5 V',voltaje:'5000 mV'}},req).level).toBe('exact');
  });
  it('SINTÉTICO · una coincidencia de categoría comercial no prueba identidad ni fiscalidad', () => {
    const original = {...source, variant:{voltage:'5 V'},category:'Electrónica'};
    const otherCat = {...exact, variant:{voltage:'5 V'},category:'Robótica'};
    expect(matchOffer(original,otherCat,req).level).toBe('exact');
    const different = {...otherCat,mpn:'OTRO',category:'Electrónica'};
    expect(matchOffer(original,different,req).level).toBe('rejected');
    const { brand: _brand, mpn: _mpn, ...withoutIdentity } = otherCat;
    expect(matchOffer(original,withoutIdentity,req).level).not.toBe('exact');
  });
  it('GTIN admite ceros de relleno de EAN/UPC', () => {
    expect(matchOffer({ ...source, gtin: '012345678905' }, { ...exact, gtin: '00012345678905' }, req).level).toBe('exact');
  });
  it.each([
    { mpn: 'different' }, { brand: 'different' }, { variant: { voltage: '3.3 V' } },
    { packSize: 2 }, { packSize: 0 }, { condition: 'used' as const }, { condition: 'refurbished' as const },
  ])('rechaza incompatibilidad %j', patch => expect(matchOffer(source, { ...exact, ...patch }, req).level).toBe('rejected'));
  it('GTIN diferente rechaza aunque coincida MPN', () => {
    expect(matchOffer({ ...source, gtin: '4006381333931' }, { ...exact, gtin: '5901234123457' }, req).level).toBe('rejected');
  });
  it('GTIN inválido no prueba identidad y tensiones negativas son distintas', () => {
    expect(matchOffer({ ...source, gtin: '00000000' }, { ...exact, gtin: '00000000' }, req).level).toBe('uncertain');
    expect(matchOffer(source, { ...exact, variant: { voltage: '-5 V' } }, req).level).toBe('rejected');
  });
  it('ESP32 no equivale a ESP8266 aunque coincidan referencias contradictorias', () => {
    expect(matchOffer({ ...source, title: 'Placa ESP32' }, { ...exact, title: 'Placa ESP8266' }, req).level).toBe('rejected');
  });
  it.each(['variant', 'pack', 'condition', 'original-condition', 'critical'])('ausencia crítica → uncertain (%s)', test => {
    const candidate = { ...exact };
    const requirements = { ...req, ...(test === 'critical' ? { criticalAttributes: ['dimensions'] } : {}) };
    if (test === 'variant') candidate.variant = {};
    if (test === 'pack') delete candidate.packSize;
    if (test === 'condition') delete candidate.condition;
    if (test === 'original-condition') delete (requirements as { condition?: string }).condition;
    expect(matchOffer(source, candidate, requirements).level).toBe('uncertain');
  });
  it('ID/ASIN iguales y títulos idénticos no prueban referencia universal', () => {
    const generic = { ...source }; delete generic.mpn; delete generic.brand;
    const candidate = { ...exact, productId: generic.productId }; delete candidate.mpn; delete candidate.brand;
    expect(matchOffer(generic, candidate, req).level).toBe('compatible');
    expect(matchOffer(generic, { ...candidate, title: 'Otro nombre' }, req).level).toBe('uncertain');
  });
});
