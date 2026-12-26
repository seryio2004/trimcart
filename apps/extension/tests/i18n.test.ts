import { readFileSync } from 'node:fs';
import { matchOffer, type CartLine, type Offer } from '@cp/core';
import { describe, expect, it } from 'vitest';
import { translate, translateDynamic } from '../src/i18n';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

describe('idiomas', () => {
  it('conserva los mismos huecos en cada traducción', () => {
    const entries = [...read('../src/i18n.ts').matchAll(/^  '((?:[^'\\]|\\.)*)': '((?:[^'\\]|\\.)*)',$/gm)];
    expect(entries.length).toBeGreaterThan(200);
    const slots = (text: string) => (text.match(/\{\d\}/g) ?? []).sort();
    for (const [, es, en] of entries) expect(slots(en!), es).toEqual(slots(es!));
  });

  it('rellena huecos y conserva los textos desconocidos', () => {
    expect(translate('es', '{0} de {1}', [1, 3])).toBe('1 de 3');
    expect(translate('en', '{0} de {1}', [1, 3])).toBe('1 of 3');
    expect(translateDynamic('en', 'SINTÉTICO · AliExpress API · catálogo')).toBe('SYNTHETIC · AliExpress API · catalogue');
    expect(translateDynamic('en', 'Variante incompatible: color')).toBe('Incompatible variant: color');
    expect(translateDynamic('en', 'constructor · otro')).toBe('constructor · otro');
  });

  it('traduce todos los motivos que emite el motor', () => {
    const source = read('../../../packages/core/src/matching/index.ts');
    const reasons = [...source.matchAll(/(?:push\(|reasons: \[)['`]([^'`$]+?)(?:: \$\{key\})?['`]/g)].map(m => m[1]!);
    expect(reasons.length).toBeGreaterThan(12);
    for (const reason of reasons) if (reason !== 'Compatible') expect(translateDynamic('en', reason), reason).not.toBe(reason);
    const line = { title: 'A', variant: {}, mpn: 'X1', brand: 'B' } as CartLine;
    expect(matchOffer(line, { ...line, mpn: 'X2' } as unknown as Offer).reasons).toContain('MPN diferente');
  });

  it('define los mismos mensajes del manifiesto en cada idioma', () => {
    const used = [...read('../public/manifest.json').matchAll(/__MSG_(\w+)__/g)].map(m => m[1]!);
    for (const locale of ['en', 'es', 'ca']) {
      const messages = JSON.parse(read(`../public/_locales/${locale}/messages.json`));
      for (const key of [...used, 'panelLang']) expect(messages[key]?.message, locale + key).toBeTruthy();
      expect(messages.extDescription.message.length).toBeLessThanOrEqual(132); // Chrome Web Store
    }
  });
});
