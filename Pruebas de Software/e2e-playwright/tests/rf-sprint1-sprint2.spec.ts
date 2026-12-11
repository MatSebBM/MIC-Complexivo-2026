import { test, expect } from '@playwright/test';
import { ACCOUNTS, attachErrorMonitors, loginAs } from './helpers';

test.describe('RF Sprint 1 y Sprint 2 — Configuración, Mapa, Catastro y Finanzas', () => {
  test('RF-01 a RF-07: Configuración con secciones colapsables sin scroll excesivo', async ({ page }) => {
    const mon = attachErrorMonitors(page);
    await loginAs(page, ACCOUNTS.admin);
    await page.goto('/configuracion');

    await expect(page.getByRole('heading', { name: 'Configuración del conjunto' })).toBeVisible();
    await expect(page.locator('.alert-banner.danger')).toHaveCount(0);

    // Cambiar a pestaña Parámetros y verificar collapse
    await page.getByRole('tab', { name: /Parámetros/i }).click();
    await expect(page.locator('.collapse-panel')).toHaveCount(4);
    await expect(page.locator('.collapse-panel[data-open="true"]')).toHaveCount(1);

    // Abrir Asamblea y quórum y verificar que cierra la anterior
    await page.getByRole('button', { name: /Asamblea y quórum/i }).click();
    await expect(page.locator('.collapse-panel[data-open="true"]')).toHaveCount(1);
    await expect(page.getByText('Periodicidad de asamblea (meses)')).toBeVisible();

    // UX: La barra lateral no muestra scroll visible ni el selector de tema
    await expect(page.locator('.protected-sidebar').getByText('Cambiar tema')).toHaveCount(0);
    const sidebarScrollbar = await page.locator('.protected-sidebar-nav').evaluate((el) => getComputedStyle(el).scrollbarWidth);
    expect(sidebarScrollbar).toBe('none');

    // UX: Cambiar tema forma parte de Configuración → Apariencia
    await page.getByRole('tab', { name: /Apariencia/i }).click();
    const themeSelect = page.getByLabel('Cambiar tema visual');
    await expect(themeSelect).toBeVisible();
    await themeSelect.selectOption('teal-dark');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'teal-dark');
    await themeSelect.selectOption('teal-light');

    mon.assertClean();
  });

  test('RF-02 y UX: Mapa del conjunto adaptado a pantalla sin scroll y con popover reactivo', async ({ page }) => {
    const mon = attachErrorMonitors(page);
    await loginAs(page, ACCOUNTS.admin);
    await page.goto('/dashboard');

    await expect(page.getByRole('heading', { name: 'Mapa del conjunto' })).toBeVisible();
    await expect(page.getByText('ETP-001 · Etapa 1')).toBeVisible();
    await expect(page.getByText('ETP-002 · Etapa 2')).toBeVisible();
    await expect(page.getByText('CAS-001')).toBeVisible();
    await expect(page.getByText('DEP-001')).toBeVisible();

    // No debe existir tarjeta estática "Detalle de vivienda" ni scroll de página
    await expect(page.getByText('Detalle de vivienda')).toHaveCount(0);
    const hasPageScroll = await page.evaluate(() => document.documentElement.scrollHeight > window.innerHeight + 6);
    expect(hasPageScroll, 'La vista Mapa del conjunto no debe requerir scroll vertical').toBeFalsy();

    // Popover reactivo al pasar cursor sobre una casa
    await page.getByRole('button', { name: /CAS-001/i }).hover();
    const tooltip = page.getByRole('tooltip');
    await expect(tooltip).toBeVisible();
    await expect(tooltip).toContainText('Casa CAS-001');
    await expect(tooltip).toContainText('120');
    await expect(tooltip).toContainText(/Propietario|Residente|Arrendatario/);

    // Popover reactivo al pasar cursor sobre un piso
    await page.locator('.plan-piso-card').first().hover();
    await expect(tooltip).toBeVisible();
    await expect(tooltip).toContainText(/PIS-00\d/);

    mon.assertClean();
  });

  test('RF-08 a RF-16 y RF-82 a RF-84: Viviendas, Copropietarios, Ocupaciones, Vehículos, Anexos, Usuarios y Respaldos', async ({ page }) => {
    const mon = attachErrorMonitors(page);
    await loginAs(page, ACCOUNTS.admin);

    // Viviendas e Inmuebles (sin mapa duplicado y sin banner de reglas)
    await page.goto('/units');
    await expect(page.getByRole('heading', { name: 'Viviendas y copropietarios' })).toBeVisible();
    await expect(page.locator('.alert-banner.danger')).toHaveCount(0);
    await expect(page.locator('.plan-map')).toHaveCount(0);

    // Verificar modal Nueva manzana exige elegir Etapa
    await page.getByRole('tab', { name: /Estructura y Registro/i }).click();
    await expect(page.getByText('Reglas de codificación y jerarquía:')).toHaveCount(0);
    await page.getByRole('tab', { name: /2\. Manzanas/i }).click();
    await page.getByRole('button', { name: /Nueva manzana/i }).click();
    await expect(page.getByText('Etapa a la que pertenece')).toBeVisible();
    await page.getByRole('button', { name: 'Cancelar' }).click();

    // Otras pantallas Sprint 1
    for (const [route, heading] of [
      ['/occupancies', /Control de ocupación|Ocupaciones/i],
      ['/vehicles', /Vehículos|Censo vehicular/i],
      ['/property-extras', /Patrimonio complementario|Visitas/i],
      ['/users', /Usuarios/i],
      ['/backups', /Respaldo del conjunto/i],
    ] as const) {
      await page.goto(route);
      await expect(page.getByRole('heading', { name: heading }).first()).toBeVisible();
      await expect(page.locator('.alert-banner.danger')).toHaveCount(0);
    }

    mon.assertClean();
  });

  test('RF-17 a RF-46: Finanzas, Presupuesto, Cartera, Egresos e Informes', async ({ page }) => {
    const mon = attachErrorMonitors(page);
    await loginAs(page, ACCOUNTS.admin);
    await page.goto('/finances');

    await expect(page.getByRole('heading', { name: /Gestión Financiera/i }).first()).toBeVisible();
    await expect(page.locator('.alert-banner.danger')).toHaveCount(0);

    // Recorrer pestañas financieras
    const tabs = page.locator('[role="tab"]');
    const count = await tabs.count();
    expect(count).toBeGreaterThanOrEqual(4);
    for (let i = 0; i < count; i++) {
      await tabs.nth(i).click();
      await expect(page.locator('.alert-banner.danger')).toHaveCount(0);
    }

    mon.assertClean();
  });
});
