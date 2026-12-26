import type { CartLine, Offer } from '@cp/core';
import type { analyze } from './comparison';
import { productLink } from './winners';
import { externalSearchTargets } from './search-terms';
import type { AliBatchSummary } from './ali-batches';
import type { EbayOffer } from './ebay';

// Vista mínima de una selección, no una copia del DOM ni del cuerpo de petición.
// El agente recibe únicamente referencias comerciales de líneas seleccionadas.
function lineIdentity(line: CartLine) {
  const { lineId, productId, marketplaceId, sellerId, skuId, title, quantity, variant, unitPriceCents, brand, mpn, gtin } = line;
  return { lineId, productId, marketplaceId, sellerId, skuId, title, quantity, variant, unitPriceCents, brand, mpn, gtin,
    url: productLink(line.url), locked: line.locked };
}
function candidateIdentity(offer: Offer, index: number) {
  const { productId, marketplaceId, sellerId, title, variant, packSize, condition, unitPriceCents, availableQuantity,
    brand, mpn, gtin, match, matchReasons, retrievedAt } = offer;
  // No conservar parámetros de afiliación o seguimiento en la vista del agente.
  const direct = 'directUrl' in offer && typeof offer.directUrl === 'string' ? offer.directUrl : offer.url;
  const source = 'source' in offer && typeof offer.source === 'string' ? offer.source : 'desconocido';
  const ebay=offer as EbayOffer;
  return { candidateId: String(index + 1), productId, marketplaceId, sellerId, title, variant, packSize, condition,
    reportedUnitPriceCents: unitPriceCents, availableQuantity, brand, mpn, gtin, match, matchReasons, retrievedAt, source,
    url: productLink(direct), requiresReview: true as const,
    ...(ebay.detail === 'retrieved' ? { ebayDetail:{
      detail:'retrieved' as const,
      ...(typeof ebay.reportedLotSize === 'number' ? { reportedLotSize:ebay.reportedLotSize } : {}),
      ...(ebay.availabilityEstimate ? { availabilityEstimate:ebay.availabilityEstimate } : {}),
      ...(typeof ebay.estimatedAvailableQuantity === 'number' ? { estimatedAvailableQuantity:ebay.estimatedAvailableQuantity } : {}),
    } } : {}) };
}

export function cartEvidence(data: Awaited<ReturnType<typeof analyze>>, batch?: AliBatchSummary) {
  return {
    label: data.label,
    fiscalLevel: 'C' as const,
    market: data.snapshot.market,
    capturedAt: data.snapshot.capturedAt,
    coverage: data.result.original.coverage,
    enabledMarketplaces: data.constraints.enabledMarketplaces,
    externalConstraints: { euOnly: data.euOnly, includeEuWarehouses:data.constraints.includeEuWarehouses, minSellerRating: data.constraints.minSellerRating, maxDeliveryDate: data.constraints.maxDeliveryDate },
    ...(batch ? { aliBatch: { expiresAt: batch.expiresAt, total: batch.total, consulted: batch.consulted, successful: batch.successful, errors: batch.errors, remaining: batch.remaining, otherNotQueried: batch.otherNotQueried, requestsThisBatch: batch.requestsThisBatch, cooldown: batch.cooldown, resumeAfter: batch.resumeAfter } } : {}),
    lines: data.snapshot.lines.filter(line => line.selected).map(line => ({
      original: { ...lineIdentity(line), locked: line.locked || data.constraints.lockedLineIds.includes(line.lineId),
        packSize: data.matchRequirements[line.lineId]?.packSize, condition: data.matchRequirements[line.lineId]?.condition },
      aliQuery: data.aliQueries[line.lineId],
      externalSearch: line.locked || data.constraints.lockedLineIds.includes(line.lineId) ? [] : externalSearchTargets(line, data.constraints.enabledMarketplaces),
      candidates: (data.offersByLine[line.lineId] ?? []).map(candidateIdentity),
    })),
  };
}
export type CartEvidence = ReturnType<typeof cartEvidence>;
