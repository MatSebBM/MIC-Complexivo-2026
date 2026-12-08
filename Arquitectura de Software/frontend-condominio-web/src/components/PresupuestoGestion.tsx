import { useEffect, useState, type FormEvent } from 'react';
import axios from 'axios';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';

type Rubro = { id: number; codigo: string; nombre: string; tipo: string; activo: boolean };
type Presupuesto = { id: number; anio: number; monto_aprobado: number };

export function PresupuestoGestion() {
  const { user } = useAuth();
  const [rubros, setRubros] = useState<Rubro[]>([]);
  const [presupuestos, setPresupuestos] = useState<Presupuesto[]>([]);
  const [error, setError] = useState('');
  const [mensaje, setMensaje] = useState('');
  const [busy, setBusy] = useState(false);
  const [rubro, setRubro] = useState({ codigo: '', nombre: '', tipo: 'INGRESO', baseReglamentaria: '' });
  const [presupuesto, setPresupuesto] = useState({
    anio: String(new Date().getFullYear()),
    montoAprobado: '',
    actaAprobacion: '',
  });
  const [linea, setLinea] = useState({ presupuestoId: '', rubroId: '', monto: '' });
  const [expensa, setExpensa] = useState({
    periodo: new Date().toISOString().slice(0, 7),
    valorBase: '',
    rubroId: '',
    fechaVencimiento: '',
  });
  const [cierre, setCierre] = useState(new Date().toISOString().slice(0, 7));

  const cargar = async () => {
    const [r, p] = await Promise.all([
      apiClient.get<Rubro[]>('/sprint2/rubros'),
      apiClient.get<Presupuesto[]>('/sprint2/presupuestos'),
    ]);
    setRubros(r.data);
    setPresupuestos(p.data);
  };

  useEffect(() => {
    setRubros([]);
    setPresupuestos([]);
    void cargar().catch(() => setError('No se pudieron cargar presupuestos y rubros.'));
  }, [user?.activeConjunto?.id]);

  const guardar = async (event: FormEvent, fn: () => Promise<unknown>, ok: string) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    setMensaje('');
    try {
      await fn();
      await cargar();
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

  return (
    <div className="form-grid" style={{ marginTop: '.75rem' }}>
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

      <div className="form-grid-2">
        <form
          className="sub-panel form-grid"
          onSubmit={(e) => void guardar(e, () => apiClient.post('/sprint2/rubros', rubro), 'Rubro registrado.')}
        >
          <h3>Nuevo rubro</h3>
          <label className="crud-field">
            Código
            <input required value={rubro.codigo} onChange={(e) => setRubro({ ...rubro, codigo: e.target.value })} />
          </label>
          <label className="crud-field">
            Nombre
            <input required value={rubro.nombre} onChange={(e) => setRubro({ ...rubro, nombre: e.target.value })} />
          </label>
          <label className="crud-field">
            Tipo
            <select value={rubro.tipo} onChange={(e) => setRubro({ ...rubro, tipo: e.target.value })}>
              <option value="INGRESO">Ingreso</option>
              <option value="EGRESO">Egreso</option>
              <option value="FONDO_RESERVA">Fondo de reserva</option>
            </select>
          </label>
          <label className="crud-field">
            Base reglamentaria
            <input
              value={rubro.baseReglamentaria}
              onChange={(e) => setRubro({ ...rubro, baseReglamentaria: e.target.value })}
            />
          </label>
          <div>
            <button type="submit" className="button primary session-button" disabled={busy}>
              <i className="pi pi-save" aria-hidden="true" />
              Guardar rubro
            </button>
          </div>
        </form>

        <form
          className="sub-panel form-grid"
          onSubmit={(e) =>
            void guardar(e, () => apiClient.post('/sprint2/presupuestos', presupuesto), 'Presupuesto registrado.')
          }
        >
          <h3>Presupuesto anual</h3>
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
          <label className="crud-field">
            Acta de aprobación
            <input
              required
              value={presupuesto.actaAprobacion}
              onChange={(e) => setPresupuesto({ ...presupuesto, actaAprobacion: e.target.value })}
            />
          </label>
          <div>
            <button type="submit" className="button primary session-button" disabled={busy}>
              <i className="pi pi-save" aria-hidden="true" />
              Guardar presupuesto
            </button>
          </div>
        </form>

        <form
          className="sub-panel form-grid"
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
          <div>
            <button type="submit" className="button primary session-button" disabled={busy}>
              <i className="pi pi-save" aria-hidden="true" />
              Guardar línea
            </button>
          </div>
        </form>

        <form
          className="sub-panel form-grid"
          onSubmit={(e) =>
            void guardar(
              e,
              () =>
                apiClient.post('/sprint2/expensas/generar', {
                  ...expensa,
                  rubroId: expensa.rubroId || null,
                  fechaVencimiento: expensa.fechaVencimiento || undefined,
                }),
              'Expensas generadas para las viviendas activas.',
            )
          }
        >
          <h3>Generar expensas ordinarias</h3>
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
          <label className="crud-field">
            Fecha de vencimiento
            <input
              type="date"
              value={expensa.fechaVencimiento}
              onChange={(e) => setExpensa({ ...expensa, fechaVencimiento: e.target.value })}
            />
          </label>
          <div>
            <button type="submit" className="button primary session-button" disabled={busy}>
              <i className="pi pi-bolt" aria-hidden="true" />
              Generar expensas
            </button>
          </div>
        </form>
      </div>

      <form
        className="sub-panel"
        onSubmit={(e) => {
          if (!window.confirm(`¿Cerrar el período ${cierre}?`)) {
            e.preventDefault();
            return;
          }
          void guardar(e, () => apiClient.post(`/sprint2/cierres/${cierre}`), 'Período cerrado.');
        }}
      >
        <h3>Cierre mensual</h3>
        <p style={{ fontSize: '.85rem' }}>
          Antes de cerrar, revise los pagos y egresos pendientes del mes. Una vez cerrado, no se pueden registrar ni modificar movimientos de ese período.
        </p>
        <div className="toolbar-actions" style={{ alignItems: 'flex-end' }}>
          <label className="crud-field">
            Período
            <input required type="month" value={cierre} onChange={(e) => setCierre(e.target.value)} />
          </label>
          <button type="submit" className="button session-button" disabled={busy}>
            <i className="pi pi-lock" aria-hidden="true" />
            Cerrar mes
          </button>
        </div>
      </form>

      <div>
        <h3>Rubros registrados</h3>
        {rubros.length ? (
          <ul className="protected-modules">
            {rubros.map((r) => (
              <li key={r.id}>
                <span>
                  <code>{r.codigo}</code> · <strong>{r.nombre}</strong>
                </span>
                <span className="toolbar-actions">
                  <span className="status-badge primary">{r.tipo}</span>
                  <span className={`status-badge ${r.activo ? 'success' : 'danger'}`}>
                    {r.activo ? 'Activo' : 'Inactivo'}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p>No hay rubros registrados.</p>
        )}
      </div>
    </div>
  );
}
