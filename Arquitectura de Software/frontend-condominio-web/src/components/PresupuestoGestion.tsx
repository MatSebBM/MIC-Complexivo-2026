import { useEffect, useState, type FormEvent } from 'react';
import axios from 'axios';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { TableFilters, TablePagination, useTableControls } from './TableControls';

type Vivienda = { id: string; codigo: string; activa: boolean };
type Rubro = { id: number; codigo: string; nombre: string; tipo: string; activo: boolean };
type Presupuesto = { id: number; anio: number; monto_aprobado: number; acta_aprobacion?: string };
type CuotaExtra = {
  id: number;
  vivienda_id: string;
  unit_code?: string;
  periodo: string;
  monto: number;
  acta_aprobacion: string;
  destino: string;
  fecha_limite: string;
  status?: string;
};
type OtroIngreso = {
  id: number;
  rubro_codigo: string;
  rubro_nombre: string;
  rubro_tipo: string;
  monto: number;
  concepto: string;
  fecha_ingreso: string;
  forma_pago: string;
  numero_recibo: string;
  anulada: boolean;
  motivo_anulacion?: string | null;
};

type BudgetSection = 'rubros' | 'presupuesto' | 'expensas' | 'ingresos';

export function PresupuestoGestion({
  viviendas = [],
  onChange,
}: {
  viviendas?: Vivienda[];
  onChange?: () => void;
}) {
  const { user } = useAuth();
  const [openSection, setOpenSection] = useState<BudgetSection | null>('rubros');
  const [rubros, setRubros] = useState<Rubro[]>([]);
  const [presupuestos, setPresupuestos] = useState<Presupuesto[]>([]);
  const [extraordinarias, setExtraordinarias] = useState<CuotaExtra[]>([]);
  const [ingresos, setIngresos] = useState<OtroIngreso[]>([]);
  const [error, setError] = useState('');
  const [mensaje, setMensaje] = useState('');
  const [busy, setBusy] = useState(false);

  const hoy = new Date().toISOString().slice(0, 10);
  const mesActual = hoy.slice(0, 7);

  const [rubro, setRubro] = useState({ codigo: '', nombre: '', tipo: 'INGRESO', baseReglamentaria: '' });
  const [presupuesto, setPresupuesto] = useState({
    anio: String(new Date().getFullYear()),
    montoAprobado: '',
    actaAprobacion: '',
  });
  const [linea, setLinea] = useState({ presupuestoId: '', rubroId: '', monto: '' });
  const [expensa, setExpensa] = useState({
    periodo: mesActual,
    valorBase: '',
    rubroId: '',
    viviendaId: '',
    fechaVencimiento: '',
  });
  const [extra, setExtra] = useState({
    viviendaId: '',
    periodo: mesActual,
    monto: '',
    actaAprobacion: '',
    destino: '',
    fechaLimite: hoy,
  });
  const [ingreso, setIngreso] = useState({
    rubroId: '',
    monto: '',
    concepto: '',
    fecha: hoy,
    formaPago: 'TRANSFERENCIA',
  });
  const [cierre, setCierre] = useState(mesActual);

  const toggleSection = (section: BudgetSection) => {
    setOpenSection((prev) => (prev === section ? null : section));
  };

  const cargar = async () => {
    const [r, p, ex, ing] = await Promise.all([
      apiClient.get<Rubro[]>('/sprint2/rubros'),
      apiClient.get<Presupuesto[]>('/sprint2/presupuestos'),
      apiClient.get<CuotaExtra[]>('/sprint2/expensas/extraordinarias').catch(() => ({ data: [] as CuotaExtra[] })),
      apiClient.get<OtroIngreso[]>('/sprint2/ingresos').catch(() => ({ data: [] as OtroIngreso[] })),
    ]);
    setRubros(r.data);
    setPresupuestos(p.data);
    setExtraordinarias(ex.data);
    setIngresos(ing.data);
  };

  useEffect(() => {
    setRubros([]);
    setPresupuestos([]);
    setExtraordinarias([]);
    setIngresos([]);
    void cargar().catch(() => setError('No se pudieron cargar presupuestos y rubros.'));
  }, [user?.activeConjunto?.id]);

  const ejecutar = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    setError('');
    setMensaje('');
    try {
      await fn();
      await cargar();
      onChange?.();
      setMensaje(ok);
    } catch (err) {
      const data = axios.isAxiosError(err) ? err.response?.data : undefined;
      setError(
        typeof data?.message === 'string'
          ? data.message
          : typeof data?.detail === 'string'
            ? data.detail
            : 'No se pudo completar la operación. Revise los datos y vuelva a intentar.',
      );
    } finally {
      setBusy(false);
    }
  };

  const guardar = (event: FormEvent, fn: () => Promise<unknown>, ok: string) => {
    event.preventDefault();
    void ejecutar(fn, ok);
  };

  const anularIngreso = (id: number) => {
    const motivo = window.prompt('Motivo de anulación del ingreso:');
    if (!motivo?.trim()) return;
    void ejecutar(() => apiClient.post(`/sprint2/ingresos/${id}/anular`, { motivo }), 'Ingreso anulado en historial.');
  };

  const vivMap = new Map(viviendas.map((v) => [v.id, v.codigo]));

  const rubrosTable = useTableControls(rubros, (r) => `${r.codigo} ${r.nombre} ${r.tipo}`, 5);
  const extrasTable = useTableControls(
    extraordinarias,
    (e) => `${e.periodo} ${e.unit_code || ''} ${e.acta_aprobacion} ${e.destino}`,
    5,
  );
  const ingresosTable = useTableControls(
    ingresos,
    (i) => `${i.fecha_ingreso} ${i.numero_recibo} ${i.rubro_codigo} ${i.rubro_nombre} ${i.concepto}`,
    5,
  );

  const rubrosActivos = rubros.filter((r) => r.activo).length;

  return (
    <div className="form-grid" style={{ marginTop: '.5rem' }}>
      {error && (
        <div className="alert-banner danger" role="alert">
          <i className="pi pi-exclamation-triangle" aria-hidden="true" />
          <span className="alert-body">{error}</span>
        </div>
      )}
      {mensaje && (
        <div className="alert-banner success" role="status">
          <i className="pi pi-check-circle" aria-hidden="true" />
          <span className="alert-body">{mensaje}</span>
        </div>
      )}

      <div className="collapse-group">
        {/* Panel 1: Catálogo de rubros */}
        <section className="collapse-panel" data-open={openSection === 'rubros'}>
          <button
            type="button"
            className="collapse-trigger"
            aria-expanded={openSection === 'rubros'}
            onClick={() => toggleSection('rubros')}
          >
            <span className="collapse-trigger-title">
              <i className="pi pi-tags" aria-hidden="true" />
              Catálogo de rubros
            </span>
            <span className="collapse-trigger-meta">
              <span className="collapse-summary">
                {rubros.length} registrados · {rubrosActivos} activos
              </span>
              <i className="pi pi-chevron-down collapse-chevron" aria-hidden="true" />
            </span>
          </button>

          <div className="collapse-content" aria-hidden={openSection !== 'rubros'}>
            <div className="collapse-content-inner">
              <div className="collapse-body">
              <div className="panel-split-table">
                <form
                  className="sub-panel"
                  onSubmit={(e) =>
                    guardar(
                      e,
                      async () => {
                        await apiClient.post('/sprint2/rubros', rubro);
                        setRubro({ codigo: '', nombre: '', tipo: 'INGRESO', baseReglamentaria: '' });
                      },
                      'Rubro registrado.',
                    )
                  }
                >
                  <h3>Nuevo rubro</h3>
                  <div className="form-grid-2">
                    <label className="crud-field">
                      Código
                      <input required value={rubro.codigo} onChange={(e) => setRubro({ ...rubro, codigo: e.target.value })} />
                    </label>
                    <label className="crud-field">
                      Tipo
                      <select value={rubro.tipo} onChange={(e) => setRubro({ ...rubro, tipo: e.target.value })}>
                        <option value="INGRESO">Ingreso</option>
                        <option value="EGRESO">Egreso</option>
                        <option value="FONDO_RESERVA">Fondo de reserva</option>
                      </select>
                    </label>
                  </div>
                  <label className="crud-field">
                    Nombre
                    <input required value={rubro.nombre} onChange={(e) => setRubro({ ...rubro, nombre: e.target.value })} />
                  </label>
                  <label className="crud-field">
                    Base reglamentaria
                    <input
                      value={rubro.baseReglamentaria}
                      onChange={(e) => setRubro({ ...rubro, baseReglamentaria: e.target.value })}
                    />
                  </label>
                  <div className="panel-card-footer">
                    <button type="submit" className="button primary session-button" disabled={busy}>
                      <i className="pi pi-save" aria-hidden="true" />
                      Guardar rubro
                    </button>
                  </div>
                </form>

                <div className="sub-panel">
                  <h3>Rubros registrados</h3>
                  <TableFilters table={rubrosTable} placeholder="Buscar código o nombre…" />
                  <div className="table-stage">
                    <div className="crud-table-scroll">
                      <table className="admin-records table-fixed">
                        <thead>
                          <tr>
                            <th scope="col">Rubro</th>
                            <th scope="col" className="table-col-meta">
                              Tipo
                            </th>
                            <th scope="col" className="table-col-status">
                              Estado
                            </th>
                            <th scope="col" className="table-col-action">
                              Acción
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {rubrosTable.rows.length ? (
                            rubrosTable.rows.map((r) => (
                              <tr key={r.id}>
                                <td className="table-cell-truncate" title={`${r.codigo} · ${r.nombre}`}>
                                  <code>{r.codigo}</code> · <strong>{r.nombre}</strong>
                                </td>
                                <td className="table-col-meta">
                                  <span className="status-badge primary">{r.tipo}</span>
                                </td>
                                <td className="table-col-status">
                                  <span className={`status-badge ${r.activo ? 'success' : 'danger'}`}>
                                    {r.activo ? 'Activo' : 'Inactivo'}
                                  </span>
                                </td>
                                <td className="table-col-action">
                                  <button
                                    type="button"
                                    className="button compact"
                                    disabled={busy}
                                    onClick={() =>
                                      void ejecutar(
                                        () => apiClient.patch(`/sprint2/rubros/${r.id}`, { activo: !r.activo }),
                                        r.activo ? 'Rubro desactivado.' : 'Rubro activado.',
                                      )
                                    }
                                  >
                                    {r.activo ? 'Desactivar' : 'Activar'}
                                  </button>
                                </td>
                              </tr>
                            ))
                          ) : (
                            <tr>
                              <td colSpan={4} className="table-empty-cell">
                                No hay rubros que coincidan.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                  <TablePagination table={rubrosTable} />
                </div>
              </div>
              </div>
            </div>
          </div>
        </section>

        {/* Panel 2: Presupuesto anual y asignación por rubro */}
        <section className="collapse-panel" data-open={openSection === 'presupuesto'}>
          <button
            type="button"
            className="collapse-trigger"
            aria-expanded={openSection === 'presupuesto'}
            onClick={() => toggleSection('presupuesto')}
          >
            <span className="collapse-trigger-title">
              <i className="pi pi-chart-bar" aria-hidden="true" />
              Presupuesto anual y asignación por rubro
            </span>
            <span className="collapse-trigger-meta">
              <span className="collapse-summary">
                {presupuestos.length > 0
                  ? presupuestos.map((p) => `${p.anio} ($${Number(p.monto_aprobado).toFixed(2)})`).join(' · ')
                  : 'Sin presupuesto registrado'}
              </span>
              <i className="pi pi-chevron-down collapse-chevron" aria-hidden="true" />
            </span>
          </button>

          <div className="collapse-content" aria-hidden={openSection !== 'presupuesto'}>
            <div className="collapse-content-inner">
              <div className="collapse-body form-grid">
              {presupuestos.length > 0 && (
                <ul className="protected-modules" style={{ margin: 0 }}>
                  {presupuestos.map((p) => (
                    <li key={p.id}>
                      <span>
                        <strong>
                          Año {p.anio} · ${Number(p.monto_aprobado || 0).toFixed(2)}
                        </strong>
                        {p.acta_aprobacion ? ` · Acta ${p.acta_aprobacion}` : ''}
                      </span>
                      <span className="status-badge primary">Aprobado</span>
                    </li>
                  ))}
                </ul>
              )}

              <div className="panel-split-2">
                <form
                  className="sub-panel"
                  onSubmit={(e) =>
                    guardar(e, () => apiClient.post('/sprint2/presupuestos', presupuesto), 'Presupuesto registrado.')
                  }
                >
                  <h3>Presupuesto anual</h3>
                  <div className="form-grid-2">
                    <label className="crud-field">
                      Año
                      <input
                        required
                        type="number"
                        min="2000"
                        max="2100"
                        value={presupuesto.anio}
                        onChange={(e) => setPresupuesto({ ...presupuesto, anio: e.target.value })}
                      />
                    </label>
                    <label className="crud-field">
                      Monto aprobado
                      <input
                        required
                        type="number"
                        min="0.01"
                        step="0.01"
                        value={presupuesto.montoAprobado}
                        onChange={(e) => setPresupuesto({ ...presupuesto, montoAprobado: e.target.value })}
                      />
                    </label>
                  </div>
                  <label className="crud-field">
                    Acta de aprobación
                    <input
                      required
                      value={presupuesto.actaAprobacion}
                      onChange={(e) => setPresupuesto({ ...presupuesto, actaAprobacion: e.target.value })}
                    />
                  </label>
                  <div className="panel-card-footer">
                    <button type="submit" className="button primary session-button" disabled={busy}>
                      <i className="pi pi-save" aria-hidden="true" />
                      Guardar presupuesto
                    </button>
                  </div>
                </form>

                <form
                  className="sub-panel"
                  onSubmit={(e) =>
                    guardar(
                      e,
                      () =>
                        apiClient.put(`/sprint2/presupuestos/${linea.presupuestoId}/lineas`, {
                          rubroId: linea.rubroId,
                          monto: linea.monto,
                        }),
                      'Línea presupuestaria guardada.',
                    )
                  }
                >
                  <h3>Asignar monto a un rubro</h3>
                  <label className="crud-field">
                    Presupuesto
                    <select
                      required
                      value={linea.presupuestoId}
                      onChange={(e) => setLinea({ ...linea, presupuestoId: e.target.value })}
                    >
                      <option value="">Seleccione</option>
                      {presupuestos.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.anio} · ${p.monto_aprobado}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="form-grid-2">
                    <label className="crud-field">
                      Rubro
                      <select required value={linea.rubroId} onChange={(e) => setLinea({ ...linea, rubroId: e.target.value })}>
                        <option value="">Seleccione</option>
                        {rubros
                          .filter((r) => r.activo)
                          .map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.codigo} · {r.nombre}
                            </option>
                          ))}
                      </select>
                    </label>
                    <label className="crud-field">
                      Monto
                      <input
                        required
                        type="number"
                        min="0.01"
                        step="0.01"
                        value={linea.monto}
                        onChange={(e) => setLinea({ ...linea, monto: e.target.value })}
                      />
                    </label>
                  </div>
                  <div className="panel-card-footer">
                    <button type="submit" className="button primary session-button" disabled={busy}>
                      <i className="pi pi-save" aria-hidden="true" />
                      Guardar línea
                    </button>
                  </div>
                </form>
              </div>
              </div>
            </div>
          </div>
        </section>

        {/* Panel 3: Expensas ordinarias y cuotas extraordinarias */}
        <section className="collapse-panel" data-open={openSection === 'expensas'}>
          <button
            type="button"
            className="collapse-trigger"
            aria-expanded={openSection === 'expensas'}
            onClick={() => toggleSection('expensas')}
          >
            <span className="collapse-trigger-title">
              <i className="pi pi-bolt" aria-hidden="true" />
              Expensas ordinarias y cuotas extraordinarias
            </span>
            <span className="collapse-trigger-meta">
              <span className="collapse-summary">
                Generación mensual · {extraordinarias.length} cuotas extraordinarias
              </span>
              <i className="pi pi-chevron-down collapse-chevron" aria-hidden="true" />
            </span>
          </button>

          <div className="collapse-content" aria-hidden={openSection !== 'expensas'}>
            <div className="collapse-content-inner">
              <div className="collapse-body form-grid">
              <div className="panel-split-2">
                <form
                  className="sub-panel"
                  onSubmit={(e) =>
                    guardar(
                      e,
                      () =>
                        apiClient.post('/sprint2/expensas/generar', {
                          periodo: expensa.periodo,
                          valorBase: expensa.valorBase,
                          rubroId: expensa.rubroId || null,
                          viviendaId: expensa.viviendaId || null,
                          fechaVencimiento: expensa.fechaVencimiento || undefined,
                        }),
                      'Expensas generadas correctamente.',
                    )
                  }
                >
                  <h3>Generar expensas ordinarias</h3>
                  <div className="form-grid-2">
                    <label className="crud-field">
                      Período
                      <input
                        required
                        type="month"
                        value={expensa.periodo}
                        onChange={(e) => setExpensa({ ...expensa, periodo: e.target.value })}
                      />
                    </label>
                    <label className="crud-field">
                      Monto total a distribuir
                      <input
                        required
                        type="number"
                        min="0.01"
                        step="0.01"
                        value={expensa.valorBase}
                        onChange={(e) => setExpensa({ ...expensa, valorBase: e.target.value })}
                      />
                    </label>
                  </div>
                  <div className="form-grid-2">
                    <label className="crud-field">
                      Vivienda (opcional)
                      <select value={expensa.viviendaId} onChange={(e) => setExpensa({ ...expensa, viviendaId: e.target.value })}>
                        <option value="">Todas las viviendas activas</option>
                        {viviendas
                          .filter((v) => v.activa)
                          .map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.codigo}
                            </option>
                          ))}
                      </select>
                    </label>
                    <label className="crud-field">
                      Fecha de vencimiento
                      <input
                        type="date"
                        value={expensa.fechaVencimiento}
                        onChange={(e) => setExpensa({ ...expensa, fechaVencimiento: e.target.value })}
                      />
                    </label>
                  </div>
                  <label className="crud-field">
                    Rubro
                    <select value={expensa.rubroId} onChange={(e) => setExpensa({ ...expensa, rubroId: e.target.value })}>
                      <option value="">Sin rubro</option>
                      {rubros
                        .filter((r) => r.activo && ['INGRESO', 'FONDO_RESERVA'].includes(r.tipo))
                        .map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.codigo} · {r.nombre}
                          </option>
                        ))}
                    </select>
                  </label>
                  <div className="panel-card-footer">
                    <button type="submit" className="button primary session-button" disabled={busy}>
                      <i className="pi pi-bolt" aria-hidden="true" />
                      Generar expensas
                    </button>
                  </div>
                </form>

                <form
                  className="sub-panel"
                  onSubmit={(e) => {
                    const unitCode = vivMap.get(extra.viviendaId) || 'VIVIENDA';
                    guardar(
                      e,
                      async () => {
                        await apiClient.post('/sprint2/expensas/extraordinarias', { ...extra, unitCode });
                        setExtra({
                          viviendaId: '',
                          periodo: mesActual,
                          monto: '',
                          actaAprobacion: '',
                          destino: '',
                          fechaLimite: hoy,
                        });
                      },
                      'Cuota extraordinaria registrada.',
                    );
                  }}
                >
                  <h3>Cuota extraordinaria</h3>
                  <div className="form-grid-2">
                    <label className="crud-field">
                      Vivienda
                      <select required value={extra.viviendaId} onChange={(e) => setExtra({ ...extra, viviendaId: e.target.value })}>
                        <option value="">Seleccione vivienda</option>
                        {viviendas
                          .filter((v) => v.activa)
                          .map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.codigo}
                            </option>
                          ))}
                      </select>
                    </label>
                    <label className="crud-field">
                      Monto (USD)
                      <input
                        required
                        type="number"
                        min="0.01"
                        step="0.01"
                        value={extra.monto}
                        onChange={(e) => setExtra({ ...extra, monto: e.target.value })}
                      />
                    </label>
                  </div>
                  <div className="form-grid-2">
                    <label className="crud-field">
                      Período
                      <input
                        required
                        type="month"
                        value={extra.periodo}
                        onChange={(e) => setExtra({ ...extra, periodo: e.target.value })}
                      />
                    </label>
                    <label className="crud-field">
                      Fecha límite
                      <input
                        required
                        type="date"
                        value={extra.fechaLimite}
                        onChange={(e) => setExtra({ ...extra, fechaLimite: e.target.value })}
                      />
                    </label>
                  </div>
                  <div className="form-grid-2">
                    <label className="crud-field">
                      Acta de aprobación
                      <input
                        required
                        placeholder="Ej: ACTA-ASAM-2026-02"
                        value={extra.actaAprobacion}
                        onChange={(e) => setExtra({ ...extra, actaAprobacion: e.target.value })}
                      />
                    </label>
                    <label className="crud-field">
                      Destino
                      <input
                        required
                        placeholder="Ej: Impermeabilización cubierta"
                        value={extra.destino}
                        onChange={(e) => setExtra({ ...extra, destino: e.target.value })}
                      />
                    </label>
                  </div>
                  <div className="panel-card-footer">
                    <button type="submit" className="button primary session-button" disabled={busy}>
                      <i className="pi pi-plus-circle" aria-hidden="true" />
                      Registrar cuota extraordinaria
                    </button>
                  </div>
                </form>
              </div>

              {extraordinarias.length > 0 && (
                <div className="sub-panel form-grid">
                  <h3>Cuotas extraordinarias registradas</h3>
                  <div className="crud-table-scroll">
                    <table className="admin-records">
                      <thead>
                        <tr>
                          <th scope="col">Período</th>
                          <th scope="col">Vivienda</th>
                          <th scope="col">Acta</th>
                          <th scope="col">Destino</th>
                          <th scope="col">Fecha límite</th>
                          <th scope="col">Monto</th>
                          <th scope="col">Estado</th>
                        </tr>
                      </thead>
                      <tbody>
                        {extrasTable.rows.map((ex) => (
                          <tr key={ex.id}>
                            <td>{ex.periodo}</td>
                            <td>
                              <strong>{ex.unit_code || vivMap.get(ex.vivienda_id) || '—'}</strong>
                            </td>
                            <td>
                              <code>{ex.acta_aprobacion}</code>
                            </td>
                            <td>{ex.destino}</td>
                            <td>{ex.fecha_limite}</td>
                            <td>
                              <strong>${Number(ex.monto).toFixed(2)}</strong>
                            </td>
                            <td>
                              <span className="status-badge primary">{ex.status || 'PENDIENTE'}</span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <TablePagination table={extrasTable} />
                </div>
              )}
              </div>
            </div>
          </div>
        </section>

        {/* Panel 4: Otros ingresos y cierre mensual */}
        <section className="collapse-panel" data-open={openSection === 'ingresos'}>
          <button
            type="button"
            className="collapse-trigger"
            aria-expanded={openSection === 'ingresos'}
            onClick={() => toggleSection('ingresos')}
          >
            <span className="collapse-trigger-title">
              <i className="pi pi-lock" aria-hidden="true" />
              Otros ingresos y cierre mensual
            </span>
            <span className="collapse-trigger-meta">
              <span className="collapse-summary">
                {ingresos.length} otros ingresos · Cierre y fondo de reserva
              </span>
              <i className="pi pi-chevron-down collapse-chevron" aria-hidden="true" />
            </span>
          </button>

          <div className="collapse-content" aria-hidden={openSection !== 'ingresos'}>
            <div className="collapse-content-inner">
              <div className="collapse-body form-grid">
              <div className="panel-split-2">
                <form
                  className="sub-panel"
                  onSubmit={(e) =>
                    guardar(
                      e,
                      async () => {
                        await apiClient.post('/sprint2/ingresos', ingreso);
                        setIngreso({ rubroId: '', monto: '', concepto: '', fecha: hoy, formaPago: 'TRANSFERENCIA' });
                      },
                      'Ingreso registrado con número de recibo.',
                    )
                  }
                >
                  <h3>Otros ingresos</h3>
                  <label className="crud-field">
                    Rubro de ingreso
                    <select
                      required
                      value={ingreso.rubroId}
                      onChange={(e) => setIngreso({ ...ingreso, rubroId: e.target.value })}
                    >
                      <option value="">Seleccione rubro</option>
                      {rubros
                        .filter((r) => r.activo && ['INGRESO', 'FONDO_RESERVA'].includes(r.tipo))
                        .map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.codigo} · {r.nombre} ({r.tipo})
                          </option>
                        ))}
                    </select>
                  </label>
                  <div className="form-grid-2">
                    <label className="crud-field">
                      Monto (USD)
                      <input
                        required
                        type="number"
                        min="0.01"
                        step="0.01"
                        value={ingreso.monto}
                        onChange={(e) => setIngreso({ ...ingreso, monto: e.target.value })}
                      />
                    </label>
                    <label className="crud-field">
                      Fecha
                      <input
                        required
                        type="date"
                        value={ingreso.fecha}
                        onChange={(e) => setIngreso({ ...ingreso, fecha: e.target.value })}
                      />
                    </label>
                  </div>
                  <div className="form-grid-2">
                    <label className="crud-field">
                      Concepto
                      <input
                        required
                        placeholder="Alquiler / Reciclaje / Intereses"
                        value={ingreso.concepto}
                        onChange={(e) => setIngreso({ ...ingreso, concepto: e.target.value })}
                      />
                    </label>
                    <label className="crud-field">
                      Forma de pago
                      <select value={ingreso.formaPago} onChange={(e) => setIngreso({ ...ingreso, formaPago: e.target.value })}>
                        <option value="TRANSFERENCIA">Transferencia</option>
                        <option value="DEPOSITO">Depósito</option>
                        <option value="CHEQUE">Cheque</option>
                        <option value="EFECTIVO">Efectivo</option>
                      </select>
                    </label>
                  </div>
                  <div className="panel-card-footer">
                    <button type="submit" className="button primary session-button" disabled={busy}>
                      <i className="pi pi-dollar" aria-hidden="true" />
                      Registrar ingreso
                    </button>
                  </div>
                </form>

                <form
                  className="sub-panel"
                  onSubmit={(e) => {
                    if (!window.confirm(`¿Cerrar el período ${cierre}?`)) {
                      e.preventDefault();
                      return;
                    }
                    guardar(e, () => apiClient.post(`/sprint2/cierres/${cierre}`), 'Período cerrado y fondo de reserva separado.');
                  }}
                >
                  <h3>Cierre mensual y fondo de reserva</h3>
                  <p style={{ fontSize: '.84rem', margin: 0 }}>
                    Antes de cerrar, revise los pagos y egresos pendientes del mes. Al cerrar se separa automáticamente el porcentaje configurado para el fondo de reserva y el período queda protegido contra modificaciones.
                  </p>
                  <label className="crud-field">
                    Período a cerrar
                    <input required type="month" value={cierre} onChange={(e) => setCierre(e.target.value)} />
                  </label>
                  <div className="panel-card-footer">
                    <button type="submit" className="button session-button" disabled={busy}>
                      <i className="pi pi-lock" aria-hidden="true" />
                      Cerrar mes
                    </button>
                  </div>
                </form>
              </div>

              {ingresos.length > 0 && (
                <div className="sub-panel form-grid">
                  <h3>Otros ingresos registrados</h3>
                  <div className="crud-table-scroll">
                    <table className="admin-records">
                      <thead>
                        <tr>
                          <th scope="col">Fecha</th>
                          <th scope="col">Recibo</th>
                          <th scope="col">Rubro</th>
                          <th scope="col">Concepto</th>
                          <th scope="col">Forma</th>
                          <th scope="col">Monto</th>
                          <th scope="col">Estado</th>
                          <th scope="col" className="table-actions">
                            Acción
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {ingresosTable.rows.map((ing) => (
                          <tr key={ing.id}>
                            <td>{ing.fecha_ingreso}</td>
                            <td>
                              <code>{ing.numero_recibo}</code>
                            </td>
                            <td>
                              {ing.rubro_codigo} · {ing.rubro_nombre}
                            </td>
                            <td>{ing.concepto}</td>
                            <td>{ing.forma_pago}</td>
                            <td>
                              <strong>${Number(ing.monto).toFixed(2)}</strong>
                            </td>
                            <td>
                              <span className={`status-badge ${ing.anulada ? 'danger' : 'success'}`} title={ing.motivo_anulacion || ''}>
                                {ing.anulada ? 'ANULADO' : 'VIGENTE'}
                              </span>
                            </td>
                            <td className="table-actions">
                              {!ing.anulada && (
                                <button
                                  type="button"
                                  className="button compact danger"
                                  disabled={busy}
                                  onClick={() => anularIngreso(ing.id)}
                                >
                                  Anular
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <TablePagination table={ingresosTable} />
                </div>
              )}
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
