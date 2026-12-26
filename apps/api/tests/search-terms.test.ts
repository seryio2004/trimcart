import { expect,it } from 'vitest';
import { commercialSearchTerm,externalSearchTargets } from '../src/search-terms';
it('SINTÉTICO · búsqueda pública mínima por referencia o SKU y tiendas habilitadas; ningún envío automático',() => {
  const line={ title:'Sensores DHT11 DHT22',variant:{ sku:'DHT22 MODULE BLACK',personalization:'NO-ENVIAR' } };
  expect(commercialSearchTerm(line)).toBe('DHT22 MODULE BLACK');
  const targets=externalSearchTargets(line,['amazon-es','pccomponentes']);
  expect(targets).toEqual([
    { marketplaceId:'amazon-es',url:'https://www.amazon.es/s?k=DHT22%20MODULE%20BLACK',query:'DHT22 MODULE BLACK',mode:'assisted',status:'not-queried' },
    { marketplaceId:'pccomponentes',url:'https://www.pccomponentes.com/buscar/?query=DHT22%20MODULE%20BLACK',query:'DHT22 MODULE BLACK',mode:'assisted',status:'not-queried' },
  ]);
  expect(commercialSearchTerm({ ...line,gtin:'4006381333931' })).toBe('4006381333931');
  expect(commercialSearchTerm({ ...line,brand:'A',mpn:'Z42' })).toBe('A Z42');
  expect(commercialSearchTerm({ ...line,title:'USB cable!',variant:{} })).toBe('USB cable');
  for(const title of ['Personalizado DHT22 Nombre privado','correo@example.invalid DHT22','llamar 123456789 DHT22','https://example.invalid/DHT22','Texto libre nombre']) {
    const targets=externalSearchTargets({ title,variant:{ sku:'DHT22' } });
    expect(targets.every(t=>t.query===null && new URL(t.url).pathname==='/' && !new URL(t.url).search)).toBe(true);
  }
});
