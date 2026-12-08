import { test, expect } from '@playwright/test';
import { ACCOUNTS, attachErrorMonitors, loginAs } from './helpers';

test.describe('RNF — Seguridad RBAC, Usabilidad, Rendimiento y Vista Móvil', () => {
  test('RNF-02 y RNF-03: Login inválido muestra mensaje claro en español', async ({ page }) => {
    await page.goto('/login');
    const lang = await page.locator('html').getAttribute('lang');
    expect(lang?.toLowerCase()).toContain('es');

    await page.locator('input[type="text"], input[name="username"], input[placeholder*="usuario" i]').first().fill('usuario_inexistente');
    await page.locator('input[type="password"]').first().fill('Incorrecta123!');
    await page.locator('button[type="submit"]').click();

    await expect(page.locator('.alert-banner.danger, .form-error').first()).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);
  });

  test('RNF-06 y RF-82: Aislamiento de rutas por rol (Residente y Tesorero)', async ({ page }) => {
    const mon = attachErrorMonitors(page);
    await loginAs(page, ACCOUNTS.residente);

    // Residente aterriza en /resident y ve sus módulos
    await expect(page).toHaveURL(/\/resident/);
    await expect(page.getByRole('heading', { name: 'Mi residencia' })).toBeVisible();
    await page.getByRole('tab', { name: /Estado de cuenta/i }).click();
    const estadoPanel = page.getByRole('tabpanel', { name: /Estado de cuenta/i });
    await expect(estadoPanel.getByText(/CAS-001/).first()).toBeVisible();

    // Residente NO puede entrar a módulos administrativos (muestra Acceso denegado)
    for (const forbidden of ['/configuracion', '/finances', '/backups', '/users', '/mantenimiento']) {
      await page.goto(forbidden);
      await expect(page.getByRole('heading', { name: 'Acceso denegado' })).toBeVisible();
    }

    // Residente SÍ puede entrar a Áreas comunes, Multas y Sugerencias
    for (const allowed of ['/areas-comunes', '/multas', '/sugerencias']) {
      await page.goto(allowed);
      await expect(page).toHaveURL(new RegExp(`${allowed}(\\?.*)?$`));
      await expect(page.locator('.alert-banner.danger')).toHaveCount(0);
    }

    mon.assertClean();
  });

  test('RNF-06: Tesorero accede a Finanzas pero queda bloqueado en Respaldos', async ({ page }) => {
    const mon = attachErrorMonitors(page);
    await loginAs(page, ACCOUNTS.tesorero);

    await page.goto('/finances');
    await expect(page).toHaveURL(/\/finances(\?.*)?$/);
    await expect(page.getByRole('heading', { name: /Gestión Financiera/i }).first()).toBeVisible();

    await page.goto('/backups');
    await expect(page.getByRole('heading', { name: 'Acceso denegado' })).toBeVisible();

    mon.assertClean();
  });

  test('RNF-10: Tiempos de carga de módulos principales por debajo de 4 segundos', async ({ page }) => {
    const mon = attachErrorMonitors(page);
    await loginAs(page, ACCOUNTS.admin);

    for (const route of ['/dashboard', '/configuracion', '/units', '/finances', '/areas-comunes', '/mantenimiento', '/multas', '/sugerencias', '/asambleas', '/directorio']) {
      const t0 = Date.now();
      await page.locator(`.protected-sidebar a[href="${route}"]`).click();
      await expect(page).toHaveURL(new RegExp(`${route}(\\?.*)?$`));
      await expect(page.locator('h1').first()).toBeVisible();
      await expect(page.locator('.loading-state')).toHaveCount(0, { timeout: 5000 });
      const elapsed = Date.now() - t0;
      expect(elapsed, `Ruta ${route} tardó ${elapsed} ms`).toBeLessThan(4000);
    }

    mon.assertClean();
  });

  test('RNF-14: Acceso móvil responsivo para copropietario (390x844)', async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    const mon = attachErrorMonitors(page);

    await loginAs(page, ACCOUNTS.residente);
    await expect(page.getByRole('heading', { name: 'Mi residencia' })).toBeVisible();
    await expect(page.getByRole('link', { name: /Reservar espacio/i })).toBeVisible();

    const overflowResident = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 4);
    expect(overflowResident, 'El portal móvil del residente no debe tener desbordamiento horizontal').toBeFalsy();

    await page.goto('/areas-comunes');
    await expect(page.getByRole('heading', { name: 'Áreas comunes y reservas' })).toBeVisible();
    await expect(page.locator('.alert-banner.danger')).toHaveCount(0);

    mon.assertClean();
    await context.close();
  });
});
