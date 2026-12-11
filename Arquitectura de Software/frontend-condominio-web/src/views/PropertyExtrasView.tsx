import { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import { SectionTabs } from '../components/SectionTabs';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { moduleAccess } from '../config/moduleAccess';

type Vivienda = { id: string; codigo: string; activa: boolean };
type Anexo = {
  id: number;
  codigo: string;
  tipo: 'PARQUEADERO' | 'BODEGA';
  asignacion_id: string | null;
  vivienda_id: string | null;
  fecha_inicio: string | null;
};
type Visita = {
  id: string;
  vivienda_id: string;
  placa: string;
  inicio: string;
  fin: string;
  cancelada_en: string | null;
  motivo_cancelacion: string | null;
};

const hoy = () => new Date().toISOString().slice(0, 10);
const errorTexto = (error: unknown) =>
  axios.isAxiosError(error) && typeof error.response?.data?.detail === 'string'
    ? error.response.data.detail
    : 'No se pudo completar la operación.';

export function PropertyExtrasView() {
  const { user } = useAuth();
  const admin = user?.roles.includes('ADMIN') ?? false;
  const [viviendas, setViviendas] = useState<Vivienda[]>([]);
  const [anexos, setAnexos] = useState<Anexo[]>([]);
  const [visitas, setVisitas] = useState<Visita[]>([]);
  const [anexoTipo, setAnexoTipo] = useState<Anexo['tipo']>('PARQUEADERO');
  const [asignacion, setAsignacion] = useState({ anexo_id: '', vivienda_id: '', fecha_inicio: hoy() });
  const [visita, setVisita] = useState({ vivienda_id: '', placa: '', inicio: `${hoy()}T08:00`, fin: `${hoy()}T09:00` });
  const [error, setError] = useState('');
  const [mensaje, setMensaje] = useState('');
  const [busy, setBusy] = useState(false);

  const cargar = useCallback(async () => {
    setError('');
    try {
      const [v, a, vi] = await Promise.all([
        apiClient.get<Vivienda[]>('/catastro/viviendas'),
        apiClient.get<Anexo[]>('/catastro/anexos'),
        apiClient.get<Visita[]>('/catastro/visitas'),
      ]);
      setViviendas(v.data);
      setAnexos(a.data);
      setVisitas(vi.data);
    } catch (requestError) {
      setError(errorTexto(requestError));
    }
  }, [user?.activeConjunto?.id]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const ejecutar = async (operation: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    setError('');
    setMensaje('');
    try {
      await operation();
      await cargar();
      setMensaje(ok);
    } catch (requestError) {
      setError(errorTexto(requestError));
    } finally {
      setBusy(false);
    }
  };

  const siguienteCodigo = (tipo: Anexo['tipo']): string => {
    const prefijo = tipo === 'PARQUEADERO' ? 'PARQ' : 'BOD';
    const re = new RegExp(`^${prefijo}-(\\d+)$`, 'i');
    const maxNum = anexos.reduce((max, item) => {
      const m = item.codigo.trim().match(re);
      return m ? Math.max(max, parseInt(m[1], 10)) : max;
    }, 0);
    return `${prefijo}-${String(maxNum + 1).padStart(3, '0')}`;
  };

  const codigoSiguiente = siguienteCodigo(anexoTipo);

  if (!admin) {
    return (
      <div className="alert-banner warning" role="alert">
        <i className="pi pi-exclamation-triangle" aria-hidden="true" />
        <span className="alert-body">Solo el Administrador puede administrar patrimonio complementario y visitas.</span>
      </div>
    );
  }

  return (
    <div className="page-stack">
      <header className="protected-card page-header">
        <div className="page-header-title">
          <span className="page-header-icon" aria-hidden="true">
            <i className="pi pi-key" />
          </span>
          <div>
            <h1>Patrimonio complementario y visitas</h1>
            <p>
              Conjunto: <strong>{user?.activeConjunto?.nombre}</strong> · Las asignaciones y cancelaciones conservan su historial.
            </p>
          </div>
        </div>
      </header>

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

      <section className="protected-card">
        <SectionTabs
          sections={[
            {
              id: 'extras',
              label: 'Patrimonio complementario',
              icon: 'pi-box',
              allowedRoles: moduleAccess.propertyExtras.tabs.extras,
              content: (
                <div className="form-grid">
                  <h2>Patrimonio complementario (parqueaderos y bodegas)</h2>
                  <div className="crud-table-scroll">
                    <table className="admin-records" aria-label="Listado de patrimonio complementario">
                      <thead>
                        <tr>
                          <th scope="col">Código</th>
                          <th scope="col">Tipo</th>
                          <th scope="col">Vivienda activa</th>
                          <th scope="col" className="table-actions">
                            Acción
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {anexos.map((item) => (
                          <tr key={item.id}>
                            <td>
                              <strong>{item.codigo}</strong>
                            </td>
                            <td>
                              <span className="status-badge primary">{item.tipo}</span>
                            </td>
                            <td>
                              {item.vivienda_id
                                ? viviendas.find((v) => v.id === item.vivienda_id)?.codigo || item.vivienda_id
                                : 'Sin asignar'}
                            </td>
                            <td className="table-actions">
                              {item.asignacion_id && (
                                <button
                                  className="button compact danger"
                                  type="button"
                                  disabled={busy}
                                  onClick={() => {
                                    const motivo = window.prompt('Motivo de finalización (mínimo 5 caracteres):');
                                    if (motivo) {
                                      void ejecutar(
                                        () =>
                                          apiClient.post(`/catastro/asignaciones-anexo/${item.asignacion_id}/finalizar`, {
                                            fecha_fin: hoy(),
                                            motivo,
                                          }),
                                        'Asignación finalizada.',
                                      );
                                    }
                                  }}
                                >
                                  Finalizar
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                        {!anexos.length && (
                          <tr>
                            <td colSpan={4}>No hay bienes complementarios registrados.</td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>

                  <form
                    className="sub-panel"
                    onSubmit={(event) => {
                      event.preventDefault();
                      void ejecutar(async () => {
                        await apiClient.post('/catastro/anexos', { tipo: anexoTipo });
                      }, `Bien complementario ${codigoSiguiente} registrado.`);
                    }}
                  >
                    <h3>Registrar bien complementario</h3>
                    <div className="form-grid-3" style={{ alignItems: 'end' }}>
                      <label className="crud-field">
                        Tipo
                        <select
                          value={anexoTipo}
                          onChange={(e) => setAnexoTipo(e.target.value as Anexo['tipo'])}
                        >
                          <option value="PARQUEADERO">Parqueadero</option>
                          <option value="BODEGA">Bodega</option>
                        </select>
                      </label>
                      <label className="crud-field">
                        Código (automático)
                        <input
                          readOnly
                          value={codigoSiguiente}
                          aria-label="Código generado automáticamente"
                        />
                      </label>
                      <div>
                        <button type="submit" className="button primary session-button" disabled={busy}>
                          <i className="pi pi-plus" aria-hidden="true" />
                          Registrar bien
                        </button>
                      </div>
                    </div>
                  </form>

                  <form
                    className="sub-panel"
                    onSubmit={(event) => {
                      event.preventDefault();
                      void ejecutar(async () => {
                        await apiClient.post('/catastro/asignaciones-anexo', {
                          ...asignacion,
                          anexo_id: Number(asignacion.anexo_id),
                        });
                        setAsignacion({ ...asignacion, anexo_id: '', vivienda_id: '' });
                      }, 'Bien complementario asignado.');
                    }}
                  >
                    <h3>Asignar bien complementario a vivienda</h3>
                    <div className="form-grid-4" style={{ alignItems: 'end' }}>
                      <label className="crud-field">
                        Bien complementario
                        <select
                          required
                          value={asignacion.anexo_id}
                          onChange={(e) => setAsignacion({ ...asignacion, anexo_id: e.target.value })}
                        >
                          <option value="">Seleccione</option>
                          {anexos
                            .filter((item) => !item.asignacion_id)
                            .map((item) => (
                              <option key={item.id} value={item.id}>
                                {item.codigo} ({item.tipo})
                              </option>
                            ))}
                        </select>
                      </label>
                      <label className="crud-field">
                        Vivienda
                        <select
                          required
                          value={asignacion.vivienda_id}
                          onChange={(e) => setAsignacion({ ...asignacion, vivienda_id: e.target.value })}
                        >
                          <option value="">Seleccione</option>
                          {viviendas
                            .filter((item) => item.activa)
                            .map((item) => (
                              <option key={item.id} value={item.id}>
                                {item.codigo}
                              </option>
                            ))}
                        </select>
                      </label>
                      <label className="crud-field">
                        Inicio
                        <input
                          required
                          type="date"
                          max={hoy()}
                          value={asignacion.fecha_inicio}
                          onChange={(e) => setAsignacion({ ...asignacion, fecha_inicio: e.target.value })}
                        />
                      </label>
                      <div>
                        <button type="submit" className="button session-button" disabled={busy}>
                          <i className="pi pi-link" aria-hidden="true" />
                          Asignar
                        </button>
                      </div>
                    </div>
                  </form>
                </div>
              ),
            },
            {
              id: 'visits',
              label: 'Visitas',
              icon: 'pi-car',
              allowedRoles: moduleAccess.propertyExtras.tabs.visits,
              content: (
                <div className="form-grid">
                  <h2>Autorizaciones de visita</h2>
                  <div className="crud-table-scroll">
                    <table className="admin-records" aria-label="Autorizaciones de visita">
                      <thead>
                        <tr>
                          <th scope="col">Vivienda</th>
                          <th scope="col">Placa</th>
                          <th scope="col">Desde</th>
                          <th scope="col">Hasta</th>
                          <th scope="col">Estado</th>
                          <th scope="col" className="table-actions">
                            Acción
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {visitas.map((item) => (
                          <tr key={item.id}>
                            <td>
                              <strong>
                                {viviendas.find((v) => v.id === item.vivienda_id)?.codigo || item.vivienda_id}
                              </strong>
                            </td>
                            <td>
                              <code>{item.placa}</code>
                            </td>
                            <td>{item.inicio}</td>
                            <td>{item.fin}</td>
                            <td>
                              <span className={`status-badge ${item.cancelada_en ? 'danger' : 'success'}`}>
                                {item.cancelada_en ? `Cancelada: ${item.motivo_cancelacion}` : 'Vigente'}
                              </span>
                            </td>
                            <td className="table-actions">
                              {!item.cancelada_en && (
                                <button
                                  className="button compact danger"
                                  type="button"
                                  disabled={busy}
                                  onClick={() => {
                                    const motivo = window.prompt('Motivo de cancelación (mínimo 5 caracteres):');
                                    if (motivo) {
                                      void ejecutar(
                                        () => apiClient.post(`/catastro/visitas/${item.id}/cancelar`, { motivo }),
                                        'Visita cancelada.',
                                      );
                                    }
                                  }}
                                >
                                  Cancelar
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                        {!visitas.length && (
                          <tr>
                            <td colSpan={6}>No hay autorizaciones de visita registradas.</td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>

                  <form
                    className="sub-panel"
                    onSubmit={(event) => {
                      event.preventDefault();
                      void ejecutar(async () => {
                        await apiClient.post('/catastro/visitas', {
                          ...visita,
                          inicio: new Date(visita.inicio).toISOString(),
                          fin: new Date(visita.fin).toISOString(),
                        });
                        setVisita({ ...visita, vivienda_id: '', placa: '' });
                      }, 'Visita autorizada.');
                    }}
                  >
                    <h3>Autorizar visita</h3>
                    <div className="form-grid-4" style={{ alignItems: 'end' }}>
                      <label className="crud-field">
                        Vivienda
                        <select
                          required
                          value={visita.vivienda_id}
                          onChange={(e) => setVisita({ ...visita, vivienda_id: e.target.value })}
                        >
                          <option value="">Seleccione</option>
                          {viviendas
                            .filter((item) => item.activa)
                            .map((item) => (
                              <option key={item.id} value={item.id}>
                                {item.codigo}
                              </option>
                            ))}
                        </select>
                      </label>
                      <label className="crud-field">
                        Placa
                        <input
                          required
                          pattern="[A-Za-z0-9-]+"
                          value={visita.placa}
                          onChange={(e) => setVisita({ ...visita, placa: e.target.value })}
                        />
                      </label>
                      <label className="crud-field">
                        Inicio
                        <input
                          required
                          type="datetime-local"
                          value={visita.inicio}
                          onChange={(e) => setVisita({ ...visita, inicio: e.target.value })}
                        />
                      </label>
                      <label className="crud-field">
                        Fin
                        <input
                          required
                          type="datetime-local"
                          value={visita.fin}
                          onChange={(e) => setVisita({ ...visita, fin: e.target.value })}
                        />
                      </label>
                    </div>
                    <div style={{ marginTop: '.85rem' }}>
                      <button type="submit" className="button primary session-button" disabled={busy}>
                        <i className="pi pi-check" aria-hidden="true" />
                        Autorizar
                      </button>
                    </div>
                  </form>
                </div>
              ),
            },
          ]}
        />
      </section>
    </div>
  );
}
