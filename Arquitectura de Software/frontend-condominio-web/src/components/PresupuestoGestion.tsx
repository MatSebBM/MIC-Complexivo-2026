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

type PresupuestoMode = 'all' | 'rubros' | 'presupuesto' | 'expensas' | 'otros_ingresos';
type PresupuestoFormType = 'rubro' | 'presupuesto' | 'linea' | 'expensa' | 'extra' | 'ingreso' | 'cierre' | null;

const FORM_TITLES: Record<Exclude<PresupuestoFormType, null>, string> = {
  rubro: 'Nuevo rubro',
  presupuesto: 'Nuevo presupuesto anual',
  linea: 'Asignar monto a un rubro',
  expensa: 'Generar expensas ordinarias',
  extra: 'Registrar cuota extraordinaria',
  ingreso: 'Registrar otro ingreso',
  cierre: 'Cierre mensual y fondo de reserva',
};

export function PresupuestoGestion({
  viviendas = [],
  onChange,
  mode = 'all',
  initialForm = null,
  onRegistered,
}: {
  viviendas?: Vivienda[];
  onChange?: () => void;
  mode?: PresupuestoMode;
  initialForm?: PresupuestoFormType;
  onRegistered?: () => void;
}) {
  const { user } = useAuth();
  const [activeForm, setActiveForm] = useState<PresupuestoFormType>(initialForm);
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

  useEffect(() => {
    if (initialForm) {
      setActiveForm(initialForm);
    }
  }, [initialForm]);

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

  const ejecutar = async (fn: () => Promise<unknown>, ok: string): Promise<boolean> => {
    setBusy(true);
    setError('');
    setMensaje('');
    try {
      await fn();
      await cargar();
      onChange?.();
      setMensaje(ok);
      return true;
    } catch (err) {
      const data = axios.isAxiosError(err) ? err.response?.data : undefined;
      setError(
        typeof data?.message === 'string'
          ? data.message
          : typeof data?.detail === 'string'
            ? data.detail
            : 'No se pudo completar la operación. Revise los datos y vuelva a intentar.',
      );
      return false;
    } finally {
      setBusy(false);
    }
  };

  const guardar = async (event: FormEvent, fn: () => Promise<unknown>, ok: string) => {
    event.preventDefault();
    const saved = await ejecutar(fn, ok);
    if (saved) {
      setActiveForm(null);
      onRegistered?.();
    }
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

  const showRubros = mode === 'all' || mode === 'rubros';
  const showPresupuesto = mode === 'all' || mode === 'presupuesto';
  const showExpensas = mode === 'all' || mode === 'expensas';
  const showOtrosIngresos = mode === 'all' || mode === 'otros_ingresos';

  const closeModal = () => {
    if (!busy) setActiveForm(null);
  };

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

      {showRubros && (
        <div className="sub-panel form-grid">
          <div className="card-header-bar">
            <h3>Rubros registrados</h3>
            <button type="button" className="button primary compact" onClick={() => setActiveForm('rubro')}>
              <i className="pi pi-plus" aria-hidden="true" />
              Nuevo rubro
            </button>
          </div>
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
      )}

      {showPresupuesto && (
        <div className="sub-panel form-grid">
          <div className="card-header-bar">
            <h3>Presupuestos aprobados</h3>
            <div className="toolbar-actions">
              <button type="button" className="button primary compact" onClick={() => setActiveForm('presupuesto')}>
                <i className="pi pi-plus" aria-hidden="true" />
                Nuevo presupuesto
              </button>
              <button type="button" className="button compact" onClick={() => setActiveForm('linea')}>
                <i className="pi pi-sliders-h" aria-hidden="true" />
                Asignar monto a rubro
              </button>
            </div>
          </div>
          <div className="crud-table-scroll">
            <table className="admin-records" aria-label="Presupuestos anuales">
              <thead>
                <tr>
                  <th scope="col">Año</th>
                  <th scope="col">Monto aprobado</th>
                  <th scope="col">Acta de aprobación</th>
                  <th scope="col">Estado</th>
                </tr>
              </thead>
              <tbody>
                {presupuestos.length > 0 ? (
                  presupuestos.map((p) => (
                    <tr key={p.id}>
                      <td>
                        <strong>{p.anio}</strong>
                      </td>
                      <td>
                        <strong>${Number(p.monto_aprobado || 0).toFixed(2)}</strong>
                      </td>
                      <td>{p.acta_aprobacion || '—'}</td>
                      <td>
                        <span className="status-badge primary">Aprobado</span>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={4} className="table-empty-cell">
                      No hay presupuestos registrados.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {showExpensas && (
        <div className="sub-panel form-grid">
          <div className="card-header-bar">
            <h3>Cuotas extraordinarias registradas</h3>
            <div className="toolbar-actions">
              <button type="button" className="button primary compact" onClick={() => setActiveForm('extra')}>
                <i className="pi pi-plus" aria-hidden="true" />
                Registrar cuota extraordinaria
              </button>
              <button type="button" className="button compact" onClick={() => setActiveForm('expensa')}>
                <i className="pi pi-bolt" aria-hidden="true" />
                Generar expensas ordinarias
              </button>
            </div>
          </div>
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
                {extrasTable.rows.length > 0 ? (
                  extrasTable.rows.map((ex) => (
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
                  ))
                ) : (
                  <tr>
                    <td colSpan={7} className="table-empty-cell">
                      No hay cuotas extraordinarias registradas.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {extraordinarias.length > 0 && <TablePagination table={extrasTable} />}
        </div>
      )}

      {showOtrosIngresos && (
        <div className="sub-panel form-grid">
          <div className="card-header-bar">
            <h3>Otros ingresos registrados</h3>
            <div className="toolbar-actions">
              <button type="button" className="button primary compact" onClick={() => setActiveForm('ingreso')}>
                <i className="pi pi-plus" aria-hidden="true" />
                Registrar ingreso
              </button>
              <button type="button" className="button compact" onClick={() => setActiveForm('cierre')}>
                <i className="pi pi-lock" aria-hidden="true" />
                Cierre mensual
              </button>
            </div>
          </div>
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
                {ingresosTable.rows.length > 0 ? (
                  ingresosTable.rows.map((ing) => (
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
                        <span
                          className={`status-badge ${ing.anulada ? 'danger' : 'success'}`}
                          title={ing.motivo_anulacion || ''}
                        >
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
                  ))
                ) : (
                  <tr>
                    <td colSpan={8} className="table-empty-cell">
                      No hay otros ingresos registrados.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {ingresos.length > 0 && <TablePagination table={ingresosTable} />}
        </div>
      )}

      {activeForm && (
        <>
          <div className="backdrop" onClick={closeModal} />
          <div className="dialog-positioner" role="dialog" aria-modal="true" aria-label={FORM_TITLES[activeForm]}>
            <div className="dialog">
              {activeForm === 'rubro' && (
                <form
                  onSubmit={(e) =>
                    void guardar(
                      e,
                      async () => {
                        await apiClient.post('/sprint2/rubros', rubro);
                        setRubro({ codigo: '', nombre: '', tipo: 'INGRESO', baseReglamentaria: '' });
                      },
                      'Rubro registrado.',
                    )
                  }
                >
                  <div className="dialog-header">
                    <h2 className="dialog-title">
                      <i className="pi pi-tags" aria-hidden="true" />
                      {FORM_TITLES.rubro}
                    </h2>
                    <button type="button" className="button icon-button" aria-label="Cerrar" onClick={closeModal}>
                      <i className="pi pi-times" aria-hidden="true" />
                    </button>
                  </div>
                  <div className="form-grid">
                    <div className="form-grid-2">
                      <label className="crud-field">
                        Código
                        <input
                          required
                          value={rubro.codigo}
                          onChange={(e) => setRubro({ ...rubro, codigo: e.target.value })}
                        />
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
                      <input
                        required
                        value={rubro.nombre}
                        onChange={(e) => setRubro({ ...rubro, nombre: e.target.value })}
                      />
                    </label>
                    <label className="crud-field">
                      Base reglamentaria
                      <input
                        value={rubro.baseReglamentaria}
                        onChange={(e) => setRubro({ ...rubro, baseReglamentaria: e.target.value })}
                      />
                    </label>
                  </div>
                  <div className="actions">
                    <button type="button" className="button session-button" disabled={busy} onClick={closeModal}>
                      <i className="pi pi-times" aria-hidden="true" />
                      Cerrar
                    </button>
                    <button type="submit" className="button primary session-button" disabled={busy}>
                      <i className="pi pi-save" aria-hidden="true" />
                      Guardar rubro
                    </button>
                  </div>
                </form>
              )}

              {activeForm === 'presupuesto' && (
                <form
                  onSubmit={(e) =>
                    void guardar(
                      e,
                      () => apiClient.post('/sprint2/presupuestos', presupuesto),
                      'Presupuesto registrado.',
                    )
                  }
                >
                  <div className="dialog-header">
                    <h2 className="dialog-title">
                      <i className="pi pi-chart-bar" aria-hidden="true" />
                      {FORM_TITLES.presupuesto}
                    </h2>
                    <button type="button" className="button icon-button" aria-label="Cerrar" onClick={closeModal}>
                      <i className="pi pi-times" aria-hidden="true" />
                    </button>
                  </div>
                  <div className="form-grid">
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
                  </div>
                  <div className="actions">
                    <button type="button" className="button session-button" disabled={busy} onClick={closeModal}>
                      <i className="pi pi-times" aria-hidden="true" />
                      Cerrar
                    </button>
                    <button type="submit" className="button primary session-button" disabled={busy}>
                      <i className="pi pi-save" aria-hidden="true" />
                      Guardar presupuesto
                    </button>
                  </div>
                </form>
              )}

              {activeForm === 'linea' && (
                <form
                  onSubmit={(e) =>
                    void guardar(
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
                  <div className="dialog-header">
                    <h2 className="dialog-title">
                      <i className="pi pi-sliders-h" aria-hidden="true" />
                      {FORM_TITLES.linea}
                    </h2>
                    <button type="button" className="button icon-button" aria-label="Cerrar" onClick={closeModal}>
                      <i className="pi pi-times" aria-hidden="true" />
                    </button>
                  </div>
                  <div className="form-grid">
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
                        <select
                          required
                          value={linea.rubroId}
                          onChange={(e) => setLinea({ ...linea, rubroId: e.target.value })}
                        >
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
                  </div>
                  <div className="actions">
                    <button type="button" className="button session-button" disabled={busy} onClick={closeModal}>
                      <i className="pi pi-times" aria-hidden="true" />
                      Cerrar
                    </button>
                    <button type="submit" className="button primary session-button" disabled={busy}>
                      <i className="pi pi-save" aria-hidden="true" />
                      Guardar línea
                    </button>
                  </div>
                </form>
              )}

              {activeForm === 'expensa' && (
                <form
                  onSubmit={(e) =>
                    void guardar(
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
                  <div className="dialog-header">
                    <h2 className="dialog-title">
                      <i className="pi pi-bolt" aria-hidden="true" />
                      {FORM_TITLES.expensa}
                    </h2>
                    <button type="button" className="button icon-button" aria-label="Cerrar" onClick={closeModal}>
                      <i className="pi pi-times" aria-hidden="true" />
                    </button>
                  </div>
                  <div className="form-grid">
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
                        <select
                          value={expensa.viviendaId}
                          onChange={(e) => setExpensa({ ...expensa, viviendaId: e.target.value })}
                        >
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
                      <select
                        value={expensa.rubroId}
                        onChange={(e) => setExpensa({ ...expensa, rubroId: e.target.value })}
                      >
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
                  </div>
                  <div className="actions">
                    <button type="button" className="button session-button" disabled={busy} onClick={closeModal}>
                      <i className="pi pi-times" aria-hidden="true" />
                      Cerrar
                    </button>
                    <button type="submit" className="button primary session-button" disabled={busy}>
                      <i className="pi pi-bolt" aria-hidden="true" />
                      Generar expensas
                    </button>
                  </div>
                </form>
              )}

              {activeForm === 'extra' && (
                <form
                  onSubmit={(e) => {
                    const unitCode = vivMap.get(extra.viviendaId) || 'VIVIENDA';
                    void guardar(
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
                  <div className="dialog-header">
                    <h2 className="dialog-title">
                      <i className="pi pi-plus-circle" aria-hidden="true" />
                      {FORM_TITLES.extra}
                    </h2>
                    <button type="button" className="button icon-button" aria-label="Cerrar" onClick={closeModal}>
                      <i className="pi pi-times" aria-hidden="true" />
                    </button>
                  </div>
                  <div className="form-grid">
                    <div className="form-grid-2">
                      <label className="crud-field">
                        Vivienda
                        <select
                          required
                          value={extra.viviendaId}
                          onChange={(e) => setExtra({ ...extra, viviendaId: e.target.value })}
                        >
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
                  </div>
                  <div className="actions">
                    <button type="button" className="button session-button" disabled={busy} onClick={closeModal}>
                      <i className="pi pi-times" aria-hidden="true" />
                      Cerrar
                    </button>
                    <button type="submit" className="button primary session-button" disabled={busy}>
                      <i className="pi pi-plus-circle" aria-hidden="true" />
                      Registrar cuota extraordinaria
                    </button>
                  </div>
                </form>
              )}

              {activeForm === 'ingreso' && (
                <form
                  onSubmit={(e) =>
                    void guardar(
                      e,
                      async () => {
                        await apiClient.post('/sprint2/ingresos', ingreso);
                        setIngreso({ rubroId: '', monto: '', concepto: '', fecha: hoy, formaPago: 'TRANSFERENCIA' });
                      },
                      'Ingreso registrado con número de recibo.',
                    )
                  }
                >
                  <div className="dialog-header">
                    <h2 className="dialog-title">
                      <i className="pi pi-dollar" aria-hidden="true" />
                      {FORM_TITLES.ingreso}
                    </h2>
                    <button type="button" className="button icon-button" aria-label="Cerrar" onClick={closeModal}>
                      <i className="pi pi-times" aria-hidden="true" />
                    </button>
                  </div>
                  <div className="form-grid">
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
                        <select
                          value={ingreso.formaPago}
                          onChange={(e) => setIngreso({ ...ingreso, formaPago: e.target.value })}
                        >
                          <option value="TRANSFERENCIA">Transferencia</option>
                          <option value="DEPOSITO">Depósito</option>
                          <option value="CHEQUE">Cheque</option>
                          <option value="EFECTIVO">Efectivo</option>
                        </select>
                      </label>
                    </div>
                  </div>
                  <div className="actions">
                    <button type="button" className="button session-button" disabled={busy} onClick={closeModal}>
                      <i className="pi pi-times" aria-hidden="true" />
                      Cerrar
                    </button>
                    <button type="submit" className="button primary session-button" disabled={busy}>
                      <i className="pi pi-dollar" aria-hidden="true" />
                      Registrar ingreso
                    </button>
                  </div>
                </form>
              )}

              {activeForm === 'cierre' && (
                <form
                  onSubmit={(e) => {
                    if (!window.confirm(`¿Cerrar el período ${cierre}?`)) {
                      e.preventDefault();
                      return;
                    }
                    void guardar(
                      e,
                      () => apiClient.post(`/sprint2/cierres/${cierre}`),
                      'Período cerrado y fondo de reserva separado.',
                    );
                  }}
                >
                  <div className="dialog-header">
                    <h2 className="dialog-title">
                      <i className="pi pi-lock" aria-hidden="true" />
                      {FORM_TITLES.cierre}
                    </h2>
                    <button type="button" className="button icon-button" aria-label="Cerrar" onClick={closeModal}>
                      <i className="pi pi-times" aria-hidden="true" />
                    </button>
                  </div>
                  <div className="form-grid">
                    <p style={{ fontSize: '.84rem', margin: 0 }}>
                      Antes de cerrar, revise los pagos y egresos pendientes del mes. Al cerrar se separa automáticamente el porcentaje configurado para el fondo de reserva y el período queda protegido contra modificaciones.
                    </p>
                    <label className="crud-field">
                      Período a cerrar
                      <input required type="month" value={cierre} onChange={(e) => setCierre(e.target.value)} />
                    </label>
                  </div>
                  <div className="actions">
                    <button type="button" className="button session-button" disabled={busy} onClick={closeModal}>
                      <i className="pi pi-times" aria-hidden="true" />
                      Cerrar
                    </button>
                    <button type="submit" className="button session-button" disabled={busy}>
                      <i className="pi pi-lock" aria-hidden="true" />
                      Cerrar mes
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
