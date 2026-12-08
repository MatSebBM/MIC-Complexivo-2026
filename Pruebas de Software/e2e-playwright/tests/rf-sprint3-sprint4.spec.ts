import { test, expect } from '@playwright/test';
import { ACCOUNTS, attachErrorMonitors, loginAs } from './helpers';

test.describe('RF Sprint 3 y Sprint 4 — Operaciones, Multas, Sugerencias, Asambleas y Directorio', () => {
  test('HU-07 (RF-47 a RF-54): Áreas comunes, reservas, mudanzas, suspensiones y reporte de uso', async ({ page }) => {
    const mon = attachErrorMonitors(page);
    await loginAs(page, ACCOUNTS.admin);
    await page.goto('/areas-comunes');

    await expect(page.getByRole('heading', { name: 'Áreas comunes y reservas' })).toBeVisible();
    await expect(page.locator('.alert-banner.danger')).toHaveCount(0);

    // Catálogo de espacios
    await page.getByRole('tab', { name: /Catálogo de espacios/i }).click();
    const catalogoPanel = page.getByRole('tabpanel', { name: /Catálogo de espacios/i });
    await expect(catalogoPanel.getByText('Casa Barrial / Salón Comunal')).toBeVisible();
    await expect(catalogoPanel.getByText('Cuarto de Bombas y Cisterna')).toBeVisible();

    // Mudanzas, Suspensiones y Reporte de uso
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

    // RF-55: Intentar eliminar categoría con bienes asignados debe ser rechazado con mensaje claro
    await page.getByRole('tab', { name: /Categorías/i }).click();
    const categoriasPanel = page.getByRole('tabpanel', { name: /Categorías/i });
    const rowSede = categoriasPanel.locator('tr', { hasText: 'SEDE' });
    await expect(rowSede).toBeVisible();
    await rowSede.getByRole('button', { name: 'Eliminar' }).click();
    await expect(page.locator('.alert-banner.danger')).toContainText(/bienes asignados/i);

    // Mantenimientos y daños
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

    // RF-79: Intentar cerrar caso SQ-2026-0002 sin respuesta debe rechazarse
    const rowPend = page.locator('tr', { hasText: 'SQ-2026-0002' });
    await rowPend.getByRole('button', { name: 'Gestionar' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.locator('select').nth(1).selectOption('CERRADO');
    await dialog.getByRole('button', { name: 'Guardar gestión' }).click();
    await expect(page.locator('.alert-banner.danger')).toContainText(/sin una respuesta/i);
    await dialog.getByRole('button', { name: 'Cancelar' }).click();
    await expect(dialog).toBeHidden();

    // RF-81: Informe
    await page.getByRole('tab', { name: /Informe para Directorio/i }).click();
    await expect(page.getByText('Total casos')).toBeVisible();

    mon.assertClean();
  });

  test('HU-10 (RF-64 a RF-71): Asambleas Generales carga convocatorias, quórum, votaciones y actas sin errores', async ({ page }) => {
    const mon = attachErrorMonitors(page);
    await loginAs(page, ACCOUNTS.admin);
    await page.goto('/asambleas');

    await expect(page.getByRole('heading', { name: 'Asambleas generales' })).toBeVisible();
    // Verifica la corrección exacta del reporte del usuario: 0 alertas de error y 2 asambleas visibles
    await expect(page.locator('.alert-banner.danger')).toHaveCount(0);
    const convocatoriasPanel = page.getByRole('tabpanel', { name: /Convocatorias e Historial/i });
    await expect(convocatoriasPanel.getByText('Asamblea General Ordinaria 2026')).toBeVisible();
    await expect(convocatoriasPanel.getByText('Asamblea General Ordinaria — Cierre 2026')).toBeVisible();

    // Seleccionar la asamblea finalizada y revisar Sala y Actas
    await page.locator('tr', { hasText: 'Asamblea General Ordinaria 2026' }).getByRole('button', { name: 'Gestionar' }).click();
    await page.getByRole('tab', { name: /Sala: Quórum y Votaciones/i }).click();
    await expect(page.getByText(/Quórum actual:/i)).toBeVisible();
    await expect(page.getByText('CAS-001')).toBeVisible();

    await page.getByRole('tab', { name: /Actas, Resoluciones e Inasistencias/i }).click();
    await expect(page.getByText('ACTA-2026-001', { exact: true })).toBeVisible();

    mon.assertClean();
  });

  test('HU-11 (RF-72 a RF-77): Directorio vigente, turnos por casas, sesiones y administrador único', async ({ page }) => {
    const mon = attachErrorMonitors(page);
    await loginAs(page, ACCOUNTS.admin);
    await page.goto('/directorio');

    await expect(page.getByRole('heading', { name: 'Directorio y administración' })).toBeVisible();
    await expect(page.locator('.alert-banner.danger')).toHaveCount(0);
    await expect(page.getByText(/Período 2026/i)).toBeVisible();
    await expect(page.getByText('Luis Alberto Castro Molina')).toBeVisible();

    await page.getByRole('tab', { name: /Turnos por casas/i }).click();
    await expect(page.getByText(/Siguiente turno/i)).toBeVisible();

    await page.getByRole('tab', { name: /Sesiones del Directorio/i }).click();
    await expect(page.getByText(/Revisión de cartera vencida/i)).toBeVisible();

    await page.getByRole('tab', { name: /Administrador/i }).click();
    await expect(page.getByText('Jordan Guamán')).toBeVisible();

    mon.assertClean();
  });
});
