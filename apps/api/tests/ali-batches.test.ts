import { createServer } from 'node:http';
import { once } from 'node:events';
import { expect, it, vi } from 'vitest';
import { AliCatalog } from '../src/aliexpress';
import { AliBatches, ALI_BATCH_TTL_MS, type AliBatchSummary } from '../src/ali-batches';
import { analyze, type AliQueryStatus } from '../src/comparison';
import { cartEvidence } from '../src/cart-evidence';
import { EbayProvider } from '../src/ebay';
import { handle } from '../src/app';
import type { Offer } from '@cp/core';

const env = { ALIEXPRESS_GATEWAY:'open-platform', ALIEXPRESS_APP_KEY:'SINTETICO', ALIEXPRESS_APP_SECRET:'SINTETICO' };
const origin = 'chrome-extension://' + 'a'.repeat(32);
const otherOrigin = 'chrome-extension://' + 'b'.repeat(32);
const syntheticCart = () => ({ demo:false, aliBatch:true, snapshot:{ market:'ES-peninsula', capturedAt:new Date().toISOString(), fingerprint:'SINTETICO',
  lines:Array.from({ length:17 }, (_,i) => ({ lineId:`l${i}`, productId:String(1000+i), marketplaceId:'aliexpress', title:`SINTÉTICO Modelo Z${i}`,
    url:`https://es.aliexpress.com/item/${1000+i}.html`, quantity:1, unitPriceCents:1000, selected:true, locked:false, variant:{ sku:`Z${i}` } })) },
  constraints:{ enabledMarketplaces:['aliexpress'], exactMatchesOnly:true } });
let id = 9000;
function success() {
  const product_id = id++;
  return Response.json({ aliexpress_affiliate_product_query_response:{ resp_result:{ resp_code:200, result:{ products:{ product:[{
    product_id, product_title:'SINTÉTICO candidato', product_detail_url:`https://www.aliexpress.com/item/${product_id}.html`,
    target_sale_price:'1.00', target_sale_price_currency:'EUR',
  }] } } } } });
}
function emptyError() { return Response.json({ aliexpress_affiliate_product_query_response:{ resp_result:{ resp_code:405, resp_msg:'The result is empty' } } }); }
type Result = { aliBatch?: AliBatchSummary; aliQueries: Record<string,AliQueryStatus>; offersByLine:Record<string,Offer[]>; result:{ original:{ totalCents?:number }; plans:Array<{ totalCents?:number }> } };
async function local(ali:AliCatalog|undefined, fn:(post:(body:unknown,from?:string,path?:string)=>Promise<Response>)=>Promise<void>) {
  const ebay = new EbayProvider({ env:{} });
  const server = createServer((req,res)=>void handle(req,res,ebay,undefined,ali));
  server.listen(0,'127.0.0.1'); await once(server,'listening');
  const bound = server.address(); if(!bound || typeof bound==='string') throw Error('Sin puerto');
  const post = (body:unknown,from=origin,path='/api/analyze') => fetch('http://127.0.0.1:'+bound.port+path,{ method:'POST', headers:{ 'content-type':'application/json', origin:from }, body:JSON.stringify(body) });
  try { await fn(post); } finally {
    await post({},origin,'/api/clear-optimized-cart');
    server.closeAllConnections(); await new Promise<void>(resolve=>server.close(()=>resolve()));
  }
}
async function data(res:Response):Promise<Result> { expect(res.status).toBe(200); return await res.json() as Result; }
it('SINTÉTICO · 17 líneas, tandas 5+5+5+2, conserva PID/fecha y cobertura, sin confundir mínimos ni consultas', async () => {
  const request = vi.fn<typeof fetch>(async()=>success());
  await local(new AliCatalog(env,request),async post=>{
    const cart=syntheticCart();
    const first=await data(await post(cart));
    expect(first.aliBatch).toMatchObject({ total:17, consulted:5, successful:5, errors:0, remaining:12, requestsThisBatch:5 });
    const batch=first.aliBatch!;
    const remembered=first.offersByLine.l0![0]!;
    const next={ ...cart, aliBatchId:batch.id };
    expect((await post(next,otherOrigin)).status).toBe(409);
    expect(request).toHaveBeenCalledTimes(5);
    for (const [consulted,remaining,calls] of [[10,7,5],[15,2,5],[17,0,2]] as const) {
      const page=await data(await post(next));
      expect(page.aliBatch).toMatchObject({ id:batch.id, expiresAt:batch.expiresAt, consulted, successful:consulted, remaining, requestsThisBatch:calls });
      expect(page.offersByLine.l0![0]).toEqual(remembered);
      expect(page.aliQueries.l0).toMatchObject({ attempted:false, reused:true, status:'ok' });
      expect(Object.values(page.offersByLine).flat()).toHaveLength(consulted);
      expect(Object.values(page.offersByLine).flat().every(o=>o.match!=='exact')).toBe(true);
      expect(page.result.original.totalCents).toBeUndefined();
      expect(page.result.plans[0]?.totalCents).toBeUndefined();
      expect(request).toHaveBeenCalledTimes(consulted);
    }
    const exhausted=await data(await post(next));
    expect(exhausted.aliBatch).toMatchObject({ consulted:17, remaining:0, requestsThisBatch:0 });
    expect(request).toHaveBeenCalledTimes(17);
    const changed={...next,snapshot:{...cart.snapshot,lines:cart.snapshot.lines.map((l,i)=>i===0?{...l,quantity:2}:l)}};
    expect((await post(changed)).status).toBe(409);
    expect((await post(next)).status).toBe(409); // cambio invalida el contexto antiguo
    expect(request).toHaveBeenCalledTimes(17);
    const fresh=await data(await post({...changed,aliBatchId:undefined}));
    expect(fresh.aliBatch).toMatchObject({consulted:5,remaining:12});
    expect(fresh.aliBatch!.id).not.toBe(batch.id);
  });
});

it('SINTÉTICO · error de catálogo conserva pausa, no reintenta automáticamente línea fallida y retoma pendientes',async()=>{
  const start=Date.now(); let now=start;
  const clock=vi.spyOn(Date,'now').mockImplementation(()=>now);
  let hits=0;
  const request=vi.fn<typeof fetch>(async()=> ++hits===2 ? emptyError() : success());
  try { await local(new AliCatalog(env,request),async post=>{
    const cart=syntheticCart();
    const first=await data(await post(cart));
    expect(first.aliBatch).toMatchObject({ consulted:2, successful:1, errors:1, remaining:15, requestsThisBatch:2, cooldown:true });
    expect(first.aliQueries.l1).toMatchObject({ diagnostic:'provider-empty-response', attempted:true });
    expect(first.aliQueries.l2).toMatchObject({ skipped:'cooldown', attempted:false });
    const next={...cart,aliBatchId:first.aliBatch!.id};
    const paused=await data(await post(next));
    expect(paused.aliBatch).toMatchObject({ consulted:2, errors:1, remaining:15, requestsThisBatch:0, cooldown:true });
    expect(request).toHaveBeenCalledTimes(2);
    now+=60_001;
    const resumed=await data(await post(next));
    expect(resumed.aliBatch).toMatchObject({ consulted:7, successful:6, errors:1, remaining:10, requestsThisBatch:5, cooldown:false });
    expect(resumed.aliQueries.l1).toMatchObject({ diagnostic:'provider-empty-response', attempted:false, reused:true, status:'error' });
    expect(resumed.offersByLine.l1).toEqual([]);
    expect(request).toHaveBeenCalledTimes(7);
    now=start+ALI_BATCH_TTL_MS+1;
    expect((await post(next)).status).toBe(409);
    expect(request).toHaveBeenCalledTimes(7);
  }); } finally { clock.mockRestore(); }
});

it('SINTÉTICO · nueva consulta, proveedor distinto o deshabilitado invalidan la continuación', async()=>{
  const request=vi.fn<typeof fetch>(async()=>success());
  const ali=new AliCatalog(env,request), ebay=new EbayProvider({env:{}}), cache=new AliBatches();
  const body=syntheticCart();
  const lease=cache.begin(body,origin,ali,ebay)!;
  const result=await analyze(body,ebay,ali,lease.attempts);
  const summary=lease.finish(result);
  const evidence=cartEvidence(result,summary);
  expect(evidence.aliBatch).toMatchObject({ expiresAt:summary.expiresAt, consulted:5 });
  expect(evidence.aliBatch).not.toHaveProperty('id');
  const next={...body,aliBatchId:summary.id};
  expect(()=>cache.begin(next,otherOrigin,ali,ebay)).toThrow('tanda');
  // Un origen ajeno no obtiene ni invalida la tanda legítima.
  const resume=cache.begin(next,origin,ali,ebay)!;
  expect(()=>cache.begin(next,origin,ali,ebay)).toThrow('tanda'); // no duplicar petición concurrente
  resume.finish(await analyze(body,ebay,ali,resume.attempts));
  expect(()=>cache.begin(next,origin,new AliCatalog(env,request),ebay)).toThrow('tanda');
  expect(()=>cache.begin(next,origin,ali,ebay)).toThrow('tanda');
  const fresh=cache.begin(body,origin,ali,ebay)!;
  const freshSummary=fresh.finish(await analyze(body,ebay,ali,fresh.attempts));
  cache.begin({...body,aliBatch:false},origin,ali,ebay);
  expect(()=>cache.begin({...body,aliBatchId:freshSummary.id},origin,ali,ebay)).toThrow('tanda');
  expect(()=>cache.begin({...body,aliBatchId:freshSummary.id},origin,new AliCatalog({},request),ebay)).toThrow('tanda');
  await local(undefined,async post=>{ expect((await post(next)).status).toBe(409); });
});

it('SINTÉTICO · cambios de selección, variante, precio, captura, filtros u ofertas exigen contexto nuevo; otro proveedor activo desactiva tandas', async()=>{
  const request=vi.fn<typeof fetch>(async()=>success());
  const ali=new AliCatalog(env,request), ebay=new EbayProvider({env:{}}), cache=new AliBatches();
  const body=syntheticCart();
  const variants = [
    {...body,snapshot:{...body.snapshot,fingerprint:'SINTETICO-otra-captura'}},
    {...body,snapshot:{...body.snapshot,capturedAt:'2026-01-01T00:00:00Z'}},
    {...body,snapshot:{...body.snapshot,lines:body.snapshot.lines.map((l,i)=>i===0?{...l,selected:false}:l)}},
    {...body,snapshot:{...body.snapshot,lines:body.snapshot.lines.map((l,i)=>i===0?{...l,variant:{sku:'Otra'}}:l)}},
    {...body,snapshot:{...body.snapshot,lines:body.snapshot.lines.map((l,i)=>i===0?{...l,unitPriceCents:999,sellerId:'123'}:l)}},
    {...body,constraints:{...body.constraints,minSavingsCents:30}},
    {...body,customOffers:[{title:'SINTÉTICO',marketplaceId:'aliexpress',url:'https://es.aliexpress.com/item/8888.html',lineId:'l0'}]},
  ];
  for(const changed of variants){
    const lease=cache.begin(body,origin,ali,ebay)!;
    const summary=lease.finish(await analyze(body,ebay,ali,lease.attempts));
    const calls=request.mock.calls.length;
    expect(()=>cache.begin({...changed,aliBatchId:summary.id},origin,ali,ebay)).toThrow('tanda');
    expect(()=>cache.begin({...body,aliBatchId:summary.id},origin,ali,ebay)).toThrow('tanda');
    expect(request).toHaveBeenCalledTimes(calls);
  }
  const external=vi.fn<typeof fetch>(async()=>{ throw Error('SINTÉTICO: no consultar'); });
  const realEbay=new EbayProvider({env:{EBAY_CLIENT_ID:'SINTETICO',EBAY_CLIENT_SECRET:'SINTETICO',EBAY_ENV:'production'},fetch:external});
  expect(realEbay.mode).toBe('ebay-api');
  expect(cache.begin({...body,constraints:{...body.constraints,enabledMarketplaces:['aliexpress','ebay-es']}},origin,ali,realEbay)).toBeUndefined();
  expect(external).not.toHaveBeenCalled();
  cache.clear();
});
