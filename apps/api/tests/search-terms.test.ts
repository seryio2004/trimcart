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
  expect(commercialSearchTerm({ ...line,brand:'Marca',mpn:'ESP32-S3 N16R8' })).toBe('Marca ESP32-S3 N16R8');
  expect(commercialSearchTerm({...line,brand:'example.com',mpn:'Z42'})).not.toContain('example.com');
  expect(commercialSearchTerm({ ...line,title:'USB cable!',variant:{} })).toBe('USB cable');
  for(const title of ['Personalizado DHT22 Nombre privado','correo@example.invalid DHT22','llamar 123456789 DHT22','https://example.invalid/DHT22','example.com/DHT22','Texto libre nombre']) {
    const targets=externalSearchTargets({ title,variant:{ sku:'DHT22' } });
    expect(targets.every(t=>t.query===null && new URL(t.url).pathname==='/' && !new URL(t.url).search)).toBe(true);
  }
});

it('18 títulos públicos del ensayo: consulta comercial útil sin convertir unidades en modelos ni contactar tiendas',async()=>{
  const { readFileSync }=await import('node:fs');
  const doc=readFileSync(new URL('../../../docs/ENSAYO-CATALOGO-REAL-18-LINEAS-2026-12-26.md',import.meta.url),'utf8');
  const refs=JSON.parse(doc.match(/const refs = (\[[\s\S]*?\n\]);/)![1]!) as [string,string,Record<string,string>][];
  expect(refs).toHaveLength(18);
  const expected=[/BME280/i,/LED/i,/FM-1/i,/ESP32/i,/LD2410C/i,/Potenciómetro/i,/SSD1322/i,/resistencias/i,/PCB|Protoboard/i,/VL53L0X/i,/Cable/i,/GP2Y0A21YK0F/i,/teclado/i,/MQ-2/i,/MAX30102/i,/Termistor|NTC/i,/LJ12A3/i,/AEAK|corriente/i];
  refs.forEach(([_id,title,variant],i)=>{
    const term=commercialSearchTerm({title,variant});
    expect(term,`R${i+1}`).toMatch(expected[i]!);
    expect(term,`R${i+1}`).not.toMatch(/^\d+(?:[.,/-]\d+)?\s*(?:AWG|V|A|W|K|mm|cm|GHz)$/i);
    const targets=externalSearchTargets({title,variant});
    expect(targets).toHaveLength(3);
    expect(targets.every(t=>t.query===term && t.status==='not-queried')).toBe(true);
    const ebay=new URL(targets.find(t=>t.marketplaceId==='ebay-es')!.url);
    expect(ebay.searchParams.get('_nkw')).toBe(term);expect(ebay.searchParams.get('_sop')).toBe('15');
    expect(ebay.searchParams.get('LH_BIN')).toBe('1');expect(ebay.searchParams.get('LH_PrefLoc')).toBe('3');
  });
  for(const title of ['24AWG','24 AWG','6-36V','1/4W','30mm','2x20','10x20']) expect(commercialSearchTerm({title,variant:{}})).toBeUndefined();
  expect(commercialSearchTerm({title:'Cable PCB 24AWG 8cm',variant:{sku:'24AWG'}})).toMatch(/Cable/);
});
