import { test, expect } from '@playwright/test';
import { createReview } from '../../apps/mcp/src/review';

test('SINTÉTICO · del navegador al agente, repetición inestable y recargo desconocido', async ({ page }) => {
  const session = await createReview({ title: 'SINTÉTICO', lines:[{ title:'Cable', quantity:2 }], synthetic:true, openBrowser:false });
  try {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(session.url);
    await expect(page.getByText('2 × Cable')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.locator('#originaltotalCents').fill('42,70');
    await page.locator('#alternativetotalCents').fill('41.50');
    await page.locator('#originalAgaintotalCents').fill('42,71');
    const send = async () => {
      await page.locator('#same').check();
      await page.getByText('Comparar y enviar al agente').click();
    };
    await send();
    await expect(page.getByRole('status')).toContainText('cambió');
    expect(session.read().step).toBe('unstable');
    await page.locator('#originalAgaintotalCents').fill('42,70');
    await send();
    await expect(page.getByRole('status')).toContainText('Ahorras 1,20');
    expect(session.read().savingsCents).toBe(120);
    expect(session.read().surchargeSavingsCents).toBeUndefined();
    await page.reload();
    await expect(page.getByRole('status')).toContainText('Recargo sin confirmar');
    await page.getByText('Borrar importes').click();
    await expect(page.locator('#originaltotalCents')).toHaveValue('');
    expect(session.read().step).toBe('pending');
  } finally { session.close(); }
});
