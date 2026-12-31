import { test, expect } from '@playwright/test';

test.describe('Kali Marg 3D Simulation Smoke Suite', () => {
  test('renders 3D PBR WebGL scene with zero console errors and interactive controls', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = [];
    page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
    });

    await page.goto('/');
    await page.waitForTimeout(1200);

    // Verify 3D engine badge initialized (3D PBR or 3D PRO)
    const engineText = (await page.locator('#engineOut').textContent())?.trim();
    expect(engineText).toMatch(/^3D (PBR|PRO)/);

    // Verify canvas exists and has non-zero bounds
    const box = await page.locator('#gl').boundingBox();
    expect(box).not.toBeNull();
    expect(box.width).toBeGreaterThan(300);
    expect(box.height).toBeGreaterThan(300);

    // Verify Town Map modal opens and closes cleanly
    await page.locator('#btnMap').click({ force: true });
    await expect(page.locator('#mapModal')).toHaveClass(/open/);
    await page.locator('#btnCloseMap').click({ force: true });
    await expect(page.locator('#mapModal')).not.toHaveClass(/open/);

    // Verify weather cycling & deep night slider
    await page.locator('#btnWeather').click({ force: true });
    await expect(page.locator('#weatherOut')).toHaveText('Rain');

    await page.locator('#btnCycle').click({ force: true });
    await page.locator('#timeSlider').evaluate((el) => {
      el.value = '22.5';
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await page.waitForTimeout(800);
    await expect(page.locator('#phaseOut')).toHaveText('Deep Night');

    // Verify Tour toggle
    await page.locator('#btnTour').click({ force: true });
    await expect(page.locator('#btnTour')).toHaveClass(/active/);
    await page.locator('#btnTour').click({ force: true });

    await page.screenshot({ path: 'tests/kali_marg_smoke_night.png', fullPage: false, animations: 'disabled', timeout: 30_000 });
    expect(errors, errors.join('\n')).toEqual([]);
  });
});
