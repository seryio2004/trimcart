/**
 * Contratos comunes del dominio (spec §5.3). NO son campos de AliExpress ni de Amazon.
 * Cambios en este archivo: solo el coordinador (claude), previo ADR en docs/decisions/.
 *
 * Reglas:
 * - Todos los importes en céntimos enteros (Cents). Ausencia de dato = undefined, NUNCA 0.
 * - Los identificadores (productId, sellerId, skuId) solo son únicos dentro de marketplaceId.
 * - No almacenar dirección postal, credenciales, cookies, tokens ni identificadores de sesión.
 */

export type Cents = number; // entero; moneda EUR en el MVP
export type Evidence = 'explicit' | 'observed' | 'inferred' | 'unknown';
export type MarketplaceId = 'aliexpress' | 'amazon-es' | (string & {});
export type MatchLevel = 'exact' | 'compatible' | 'uncertain' | 'rejected';
export type ProviderStatus = 'ok' | 'not-queried' | 'blocked' | 'manual' | 'error';

export interface CartLine {
  lineId: string;
  marketplaceId: MarketplaceId;
  productId: string;
  skuId?: string;
  sellerId?: string;
  title: string;
  variant: Record<string, string>;
  quantity: number;
  selected: boolean;
  url: string;
  locked: boolean;
  unitPriceCents?: Cents;
  gtin?: string;
  mpn?: string;
  brand?: string;
  imageUrl?: string;
}

export interface Offer {
  marketplaceId: MarketplaceId;
  gtin?: string;
  mpn?: string;
  brand?: string;
  productId: string;
  skuId?: string;
  sellerId?: string;
  url: string;
  title: string;
  variant: Record<string, string>;
  packSize?: number;
  condition?: 'new' | 'used' | 'refurbished' | 'unknown';
  unitPriceCents?: Cents;
  availableQuantity?: number;
  shipFrom?: string;
  deliveryEstimate?: string;
  rating?: number;
  /** Condiciones necesarias para el precio (Prime, cupón, membresía). */
  conditions?: string[];
  match: MatchLevel;
  matchReasons?: string[];
  retrievedAt: string; // ISO 8601
  evidence: Evidence;
}

export interface GroupEvidence {
  tariffCode?: string;
  groupId?: string;
  consignmentId?: string;
  evidence: Evidence;
  source: string;
  observedAt: string;
}

export interface Quote {
  marketplaceId: MarketplaceId;
  orderGroupId: string;
  fingerprint: string;
  market: string; // p. ej. 'ES-peninsula'
  currency: 'EUR';
  totalCents: Cents;
  itemsCents?: Cents;
  shippingCents?: Cents;
  vatCents?: Cents;
  dutyCents?: Cents;
  handlingCents?: Cents;
  discountsCents?: Cents;
  otherCents?: Cents;
  /** Componentes que ya están incluidos en totalCents (no volver a sumar). */
  includedInTotal?: Array<'items' | 'shipping' | 'vat' | 'duty' | 'handling' | 'discounts' | 'other'>;
  groups?: GroupEvidence[];
  breakdownComplete: boolean;
  status: 'estimated' | 'checkout-observed';
  observedAt: string;
}

export interface PlanSelection {
  lineId: string;
  offer: Offer;
  quantity: number;
}

export interface PurchasePlan {
  id: string;
  kind: 'original' | 'aliexpress-optimized' | 'single-external' | 'mixed' | 'fewest-changes' | 'fewest-groups';
  selections: PlanSelection[];
  quotes: Quote[];
  totalCents?: Cents; // ausente si no se puede determinar el total final
  missingCosts: string[];
  status: 'estimated' | 'checkout-observed' | 'incomplete';
  /** Plataformas no consultadas o bloqueadas (AC14). */
  coverage: Record<MarketplaceId, ProviderStatus>;
  explanation: string[];
}

export interface CartSnapshot {
  fingerprint: string;
  lines: CartLine[];
  market: string;
  capturedAt: string;
  baseline?: Quote;
}

export interface UserConstraints {
  exactMatchesOnly: boolean; // true por defecto
  minSellerRating?: number;
  maxDeliveryDate?: string;
  lockedLineIds: string[];
  includeEuWarehouses: boolean;
  minSavingsCents: Cents;
  enabledMarketplaces: MarketplaceId[];
  ownedMemberships: string[]; // p. ej. ['amazon-prime']; nunca se presupone
}

/** Contrato de proveedor de ofertas (spec §5.1). */
export interface OfferProvider {
  readonly marketplaceId: MarketplaceId;
  readonly mode: 'manual' | 'assisted' | 'api';
  status(): Promise<ProviderStatus>;
  findOffers(line: CartLine, constraints: UserConstraints): Promise<Offer[]>;
}

/** Contrato de proveedor de cotizaciones por pedido. */
export interface QuoteProvider {
  readonly marketplaceId: MarketplaceId;
  quote(selections: PlanSelection[], market: string): Promise<Quote | undefined>;
}
