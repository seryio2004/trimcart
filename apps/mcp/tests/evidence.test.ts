import { expect, it } from 'vitest';
import { analyze } from '../../api/src/comparison';
import { cartEvidence } from '../../api/src/cart-evidence';
import { AliCatalog } from '../../api/src/aliexpress';
import { EVIDENCE_TTL_MS, reviewCartCandidate, reviewInput } from '../src/evidence';
import { checkoutEvidenceInput, compareCheckoutEvidence } from '../src/checkout-evidence';

it('SINTÉTICO · candidato de catálogo rastreable, el mínimo no se convierte en precio de variante ni en ahorro', async () => {
  const now = Date.now();
  const product = { productId:'1001', lineId:'line', marketplaceId:'aliexpress', title:'SINTÉTICO DHT22', quantity:5,
    selected:true, locked:false, variant:{ sku:'DHT22 MODULE BLACK' }, url:'https://es.aliexpress.com/item/1001.html', unitPriceCents:144 };
  const provider = new AliCatalog({ ALIEXPRESS_GATEWAY:'open-platform', ALIEXPRESS_APP_KEY:'SINTETICO', ALIEXPRESS_APP_SECRET:'SINTETICO',
    ALIEXPRESS_TRACKING_ID:'SINTETICO', ALIEXPRESS_AFFILIATE_LINKS:'enabled' }, async () => Response.json({
    aliexpress_affiliate_product_query_response: { resp_result: { resp_code:200, result:{ products:{ product:[{
      product_id:2002, product_title:'SINTÉTICO DHT22', product_detail_url:'https://es.aliexpress.com/item/2002.html?tracking=PRIVATE_TEST',
      promotion_link:'https://s.click.aliexpress.com/e/_SINTETICO', target_sale_price:'0.77', target_sale_price_currency:'EUR',
    }] } } } },
  }));
  const result = await analyze({ demo:false, snapshot:{ capturedAt:new Date(now).toISOString(), lines:[product] } }, undefined, provider);
  const data = cartEvidence(result);
  expect(data.lines[0]?.candidates[0]).toMatchObject({ source:'AliExpress API · catálogo', productId:'2002',
    url:'https://es.aliexpress.com/item/2002.html', reportedUnitPriceCents:77, match:'uncertain', variant:{} });
  expect(JSON.stringify(data)).not.toContain('PRIVATE_TEST');
  expect(JSON.stringify(data)).not.toContain('s.click');
  const revision = { ...data, revisionId:'12345678-1234-4234-8234-123456789012', sharedAt:new Date(now).toISOString(), expiresAt:new Date(now+EVIDENCE_TTL_MS).toISOString() };
  const observedAt = new Date().toISOString();
  const original = { productId:'1001', url:product.url, quantity:5, observedAt, variant:product.variant,
    packSize:1, condition:'new', brand:'SINTÉTICO', mpn:'DHT22-BLACK', unitPriceCents:144 };
  const candidate = { ...original, productId:'2002', url:'https://es.aliexpress.com/item/2002.html', unitPriceCents:142, availableQuantity:20 };
  const args = reviewInput.parse({ revisionId:revision.revisionId, lineId:'line', candidateId:'1', market:'ES-peninsula', original, candidate });
  expect(reviewCartCandidate(revision,args)).toMatchObject({ status:'ready-for-quote', discoverySource:'AliExpress API · catálogo', candidateUnitPriceCents:142, savingsCents:null });
  expect(reviewCartCandidate(revision,{ ...args, candidate:{ ...args.candidate, variant:{ sku:'DHT11' } } })).toMatchObject({ status:'rejected', match:'rejected' });
  expect(reviewCartCandidate(revision,{ ...args, candidate:{ ...args.candidate, variant:{} } })).toMatchObject({ status:'pending', match:'uncertain' });
  expect(reviewCartCandidate(revision,{ ...args, candidate:{ ...args.candidate, packSize:5 } })).toMatchObject({ status:'rejected', match:'rejected' });
  expect(() => reviewCartCandidate(revision,args,now+EVIDENCE_TTL_MS)).toThrow('caducado');
  // El mismo PID hallado por el catálogo conserva su procedencia hasta A/B/A,
  // y los importes de prueba se aportan: no se deducen del precio mínimo de 77 cts.
  const t = Date.parse(observedAt);
  const aLine = { lineId:'line', productId:original.productId, url:original.url, quantity:5,
    packSize:1, condition:'new', variant:original.variant };
  const quote = { market:'ES-peninsula', currency:'EUR', finalTotalConfirmed:true, lines:[aLine], totalCents:932 };
  const checkout = checkoutEvidenceInput.parse({ review:args, scope:'single-line', synthetic:true, operatorConfirmsSameContext:true,
    original:{ ...quote, observedAt:new Date(t+1).toISOString() },
    alternative:{ ...quote, observedAt:new Date(t+2).toISOString(), totalCents:922,
      lines:[{ ...aLine, productId:candidate.productId, url:candidate.url, variant:candidate.variant }] },
    originalAgain:{ ...quote, observedAt:new Date(t+3).toISOString() } });
  expect(compareCheckoutEvidence(revision,checkout,t+4)).toMatchObject({ status:'compared', source:'SINTÉTICO',
    discoverySource:'AliExpress API · catálogo', scope:'single-line', differenceCents:10 });
  const { brand:_brand, mpn:_mpn, ...uncertainOriginal } = checkout.review.original;
  const { brand:_brand2, mpn:_mpn2, ...uncertainCandidate } = checkout.review.candidate;
  expect(() => compareCheckoutEvidence(revision,{ ...checkout, review:{ ...checkout.review,
    original:uncertainOriginal, candidate:uncertainCandidate } },t+4)).toThrow('no apto');
  expect(() => compareCheckoutEvidence(revision,checkout,now+EVIDENCE_TTL_MS)).toThrow('caducado');
});
