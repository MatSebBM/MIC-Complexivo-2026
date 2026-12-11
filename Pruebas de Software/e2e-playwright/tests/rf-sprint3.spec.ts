import { test, expect } from '@playwright/test';
import { ACCOUNTS, attachErrorMonitors, loginAs } from './helpers';

test.describe('RF Sprint 3 — Áreas Comunes, Mantenimiento/Inventario, Multas y Sugerencias', () => {
  test('HU-07 (RF-47 a RF-54): Áreas comunes, reservas, mudanzas, suspensiones y reporte de uso', async ({ page }) => {
    const mon = attachErrorMonitors(page);
    await loginAs(page, ACCOUNTS.admin);
    await page.goto('/areas-comunes');

    await expect(page.getByRole('heading', { name: 'Áreas comunes y reservas' })).toBeVisible();
    await expect(page.locator('.alert-banner.danger')).toHaveCount(0);

    await page.getByRole('tab', { name: /Catálogo de espacios/i }).click();
    const catalogoPanel = page.getByRole('tabpanel', { name: /Catálogo de espacios/i });
    await expect(catalogoPanel.getByText('Casa Barrial / Salón Comunal')).toBeVisible();
    await expect(catalogoPanel.getByText('Cuarto de Bombas y Cisterna')).toBeVisible();

    await page.getByRole('tab', { name: /Mudanzas/i }).click();
    await expect(page.getByText(/Avisos de mudanza/i)).toBeVisible();
    await page.getByRole('tab', { name: /Suspensiones/i }).click();
    await expect(page.getByText(/Suspensiones del derecho de uso/i)).toBeVisible();
    await page.getByRole('tab', { name: /Reporte de uso/i }).click();
    await expect(page.getByText('Ingresos alquiler')).toBeVisible();

    mon.assertClean();
  });

  test('HU-08 (RF-55 a RF-58): Mantenimiento, inventario y bloqueo de borrado de categoría con bienes', async ({ page }) => {
    const mon = attachErrorMonitors(page);
    await loginAs(page, ACCOUNTS.admin);
    await page.goto('/mantenimiento');

    await expect(page.getByRole('heading', { name: 'Mantenimiento e inventario' })).toBeVisible();
    await expect(page.locator('.alert-banner.danger')).toHaveCount(0);
    const invPanel = page.getByRole('tabpanel', { name: /Inventario/i });
    await expect(invPanel.getByText('INV-001')).toBeVisible();
    await expect(invPanel.getByText('Bomba hidroneumática principal 5HP')).toBeVisible();

    await page.getByRole('tab', { name: /Categorías/i }).click();
    const categoriasPanel = page.getByRole('tabpanel', { name: /Categorías/i });
    const rowSede = categoriasPanel.locator('tr', { hasText: 'SEDE' });
    await expect(rowSede).toBeVisible();
    await rowSede.getByRole('button', { name: 'Eliminar' }).click();
    await expect(page.locator('.alert-banner.danger')).toContainText(/bienes asignados/i);

    await page.getByRole('tab', { name: /Mantenimientos/i }).click();
    await expect(page.getByText(/HidroServicios del Valle/i)).toBeVisible();
    await page.getByRole('tab', { name: /Daños por responsables/i }).click();
    await expect(page.getByText(/Daños a bienes comunes/i)).toBeVisible();

    mon.assertClean();
  });

  test('HU-09 (RF-59 a RF-63): Multas, catálogo reglamentario y regla de amonestación previa', async ({ page }) => {
    const mon = attachErrorMonitors(page);
    await loginAs(page, ACCOUNTS.admin);
    await page.goto('/multas');

    await expect(page.getByRole('heading', { name: 'Multas y sanciones' })).toBeVisible();
    await expect(page.locator('.alert-banner.danger')).toHaveCount(0);

    await page.getByRole('tab', { name: /Catálogo reglamentario/i }).click();
    await expect(page.getByText('MUL-ASAM')).toBeVisible();
    await expect(page.getByText('MUL-MASC')).toBeVisible();

    await page.getByRole('tab', { name: /Amonestaciones previas/i }).click();
    await expect(page.locator('.alert-banner.danger')).toHaveCount(0);

    mon.assertClean();
  });

  test('HU-12 (RF-78 a RF-81): Sugerencias y quejas con ticket único, bloqueo de cierre sin respuesta e informe', async ({ page }) => {
    const mon = attachErrorMonitors(page);
    await loginAs(page, ACCOUNTS.admin);
    await page.goto('/sugerencias');

    await expect(page.getByRole('heading', { name: 'Sugerencias y quejas' })).toBeVisible();
    await expect(page.locator('.alert-banner.danger')).toHaveCount(0);
    await expect(page.getByText('SQ-2026-0001')).toBeVisible();
    await expect(page.getByText('SQ-2026-0002')).toBeVisible();

    const rowPend = page.locator('tr', { hasText: 'SQ-2026-0002' });
    await rowPend.getByRole('button', { name: 'Gestionar' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.locator('select').nth(1).selectOption('CERRADO');
    await dialog.getByRole('button', { name: 'Guardar gestión' }).click();
    await expect(page.locator('.alert-banner.danger')).toContainText(/sin una respuesta/i);
    await dialog.getByRole('button', { name: 'Cancelar' }).click();
    await expect(dialog).toBeHidden();

    await page.getByRole('tab', { name: /Informe para Directorio/i }).click();
    await expect(page.getByText('Total casos')).toBeVisible();

    mon.assertClean();
  });
});
