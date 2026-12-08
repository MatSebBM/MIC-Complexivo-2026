import React, { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { SectionTabs } from '../components/SectionTabs';

type Sugerencia = {
  id: number;
  codigoSeguimiento: string;
  viviendaCodigo: string;
  autorNombre: string;
  tipo: 'SUGERENCIA' | 'QUEJA';
  asunto: string;
  descripcion: string;
  estado: 'RECIBIDO' | 'EN_REVISION' | 'RESPONDIDO' | 'CERRADO';
  asignadoA: 'ADMINISTRADOR' | 'DIRECTORIO';
  respuesta: string | null;
  respondidoPor: string | null;
  creadoEn: string;
};

type ResumenInforme = {
  total: number;
  sugerencias: number;
  quejas: number;
  recibidos: number;
  enRevision: number;
  respondidos: number;
  cerrados: number;
};

type ViviendaOpt = { id: string; codigo: string; ubicacion: string };

const errMsg = (e: unknown) =>
  axios.isAxiosError(e) && typeof e.response?.data?.detail === 'string'
    ? e.response.data.detail
    : 'No se pudo completar la operación.';

export const SugerenciasView: React.FC = () => {
  const { user } = useAuth();
  const esStaff = user?.roles.some((r) => ['ADMIN', 'PRESIDENTE', 'SECRETARIO'].includes(r)) ?? false;

  const [casos, setCasos] = useState<Sugerencia[]>([]);
  const [resumen, setResumen] = useState<ResumenInforme | null>(null);
  const [viviendas, setViviendas] = useState<ViviendaOpt[]>([]);
  const [filtroTipo, setFiltroTipo] = useState('');
  const [filtroEstado, setFiltroEstado] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tipo: 'success' | 'danger'; texto: string } | null>(null);
  const [showNew, setShowNew] = useState(false);
  const [manageTarget, setManageTarget] = useState<Sugerencia | null>(null);

  const [form, setForm] = useState({
    viviendaId: '',
    tipo: 'SUGERENCIA',
    asunto: '',
    descripcion: '',
  });

  const [manageForm, setManageForm] = useState({
    asignadoA: 'ADMINISTRADOR',
    estado: 'EN_REVISION',
    respuesta: '',
  });

  const cargar = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (filtroTipo) qs.set('tipo', filtroTipo);
      if (filtroEstado) qs.set('estado', filtroEstado);
      const reqs: Promise<unknown>[] = [
        apiClient.get<Sugerencia[]>(`/sugerencias${qs.toString() ? `?${qs}` : ''}`),
        apiClient.get<ViviendaOpt[]>(esStaff ? '/catastro/viviendas' : '/catastro/viviendas?solo_mios=true'),
      ];
      if (esStaff) {
        reqs.push(apiClient.get<{ resumen: ResumenInforme }>(`/sugerencias/informe${qs.toString() ? `?${qs}` : ''}`));
      }
      const res = await Promise.all(reqs);
      setCasos((res[0] as { data: Sugerencia[] }).data);
      setViviendas((res[1] as { data: ViviendaOpt[] }).data);
      if (esStaff) {
        setResumen((res[2] as { data: { resumen: ResumenInforme } }).data.resumen);
      }
    } catch (e) {
      setMsg({ tipo: 'danger', texto: errMsg(e) });
    } finally {
      setLoading(false);
    }
  }, [esStaff, filtroEstado, filtroTipo]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const run = async (fn: () => Promise<unknown>, okText: string) => {
    setBusy(true);
    setMsg(null);
    try {
      await fn();
      setShowNew(false);
      setManageTarget(null);
      await cargar();
      setMsg({ tipo: 'success', texto: okText });
    } catch (e) {
      setMsg({ tipo: 'danger', texto: errMsg(e) });
    } finally {
      setBusy(false);
    }
  };

  const badgeTone = (st: string) => {
    if (st === 'CERRADO' || st === 'RESPONDIDO') return 'success';
    if (st === 'EN_REVISION') return 'warning';
    return 'primary';
  };

  return (
    <div className="page-stack">
      <header className="protected-card page-header">
        <div className="page-header-title">
          <span className="page-header-icon" aria-hidden="true">
            <i className="pi pi-comments" />
          </span>
          <div>
            <h1>Sugerencias y quejas</h1>
            <p>{user?.activeConjunto?.nombre} · Registro escrito con número de seguimiento y respuesta formal (RN-18).</p>
          </div>
        </div>
        <button
          type="button"
          className="button primary session-button"
          onClick={() => {
            setForm((f) => ({ ...f, viviendaId: f.viviendaId || (viviendas[0]?.id ?? '') }));
            setShowNew(true);
          }}
        >
          <i className="pi pi-plus" aria-hidden="true" />
          Nueva sugerencia / queja
        </button>
      </header>

      {msg && (
        <div role="alert" className={`alert-banner ${msg.tipo}`}>
          <i className={`pi ${msg.tipo === 'success' ? 'pi-check-circle' : 'pi-exclamation-triangle'}`} aria-hidden="true" />
          <span className="alert-body">{msg.texto}</span>
          <button type="button" className="alert-dismiss" onClick={() => setMsg(null)} aria-label="Cerrar">
            <i className="pi pi-times" aria-hidden="true" />
          </button>
        </div>
      )}

      {loading ? (
        <section className="protected-card loading-state">
          <div className="isoj-spinner" role="status" />
          <span>Cargando casos…</span>
        </section>
      ) : (
        <section className="protected-card">
          <SectionTabs
            sections={[
              {
                id: 'bandeja',
                label: `Seguimiento (${casos.length})`,
                icon: 'pi-inbox',
                content: (
                  <div className="form-grid">
                    <div className="form-grid-3">
                      <label className="crud-field">
                        Tipo
                        <select value={filtroTipo} onChange={(e) => setFiltroTipo(e.target.value)}>
                          <option value="">Todos</option>
                          <option value="SUGERENCIA">Sugerencia</option>
                          <option value="QUEJA">Queja</option>
                        </select>
                      </label>
                      <label className="crud-field">
                        Estado
                        <select value={filtroEstado} onChange={(e) => setFiltroEstado(e.target.value)}>
                          <option value="">Todos</option>
                          <option value="RECIBIDO">Recibido</option>
                          <option value="EN_REVISION">En revisión</option>
                          <option value="RESPONDIDO">Respondido</option>
                          <option value="CERRADO">Cerrado</option>
                        </select>
                      </label>
                    </div>
                    <div className="crud-table-scroll">
                      <table className="admin-records">
                        <thead>
                          <tr>
                            <th>Ticket</th>
                            <th>Vivienda / Autor</th>
                            <th>Tipo y asunto</th>
                            <th>Asignado</th>
                            <th>Estado y respuesta</th>
                            {esStaff && <th className="table-actions">Acciones</th>}
                          </tr>
                        </thead>
                        <tbody>
                          {casos.map((c) => (
                            <tr key={c.id}>
                              <td><code>{c.codigoSeguimiento}</code></td>
                              <td><code>{c.viviendaCodigo}</code> · {c.autorNombre}</td>
                              <td>
                                <span className={`status-badge ${c.tipo === 'QUEJA' ? 'danger' : 'primary'}`}>{c.tipo}</span>{' '}
                                <strong>{c.asunto}</strong>
                                <div><small style={{ color: 'var(--muted)' }}>{c.descripcion}</small></div>
                              </td>
                              <td>{c.asignadoA}</td>
                              <td>
                                <span className={`status-badge ${badgeTone(c.estado)}`}>{c.estado}</span>
                                {c.respuesta && (
                                  <div style={{ marginTop: '.2rem' }}>
                                    <small><strong>Respuesta ({c.respondidoPor}):</strong> {c.respuesta}</small>
                                  </div>
                                )}
                              </td>
                              {esStaff && (
                                <td className="table-actions">
                                  <button
                                    type="button"
                                    className="button compact primary"
                                    onClick={() => {
                                      setManageTarget(c);
                                      setManageForm({
                                        asignadoA: c.asignadoA,
                                        estado: c.estado,
                                        respuesta: c.respuesta || '',
                                      });
                                    }}
                                  >
                                    Gestionar
                                  </button>
                                </td>
                              )}
                            </tr>
                          ))}
                          {!casos.length && (
                            <tr><td colSpan={esStaff ? 6 : 5}>No hay sugerencias ni quejas registradas.</td></tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ),
              },
              ...(esStaff && resumen
                ? [
                    {
                      id: 'informe',
                      label: 'Informe para Directorio',
                      icon: 'pi-chart-pie',
                      content: (
                        <div className="form-grid">
                          <dl className="dashboard-stats">
                            <div className="sub-panel dashboard-stat">
                              <dt>Total casos</dt>
                              <dd>{resumen.total}</dd>
                            </div>
                            <div className="sub-panel dashboard-stat">
                              <dt>Sugerencias / Quejas</dt>
                              <dd>{resumen.sugerencias} / {resumen.quejas}</dd>
                            </div>
                            <div className="sub-panel dashboard-stat">
                              <dt>Pendientes</dt>
                              <dd>{resumen.recibidos + resumen.enRevision}</dd>
                            </div>
                            <div className="sub-panel dashboard-stat">
                              <dt>Respondidos / Cerrados</dt>
                              <dd>{resumen.respondidos + resumen.cerrados}</dd>
                            </div>
                          </dl>
                        </div>
                      ),
                    },
                  ]
                : []),
            ]}
          />
        </section>
      )}

      {showNew && (
        <>
          <div className="backdrop" onClick={() => !busy && setShowNew(false)} />
          <div className="dialog-positioner">
            <div className="protected-card dialog" role="dialog" aria-modal="true">
              <div className="dialog-header">
                <h2 className="dialog-title">
                  <i className="pi pi-comments" aria-hidden="true" />
                  Registrar sugerencia o queja (RF-78)
                </h2>
                <button type="button" className="button icon-button" onClick={() => setShowNew(false)} aria-label="Cerrar">
                  <i className="pi pi-times" aria-hidden="true" />
                </button>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const viv = viviendas.find((v) => v.id === form.viviendaId);
                  void run(
                    () =>
                      apiClient.post('/sugerencias', {
                        viviendaId: viv?.id || null,
                        viviendaCodigo: viv?.codigo || 'CONJUNTO',
                        tipo: form.tipo,
                        asunto: form.asunto,
                        descripcion: form.descripcion,
                        autorNombre: user?.username,
                      }),
                    'Registro ingresado con número único de seguimiento.',
                  );
                }}
                className="form-grid"
              >
                <div className="form-grid-2">
                  <label className="crud-field">
                    Tipo
                    <select value={form.tipo} onChange={(e) => setForm({ ...form, tipo: e.target.value })}>
                      <option value="SUGERENCIA">Sugerencia</option>
                      <option value="QUEJA">Queja</option>
                    </select>
                  </label>
                  <label className="crud-field">
                    Vivienda
                    <select required value={form.viviendaId} onChange={(e) => setForm({ ...form, viviendaId: e.target.value })}>
                      {viviendas.map((v) => <option key={v.id} value={v.id}>{v.codigo}</option>)}
                    </select>
                  </label>
                </div>
                <label className="crud-field">
                  Asunto
                  <input required value={form.asunto} onChange={(e) => setForm({ ...form, asunto: e.target.value })} />
                </label>
                <label className="crud-field">
                  Descripción detallada
                  <textarea rows={3} required value={form.descripcion} onChange={(e) => setForm({ ...form, descripcion: e.target.value })} />
                </label>
                <div className="actions">
                  <button type="button" className="button" onClick={() => setShowNew(false)}>Cancelar</button>
                  <button type="submit" className="button primary" disabled={busy}>Enviar</button>
                </div>
              </form>
            </div>
          </div>
        </>
      )}

      {manageTarget && (
        <>
          <div className="backdrop" onClick={() => !busy && setManageTarget(null)} />
          <div className="dialog-positioner">
            <div className="protected-card dialog" role="dialog" aria-modal="true">
              <div className="dialog-header">
                <h2 className="dialog-title">
                  <i className="pi pi-reply" aria-hidden="true" />
                  Gestionar caso {manageTarget.codigoSeguimiento}
                </h2>
                <button type="button" className="button icon-button" onClick={() => setManageTarget(null)} aria-label="Cerrar">
                  <i className="pi pi-times" aria-hidden="true" />
                </button>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void run(
                    () => apiClient.patch(`/sugerencias/${manageTarget.id}/gestionar`, manageForm),
                    'Caso actualizado.',
                  );
                }}
                className="form-grid"
              >
                <div className="form-grid-2">
                  <label className="crud-field">
                    Asignar a
                    <select value={manageForm.asignadoA} onChange={(e) => setManageForm({ ...manageForm, asignadoA: e.target.value })}>
                      <option value="ADMINISTRADOR">Administrador</option>
                      <option value="DIRECTORIO">Directorio</option>
                    </select>
                  </label>
                  <label className="crud-field">
                    Estado
                    <select value={manageForm.estado} onChange={(e) => setManageForm({ ...manageForm, estado: e.target.value })}>
                      <option value="RECIBIDO">Recibido</option>
                      <option value="EN_REVISION">En revisión</option>
                      <option value="RESPONDIDO">Respondido</option>
                      <option value="CERRADO">Cerrado</option>
                    </select>
                  </label>
                </div>
                <label className="crud-field">
                  Respuesta oficial (obligatoria para responder o cerrar)
                  <textarea rows={3} value={manageForm.respuesta} onChange={(e) => setManageForm({ ...manageForm, respuesta: e.target.value })} />
                </label>
                <div className="actions">
                  <button type="button" className="button" onClick={() => setManageTarget(null)}>Cancelar</button>
                  <button type="submit" className="button primary" disabled={busy}>Guardar gestión</button>
                </div>
              </form>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
