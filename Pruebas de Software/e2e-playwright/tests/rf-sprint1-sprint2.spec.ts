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

  test('RF-17 a RF-46: Finanzas, Presupuesto, Cartera, Egresos e Informes (HU-03 a HU-06)', async ({ page }) => {
    const mon = attachErrorMonitors(page);
    await loginAs(page, ACCOUNTS.admin);

    // Alcance estricto Sprint 3: incluye Áreas Comunes y excluye módulos del Sprint 4
    await expect(page.locator('.protected-sidebar').getByText('Áreas Comunes y Reservas')).toBeVisible();
    await expect(page.locator('.protected-sidebar').getByText('Asambleas Generales')).toHaveCount(0);

    await page.goto('/finances');
    await expect(page.getByRole('heading', { name: /Gestión Financiera/i }).first()).toBeVisible();
    await expect(page.locator('.alert-banner.danger')).toHaveCount(0);

    // HU-03 + RF-25: Pestaña Presupuesto y rubros con acordeón exclusivo (4 paneles, 1 abierto a la vez)
    await page.getByRole('tab', { name: /Presupuesto/i }).click();
    await expect(page.locator('.collapse-panel')).toHaveCount(4);
    await expect(page.locator('.collapse-panel[data-open="true"]')).toHaveCount(1);
    await expect(page.getByRole('heading', { name: 'Nuevo rubro' })).toBeVisible();

    await page.getByRole('button', { name: /Presupuesto anual y asignación por rubro/i }).click();
    await expect(page.locator('.collapse-panel[data-open="true"]')).toHaveCount(1);
    await expect(page.getByRole('heading', { name: 'Presupuesto anual', exact: true })).toBeVisible();

    await page.getByRole('button', { name: /Expensas ordinarias y cuotas extraordinarias/i }).click();
    await expect(page.locator('.collapse-panel[data-open="true"]')).toHaveCount(1);
    await expect(page.getByRole('heading', { name: 'Generar expensas ordinarias' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Cuota extraordinaria' })).toBeVisible();

    await page.getByRole('button', { name: /Otros ingresos y cierre mensual/i }).click();
    await expect(page.locator('.collapse-panel[data-open="true"]')).toHaveCount(1);
    await expect(page.getByRole('heading', { name: 'Otros ingresos', exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Cierre mensual y fondo de reserva' })).toBeVisible();

    // HU-04: Pestaña Padrón de alícuotas + Cartera con acordeón exclusivo y paginación
    await page.getByRole('tab', { name: /Padrón de alícuotas/i }).click();
    await expect(page.getByText(/Cuentas por cobrar/i)).toBeVisible();

    // Seleccionar primera vivienda activa y verificar controles en acordeones
    const vivSelect = page.locator('section.sub-panel select').first();
    const firstOpt = await vivSelect.locator('option').nth(1).getAttribute('value');
    expect(firstOpt).toBeTruthy();
    await vivSelect.selectOption(firstOpt!);

    await expect(page.getByRole('button', { name: /Aviso de cobro/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /Certificado al día/i })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Registrar pago total o parcial' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Registrar pago anticipado' })).toBeVisible();

    await page.getByRole('button', { name: /Restricciones por mora y acuerdos de pago/i }).click();
    await expect(page.getByRole('heading', { name: 'Restricciones por mora' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Acuerdos de pago' })).toBeVisible();

    await page.getByRole('button', { name: /Historial de comprobantes y recibos/i }).click();
    await expect(page.locator('.collapse-panel[data-open="true"]')).toHaveCount(1);

    // Probar Aviso de cobro (RF-27) y Certificado de estar al día (RF-33)
    await page.getByRole('button', { name: /Aviso de cobro/i }).click();
    await expect(page.getByRole('heading', { name: /Aviso de cobro —/i })).toBeVisible();
    await page.getByRole('button', { name: /Certificado al día/i }).click();
    await expect(page.locator('.alert-banner.success, .alert-banner.warning').first()).toBeVisible();

    // HU-05: Pestaña Egresos y proveedores
    await page.getByRole('tab', { name: /Egresos/i }).click();
    await expect(page.locator('.alert-banner.danger')).toHaveCount(0);

    // HU-06: Pestaña Informes económicos (Periódico, Por casa, Por rubro + CSV, Presupuesto vs ejecutado, Libro diario, Anual)
    await page.getByRole('tab', { name: /Informes/i }).click();
    await expect(page.getByText(/Informe económico del año en curso/i)).toBeVisible();
    await expect(page.locator('.alert-banner.danger')).toHaveCount(0);

    mon.assertClean();
  });
});
