/**
 * SINTÉTICO — catálogo de demostración. Ningún precio, vendedor ni condición procede de una tienda real.
 * Sirve para enseñar el flujo de la extensión mientras G0 y las APIs autorizadas siguen bloqueadas.
 */
import type { CartLine, CartSnapshot, MarketplaceId, Offer, OrderRule, ProviderStatus } from '@cp/core';

export const SYNTHETIC = 'SINTÉTICO' as const;

export interface CatalogEntry {
  /** Clave de búsqueda: MPN de la línea del carrito. */
  mpn: string;
  packSize: number;
  condition: 'new';
  offers: Array<Omit<Offer, 'match' | 'matchReasons' | 'retrievedAt' | 'evidence'>>;
}

const demo = (path: string) => `https://example.invalid/demo/${path}`;

export const DEMO_LINES: CartLine[] = [
  { lineId: 'l1', marketplaceId: 'aliexpress', productId: 'ali-esp32', sellerId: 'ali-tienda-norte', title: 'Placa ESP32-DevKitC V4',
    brand: 'Espressif', mpn: 'ESP32-DEVKITC-32E', variant: { módulo: 'WROOM-32E' }, quantity: 2, selected: true, locked: false,
    unitPriceCents: 690, url: demo('ali-esp32') },
  { lineId: 'l2', marketplaceId: 'aliexpress', productId: 'ali-usbc', sellerId: 'ali-cables-sur', title: 'Cable USB-C a USB-C 60 W',
    brand: 'Ugreen', mpn: 'US286', variant: { longitud: '1 m' }, quantity: 1, selected: true, locked: false,
    unitPriceCents: 549, url: demo('ali-usbc') },
  { lineId: 'l3', marketplaceId: 'aliexpress', productId: 'ali-bme280', sellerId: 'ali-sensores', title: 'Sensor BME280 I2C',
    brand: 'Bosch', mpn: 'BME280', variant: { tensión: '3.3 V' }, quantity: 1, selected: true, locked: false,
    unitPriceCents: 412, url: demo('ali-bme280') },
  { lineId: 'l4', marketplaceId: 'aliexpress', productId: 'ali-an8008', sellerId: 'ali-herramientas', title: 'Multímetro digital AN8008',
    brand: 'ANENG', mpn: 'AN8008', variant: {}, quantity: 1, selected: true, locked: false,
    unitPriceCents: 1899, url: demo('ali-an8008') },
];

export const CATALOG: CatalogEntry[] = [
  { mpn: 'ESP32-DEVKITC-32E', packSize: 1, condition: 'new', offers: [
    { marketplaceId: 'aliexpress', productId: 'ali-esp32-b', sellerId: 'ali-herramientas', title: 'Placa ESP32-DevKitC V4',
      brand: 'Espressif', mpn: 'ESP32-DEVKITC-32E', variant: { módulo: 'WROOM-32E' }, packSize: 1, condition: 'new',
      unitPriceCents: 650, availableQuantity: 40, shipFrom: 'CN', deliveryEstimate: '2026-12-12', rating: 4.8, url: demo('ali-esp32-b') },
    { marketplaceId: 'amazon-es', productId: 'amz-esp32', sellerId: 'amz-vendedor-1', title: 'Placa ESP32-DevKitC V4',
      brand: 'Espressif', mpn: 'ESP32-DEVKITC-32E', variant: { módulo: 'WROOM-32E' }, packSize: 1, condition: 'new',
      unitPriceCents: 899, availableQuantity: 12, shipFrom: 'ES', deliveryEstimate: '2026-11-28', rating: 4.6, url: demo('amz-esp32') },
    // Debe rechazarse: familia ESP8266 aunque el anuncio reutilice el MPN.
    { marketplaceId: 'ebay-es', productId: 'ebay-esp8266', sellerId: 'ebay-vendedor-1', title: 'Placa ESP8266 NodeMCU',
      brand: 'Espressif', mpn: 'ESP32-DEVKITC-32E', variant: { módulo: 'WROOM-32E' }, packSize: 1, condition: 'new',
      unitPriceCents: 390, availableQuantity: 5, shipFrom: 'DE', deliveryEstimate: '2026-12-02', rating: 4.1, url: demo('ebay-esp8266') },
  ] },
  { mpn: 'US286', packSize: 1, condition: 'new', offers: [
    { marketplaceId: 'amazon-es', productId: 'amz-usbc-prime', sellerId: 'amz-vendedor-1', title: 'Cable USB-C a USB-C 60 W',
      brand: 'Ugreen', mpn: 'US286', variant: { longitud: '100 cm' }, packSize: 1, condition: 'new', unitPriceCents: 399,
      conditions: ['amazon-prime'], availableQuantity: 30, shipFrom: 'ES', deliveryEstimate: '2026-11-27', rating: 4.7, url: demo('amz-usbc-prime') },
    { marketplaceId: 'amazon-es', productId: 'amz-usbc', sellerId: 'amz-vendedor-1', title: 'Cable USB-C a USB-C 60 W',
      brand: 'Ugreen', mpn: 'US286', variant: { longitud: '1 m' }, packSize: 1, condition: 'new', unitPriceCents: 529,
      availableQuantity: 30, shipFrom: 'ES', deliveryEstimate: '2026-11-28', rating: 4.7, url: demo('amz-usbc') },
    // Debe rechazarse: pack de 2.
    { marketplaceId: 'ebay-es', productId: 'ebay-usbc-2', sellerId: 'ebay-vendedor-2', title: 'Cable USB-C a USB-C 60 W (2 uds.)',
      brand: 'Ugreen', mpn: 'US286', variant: { longitud: '1 m' }, packSize: 2, condition: 'new', unitPriceCents: 700,
      availableQuantity: 10, shipFrom: 'ES', deliveryEstimate: '2026-11-30', rating: 4.4, url: demo('ebay-usbc-2') },
  ] },
  { mpn: 'BME280', packSize: 1, condition: 'new', offers: [
    { marketplaceId: 'aliexpress', productId: 'ali-bme280-b', sellerId: 'ali-herramientas', title: 'Sensor BME280 I2C',
      brand: 'Bosch', mpn: 'BME280', variant: { tensión: '3300 mV' }, packSize: 1, condition: 'new', unitPriceCents: 395,
      availableQuantity: 100, shipFrom: 'CN', deliveryEstimate: '2026-12-12', rating: 4.8, url: demo('ali-bme280-b') },
    { marketplaceId: 'ebay-es', productId: 'ebay-bme280', sellerId: 'ebay-vendedor-1', title: 'Sensor BME280 I2C',
      brand: 'Bosch', mpn: 'BME280', variant: { tensión: '3.3 V' }, packSize: 1, condition: 'new', unitPriceCents: 380,
      availableQuantity: 8, shipFrom: 'DE', deliveryEstimate: '2026-12-02', rating: 4.1, url: demo('ebay-bme280') },
    // Debe rechazarse: variante de 5 V.
    { marketplaceId: 'amazon-es', productId: 'amz-bme280-5v', sellerId: 'amz-vendedor-2', title: 'Sensor BME280 I2C',
      brand: 'Bosch', mpn: 'BME280', variant: { tensión: '5 V' }, packSize: 1, condition: 'new', unitPriceCents: 450,
      availableQuantity: 20, shipFrom: 'ES', deliveryEstimate: '2026-11-28', rating: 4.5, url: demo('amz-bme280-5v') },
  ] },
  { mpn: 'AN8008', packSize: 1, condition: 'new', offers: [
    { marketplaceId: 'amazon-es', productId: 'amz-an8008', sellerId: 'amz-vendedor-1', title: 'Multímetro digital AN8008',
      brand: 'ANENG', mpn: 'AN8008', variant: {}, packSize: 1, condition: 'new', unitPriceCents: 1699,
      availableQuantity: 6, shipFrom: 'ES', deliveryEstimate: '2026-11-28', rating: 4.5, url: demo('amz-an8008') },
    // Precio no visible: el plan que la use queda incompleto (ausente ≠ 0).
    { marketplaceId: 'ebay-es', productId: 'ebay-an8008', sellerId: 'ebay-vendedor-1', title: 'Multímetro digital AN8008',
      brand: 'ANENG', mpn: 'AN8008', variant: {}, packSize: 1, condition: 'new',
      availableQuantity: 3, shipFrom: 'DE', deliveryEstimate: '2026-12-02', rating: 4.1, url: demo('ebay-an8008') },
  ] },
];

/** Reglas de pedido ficticias. finalCostsKnown solo porque es una demo cerrada; nunca para datos reales sin evidencia. */
export const DEMO_RULES: OrderRule[] = [
  ...['ali-tienda-norte', 'ali-cables-sur', 'ali-sensores', 'ali-herramientas'].map((sellerId): OrderRule => ({
    marketplaceId: 'aliexpress', sellerId, shippingCents: 199, freeShippingAtCents: 1000, finalCostsKnown: true })),
  { marketplaceId: 'amazon-es', shippingCents: 399, freeShippingAtCents: 2900, finalCostsKnown: true },
  { marketplaceId: 'ebay-es', sellerId: 'ebay-vendedor-1', shippingCents: 0, finalCostsKnown: true },
  { marketplaceId: 'ebay-es', sellerId: 'ebay-vendedor-2', shippingCents: 250, finalCostsKnown: true },
];

export const MARKETPLACES: Array<{ id: MarketplaceId; name: string; mode: 'manual' | 'assisted' | 'api'; status: ProviderStatus; note: string }> = [
  { id: 'aliexpress', name: 'AliExpress', mode: 'assisted', status: 'ok', note: 'Carrito leído de la página abierta por el usuario.' },
  { id: 'amazon-es', name: 'Amazon.es', mode: 'manual', status: 'manual', note: 'Oferta manual/asistida; catálogo de ejemplo SINTÉTICO, sin Amazon API integrada (ver discovery-marketplaces).' },
  { id: 'pccomponentes', name: 'PcComponentes', mode: 'manual', status: 'not-queried', note: 'Búsqueda pública asistida y oferta aportada; sin API de comprador integrada.' },
  { id: 'ebay-es', name: 'eBay.es', mode: 'api', status: 'manual', note: 'SINTÉTICO. Futuro: Browse API vía este servidor (el secreto no va en la extensión).' },
];

export function demoSnapshot(now = new Date().toISOString()): CartSnapshot {
  return { fingerprint: `SINTETICO-demo-${now.slice(0, 16)}`, lines: structuredClone(DEMO_LINES), market: 'ES-peninsula', capturedAt: now };
}
