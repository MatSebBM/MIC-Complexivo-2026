import React, { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { openPrintDocument } from '../lib/printTemplate';
import { SectionTabs } from '../components/SectionTabs';

type Miembro = {
  id: string;
  persona_id: string;
  persona_nombre: string;
  identificacion: string;
  correo: string;
  telefono: string;
  vivienda_id: string;
  vivienda_codigo: string;
  cargo: string;
  tipo_asignacion: string;
  estado: string;
  fecha_inicio: string;
  fecha_fin: string | null;
  motivo_cambio: string | null;
};

type Periodo = {
  id: string;
  anio: number;
  fecha_inicio: string;
  fecha_fin: string;
  estado: string;
  acta_eleccion: string | null;
  miembros: Miembro[];
};

type TurnosResp = {
  usa_turnos: boolean;
  anio_actual: number;
  grupo_actual: Array<{ id: string; codigo: string; ubicacion: string }>;
  anio_siguiente: number;
  grupo_siguiente: Array<{ id: string; codigo: string; ubicacion: string }>;
};

type Sesion = {
  id: string;
  anio: number;
  tipo: string;
  fecha_hora: string;
  lugar: string;
  convocatoria: string;
  asistentes: string[];
  resoluciones: string[];
};

type AdminItem = {
  id: string;
  persona_nombre: string;
  identificacion: string;
  correo: string;
  telefono: string;
  es_reemplazo_temporal: boolean;
  fecha_inicio: string;
  fecha_fin: string | null;
  estado: string;
  motivo_fin: string | null;
};

type PersonaOpt = { id: string; nombres: string; identificacion: string };
type ViviendaOpt = { id: string; codigo: string; ubicacion: string };

const errMsg = (e: unknown) =>
  axios.isAxiosError(e) && typeof e.response?.data?.detail === 'string'
    ? e.response.data.detail
    : 'No se pudo completar la operación.';

const hoy = () => new Date().toISOString().slice(0, 10);

export const DirectorioView: React.FC = () => {
  const { user } = useAuth();
  const esDirectiva = user?.roles.some((r) => ['ADMIN', 'PRESIDENTE', 'SECRETARIO'].includes(r)) ?? false;
  const esAdminPres = user?.roles.some((r) => ['ADMIN', 'PRESIDENTE'].includes(r)) ?? false;

  const [periodos, setPeriodos] = useState<Periodo[]>([]);
  const [turnos, setTurnos] = useState<TurnosResp | null>(null);
  const [sesiones, setSesiones] = useState<Sesion[]>([]);
  const [admins, setAdmins] = useState<AdminItem[]>([]);
  const [personas, setPersonas] = useState<PersonaOpt[]>([]);
  const [viviendas, setViviendas] = useState<ViviendaOpt[]>([]);
  const [cargosCfg, setCargosCfg] = useState<string[]>(['Presidente', 'Tesorero', 'Administrador']);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tipo: 'success' | 'danger'; texto: string } | null>(null);
  const [modal, setModal] = useState<'periodo' | 'miembro' | 'sesion' | 'admin' | null>(null);
  const [reempTarget, setReempTarget] = useState<Miembro | null>(null);

  const [perForm, setPerForm] = useState({
    anio: String(new Date().getFullYear()),
    fecha_inicio: `${new Date().getFullYear()}-01-01`,
    fecha_fin: `${new Date().getFullYear()}-12-31`,
    acta_eleccion: '',
  });
  const [memForm, setMemForm] = useState({
    periodo_id: '',
    persona_id: '',
    vivienda_id: '',
    cargo: 'Presidente',
    tipo_asignacion: 'ELECCION',
    fecha_inicio: hoy(),
  });
  const [sesForm, setSesForm] = useState({
    periodo_id: '',
    tipo: 'ORDINARIA',
    fecha_hora: `${hoy()}T19:00`,
    lugar: 'Casa Club',
    convocatoria: '',
    asistentesTexto: 'Presidente\nSecretario\nTesorero',
    resolucionesTexto: '',
  });
  const [admForm, setAdmForm] = useState({
    persona_nombre: '',
    identificacion: '',
    correo: '',
    telefono: '',
    es_reemplazo_temporal: false,
    fecha_inicio: hoy(),
    fecha_fin: '',
  });
  const [reempForm, setReempForm] = useState({
    nueva_persona_id: '',
    nueva_vivienda_id: '',
    fecha_inicio: hoy(),
    motivo_cambio: '',
  });

  const cargar = useCallback(async () => {
    setLoading(true);
    try {
      const reqs: Promise<unknown>[] = [
        apiClient.get<Periodo[]>('/directorio/periodos'),
        apiClient.get<TurnosResp>('/directorio/turnos'),
        apiClient.get<Sesion[]>('/directorio/sesiones'),
        apiClient.get<AdminItem[]>('/directorio/administradores'),
      ];
      if (esDirectiva) {
        reqs.push(apiClient.get<PersonaOpt[]>('/catastro/personas'));
        reqs.push(apiClient.get<ViviendaOpt[]>('/catastro/viviendas'));
        reqs.push(apiClient.get<{ versiones: Array<{ datos: { cargos?: Array<{ nombre: string }> } }> }>('/configuracion'));
      }
      const res = await Promise.all(reqs);
      setPeriodos((res[0] as { data: Periodo[] }).data);
      setTurnos((res[1] as { data: TurnosResp }).data);
      setSesiones((res[2] as { data: Sesion[] }).data);
      setAdmins((res[3] as { data: AdminItem[] }).data);
      if (esDirectiva) {
        setPersonas((res[4] as { data: PersonaOpt[] }).data);
        setViviendas((res[5] as { data: ViviendaOpt[] }).data);
        const cfg = (res[6] as { data: { versiones: Array<{ datos: { cargos?: Array<{ nombre: string }> } }> } }).data;
        const nombres = cfg.versiones?.[0]?.datos?.cargos?.map((c) => c.nombre).filter(Boolean) ?? [];
        if (nombres.length) setCargosCfg(nombres);
      }
    } catch (e) {
      setMsg({ tipo: 'danger', texto: errMsg(e) });
    } finally {
      setLoading(false);
    }
  }, [esDirectiva]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const run = async (fn: () => Promise<unknown>, okText: string) => {
    setBusy(true);
    setMsg(null);
    try {
      await fn();
      setModal(null);
      setReempTarget(null);
      await cargar();
      setMsg({ tipo: 'success', texto: okText });
    } catch (e) {
      setMsg({ tipo: 'danger', texto: errMsg(e) });
    } finally {
      setBusy(false);
    }
  };

  const imprimirReporte = () => {
    const totalIntegrantes = periodos.reduce((acc, p) => acc + p.miembros.length, 0);
    const ok = openPrintDocument({
      conjuntoNombre: user?.activeConjunto?.nombre || 'Conjunto Habitacional',
      conjuntoCodigo: user?.activeConjunto?.codigo,
      documentType: 'INFORME DE GOBERNANZA',
      title: 'Reporte Histórico de Directorios por Período',
      subtitle: 'Conformación de cargos directivos, asignaciones y vigencias',
      issuedBy: user?.username,
      kpis: [
        { label: 'Períodos registrados', value: String(periodos.length), tone: 'primary' },
        { label: 'Integrantes históricos', value: String(totalIntegrantes), tone: 'default' },
        {
          label: 'Período vigente',
          value: periodoVigente ? String(periodoVigente.anio) : 'Ninguno',
          tone: periodoVigente ? 'success' : 'warning',
        },
      ],
      sections: periodos.map((p) => ({
        title: `Período ${p.anio} (${p.fecha_inicio} al ${p.fecha_fin})`,
        subtitle: `Estado: ${p.estado}`,
        headers: [
          { text: 'Cargo' },
          { text: 'Integrante' },
          { text: 'Vivienda' },
          { text: 'Asignación' },
          { text: 'Vigencia' },
          { text: 'Estado' },
        ],
        rows: p.miembros.map((m) => [
          { text: m.cargo, bold: true },
          { text: m.persona_nombre },
          { text: m.vivienda_codigo, mono: true },
          { text: m.tipo_asignacion },
          { text: `${m.fecha_inicio} — ${m.fecha_fin || 'Vigente'}` },
          {
            text: m.estado,
            badge: m.estado === 'ACTIVO' || m.estado === 'VIGENTE' ? 'success' : 'neutral',
          },
        ]),
        emptyText: 'Sin integrantes asignados en este período.',
      })),
      signatures: [
        { role: 'Presidencia' },
        { role: 'Secretaría' },
        { role: 'Administración', name: user?.username },
      ],
    });
    if (!ok) {
      setMsg({ tipo: 'danger', texto: 'Permita ventanas emergentes para imprimir el reporte del directorio.' });
    }
  };

  const periodoVigente = periodos.find((p) => p.estado === 'VIGENTE') || periodos[0];

  return (
    <div className="page-stack">
      <header className="protected-card page-header">
        <div className="page-header-title">
          <span className="page-header-icon" aria-hidden="true">
            <i className="pi pi-sitemap" />
          </span>
          <div>
            <h1>Directorio y administración</h1>
            <p>{user?.activeConjunto?.nombre} · Períodos anuales, integrantes al día, turnos rotativos, sesiones y administración.</p>
          </div>
        </div>
        <div className="toolbar-actions">
          <button type="button" className="button session-button" onClick={imprimirReporte}>
            <i className="pi pi-print" aria-hidden="true" />
            Imprimir reporte
          </button>
          {esDirectiva && (
            <button type="button" className="button primary session-button" onClick={() => setModal('periodo')}>
              <i className="pi pi-plus" aria-hidden="true" />
              Nuevo período
            </button>
          )}
        </div>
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
          <span>Cargando directorio…</span>
        </section>
      ) : (
        <section className="protected-card">
          <SectionTabs
            sections={[
              {
                id: 'directorio',
                label: `Períodos e Integrantes (${periodos.length})`,
                icon: 'pi-users',
                content: (
                  <div className="form-grid">
                    {periodos.map((p) => (
                      <div key={p.id} className="sub-panel">
                        <div className="card-header-bar" style={{ marginBottom: '.5rem' }}>
                          <div>
                            <h3 style={{ margin: 0 }}>
                              Período {p.anio} ({p.fecha_inicio} a {p.fecha_fin}){' '}
                              <span className={`status-badge ${p.estado === 'VIGENTE' ? 'success' : 'primary'}`}>{p.estado}</span>
                            </h3>
                            {p.acta_eleccion && <small style={{ color: 'var(--muted)' }}>Acta: {p.acta_eleccion}</small>}
                          </div>
                          {esDirectiva && p.estado === 'VIGENTE' && (
                            <button
                              type="button"
                              className="button compact primary"
                              onClick={() => {
                                setMemForm({
                                  periodo_id: p.id,
                                  persona_id: personas[0]?.id ?? '',
                                  vivienda_id: viviendas[0]?.id ?? '',
                                  cargo: cargosCfg[0] ?? 'Presidente',
                                  tipo_asignacion: 'ELECCION',
                                  fecha_inicio: hoy(),
                                });
                                setModal('miembro');
                              }}
                            >
                              + Asignar integrante
                            </button>
                          )}
                        </div>
                        <div className="crud-table-scroll">
                          <table className="admin-records">
                            <thead>
                              <tr>
                                <th>Cargo</th>
                                <th>Integrante / Contacto</th>
                                <th>Vivienda</th>
                                <th>Vigencia</th>
                                <th>Estado</th>
                                {esDirectiva && <th className="table-actions">Acciones</th>}
                              </tr>
                            </thead>
                            <tbody>
                              {p.miembros.map((m) => (
                                <tr key={m.id}>
                                  <td><strong>{m.cargo}</strong> <small>({m.tipo_asignacion})</small></td>
                                  <td>
                                    {m.persona_nombre}
                                    <div><small style={{ color: 'var(--muted)' }}>{m.correo} · {m.telefono}</small></div>
                                  </td>
                                  <td><code>{m.vivienda_codigo}</code></td>
                                  <td>{m.fecha_inicio} → {m.fecha_fin || 'Vigente'}</td>
                                  <td>
                                    <span className={`status-badge ${m.estado === 'ACTIVO' ? 'success' : 'warning'}`}>{m.estado}</span>
                                    {m.motivo_cambio && <div><small style={{ color: 'var(--muted)' }}>{m.motivo_cambio}</small></div>}
                                  </td>
                                  {esDirectiva && (
                                    <td className="table-actions">
                                      {m.estado === 'ACTIVO' && (
                                        <div className="role-actions">
                                          <button
                                            type="button"
                                            className="button compact"
                                            onClick={() => {
                                              setReempTarget(m);
                                              setReempForm({
                                                nueva_persona_id: personas[0]?.id ?? '',
                                                nueva_vivienda_id: viviendas[0]?.id ?? '',
                                                fecha_inicio: hoy(),
                                                motivo_cambio: '',
                                              });
                                            }}
                                          >
                                            Reemplazar
                                          </button>
                                          <button
                                            type="button"
                                            className="button compact danger"
                                            onClick={() => {
                                              const mot = window.prompt(`Motivo de renuncia/suspensión para ${m.persona_nombre}:`);
                                              if (!mot) return;
                                              void run(
                                                () => apiClient.patch(`/directorio/miembros/${m.id}/estado`, { estado: 'RENUNCIA', motivo_cambio: mot }),
                                                'Estado actualizado preservando historial.',
                                              );
                                            }}
                                          >
                                            Renuncia
                                          </button>
                                        </div>
                                      )}
                                    </td>
                                  )}
                                </tr>
                              ))}
                              {!p.miembros.length && (
                                <tr><td colSpan={esDirectiva ? 6 : 5}>Sin integrantes asignados en este período.</td></tr>
                              )}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    ))}
                    {!periodos.length && <p>No hay períodos del Directorio registrados.</p>}
                  </div>
                ),
              },
              {
                id: 'turnos',
                label: 'Turnos por casas',
                icon: 'pi-sync',
                content: turnos ? (
                  <div className="form-grid-2">
                    <div className="sub-panel">
                      <h3 style={{ marginTop: 0 }}>Grupo correspondiente a {turnos.anio_actual}</h3>
                      <ul className="protected-modules">
                        {(turnos.grupo_actual || []).map((v) => (
                          <li key={v.id}><strong>{v.codigo}</strong><span>{v.ubicacion}</span></li>
                        ))}
                      </ul>
                    </div>
                    <div className="sub-panel">
                      <h3 style={{ marginTop: 0 }}>Siguiente turno ({turnos.anio_siguiente})</h3>
                      <ul className="protected-modules">
                        {(turnos.grupo_siguiente || []).map((v) => (
                          <li key={v.id}><strong>{v.codigo}</strong><span>{v.ubicacion}</span></li>
                        ))}
                      </ul>
                    </div>
                  </div>
                ) : (
                  <p>Sin proyección disponible.</p>
                ),
              },
              {
                id: 'sesiones',
                label: `Sesiones del Directorio (${sesiones.length})`,
                icon: 'pi-calendar-plus',
                content: (
                  <div className="form-grid">
                    <div className="card-header-bar" style={{ marginBottom: 0 }}>
                      <h2>Sesiones ordinarias y extraordinarias</h2>
                      {esDirectiva && periodoVigente && (
                        <button
                          type="button"
                          className="button compact primary"
                          onClick={() => {
                            setSesForm((f) => ({ ...f, periodo_id: periodoVigente.id }));
                            setModal('sesion');
                          }}
                        >
                          + Registrar sesión
                        </button>
                      )}
                    </div>
                    <div className="crud-table-scroll">
                      <table className="admin-records">
                        <thead>
                          <tr>
                            <th>Fecha / Tipo</th>
                            <th>Convocatoria y Lugar</th>
                            <th>Asistentes</th>
                            <th>Resoluciones</th>
                          </tr>
                        </thead>
                        <tbody>
                          {sesiones.map((s) => (
                            <tr key={s.id}>
                              <td>
                                {s.fecha_hora.slice(0, 16).replace('T', ' ')}
                                <div><span className="status-badge primary">{s.tipo}</span></div>
                              </td>
                              <td><strong>{s.lugar}</strong><div><small>{s.convocatoria}</small></div></td>
                              <td>{(s.asistentes || []).join(', ') || '—'}</td>
                              <td>{(s.resoluciones || []).join(' · ') || '—'}</td>
                            </tr>
                          ))}
                          {!sesiones.length && (
                            <tr><td colSpan={4}>Sin sesiones del Directorio registradas.</td></tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ),
              },
              {
                id: 'admin',
                label: `Administrador (${admins.length})`,
                icon: 'pi-user-edit',
                content: (
                  <div className="form-grid">
                    <div className="card-header-bar" style={{ marginBottom: 0 }}>
                      <h2>Administrador titular y reemplazo temporal</h2>
                      {esAdminPres && (
                        <button type="button" className="button compact primary" onClick={() => setModal('admin')}>
                          + Registrar administrador
                        </button>
                      )}
                    </div>
                    <div className="crud-table-scroll">
                      <table className="admin-records">
                        <thead>
                          <tr>
                            <th>Nombre / Identificación</th>
                            <th>Contacto</th>
                            <th>Tipo</th>
                            <th>Período</th>
                            <th>Estado</th>
                            {esAdminPres && <th className="table-actions">Acciones</th>}
                          </tr>
                        </thead>
                        <tbody>
                          {admins.map((a) => (
                            <tr key={a.id}>
                              <td><strong>{a.persona_nombre}</strong><div><small>{a.identificacion}</small></div></td>
                              <td>{a.correo} · {a.telefono}</td>
                              <td>
                                <span className="status-badge primary">
                                  {a.es_reemplazo_temporal ? 'Reemplazo temporal' : 'Titular'}
                                </span>
                              </td>
                              <td>{a.fecha_inicio} → {a.fecha_fin || 'Vigente'}</td>
                              <td>
                                <span className={`status-badge ${a.estado === 'VIGENTE' ? 'success' : 'warning'}`}>{a.estado}</span>
                              </td>
                              {esAdminPres && (
                                <td className="table-actions">
                                  {a.estado === 'VIGENTE' && (
                                    <button
                                      type="button"
                                      className="button compact danger"
                                      onClick={() => {
                                        const mot = window.prompt('Motivo de finalización del período del Administrador:');
                                        if (!mot) return;
                                        void run(
                                          () => apiClient.patch(`/directorio/administradores/${a.id}/finalizar`, { fecha_fin: hoy(), motivo_fin: mot }),
                                          'Período de administración finalizado.',
                                        );
                                      }}
                                    >
                                      Finalizar
                                    </button>
                                  )}
                                </td>
                              )}
                            </tr>
                          ))}
                          {!admins.length && (
                            <tr><td colSpan={esAdminPres ? 6 : 5}>Sin administradores registrados.</td></tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ),
              },
            ]}
          />
        </section>
      )}

      {modal && (
        <>
          <div className="backdrop" onClick={() => !busy && setModal(null)} />
          <div className="dialog-positioner">
            <div className="protected-card dialog wide" role="dialog" aria-modal="true">
              <div className="dialog-header">
                <h2 className="dialog-title">
                  <i className="pi pi-sitemap" aria-hidden="true" />
                  {modal === 'periodo' && 'Nuevo período anual del Directorio'}
                  {modal === 'miembro' && 'Asignar integrante al Directorio'}
                  {modal === 'sesion' && 'Registrar sesión del Directorio'}
                  {modal === 'admin' && 'Registrar Administrador del conjunto'}
                </h2>
                <button type="button" className="button icon-button" onClick={() => setModal(null)} aria-label="Cerrar">
                  <i className="pi pi-times" aria-hidden="true" />
                </button>
              </div>

              {modal === 'periodo' && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void run(() => apiClient.post('/directorio/periodos', { ...perForm, anio: Number(perForm.anio) }), 'Período del Directorio creado.');
                  }}
                  className="form-grid-2"
                >
                  <label className="crud-field">
                    Año
                    <input type="number" required value={perForm.anio} onChange={(e) => setPerForm({ ...perForm, anio: e.target.value })} />
                  </label>
                  <label className="crud-field">
                    Acta de elección
                    <input placeholder="Ej. ACTA-2026-001" value={perForm.acta_eleccion} onChange={(e) => setPerForm({ ...perForm, acta_eleccion: e.target.value })} />
                  </label>
                  <label className="crud-field">
                    Fecha inicio
                    <input type="date" required value={perForm.fecha_inicio} onChange={(e) => setPerForm({ ...perForm, fecha_inicio: e.target.value })} />
                  </label>
                  <label className="crud-field">
                    Fecha fin
                    <input type="date" required value={perForm.fecha_fin} onChange={(e) => setPerForm({ ...perForm, fecha_fin: e.target.value })} />
                  </label>
                  <div className="actions form-grid-span-full">
                    <button type="button" className="button" onClick={() => setModal(null)}>Cancelar</button>
                    <button type="submit" className="button primary" disabled={busy}>Crear período</button>
                  </div>
                </form>
              )}

              {modal === 'miembro' && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void run(() => apiClient.post(`/directorio/periodos/${memForm.periodo_id}/miembros`, memForm), 'Integrante asignado al Directorio.');
                  }}
                  className="form-grid-2"
                >
                  <label className="crud-field">
                    Cargo (según configuración)
                    <select required value={memForm.cargo} onChange={(e) => setMemForm({ ...memForm, cargo: e.target.value })}>
                      {cargosCfg.map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </label>
                  <label className="crud-field">
                    Tipo de asignación
                    <select value={memForm.tipo_asignacion} onChange={(e) => setMemForm({ ...memForm, tipo_asignacion: e.target.value })}>
                      <option value="ELECCION">Elección</option>
                      <option value="TURNO">Turno por casas</option>
                    </select>
                  </label>
                  <label className="crud-field">
                    Copropietario
                    <select required value={memForm.persona_id} onChange={(e) => setMemForm({ ...memForm, persona_id: e.target.value })}>
                      {personas.map((p) => <option key={p.id} value={p.id}>{p.nombres} ({p.identificacion})</option>)}
                    </select>
                  </label>
                  <label className="crud-field">
                    Vivienda (se valida estar al día)
                    <select required value={memForm.vivienda_id} onChange={(e) => setMemForm({ ...memForm, vivienda_id: e.target.value })}>
                      {viviendas.map((v) => <option key={v.id} value={v.id}>{v.codigo} · {v.ubicacion}</option>)}
                    </select>
                  </label>
                  <label className="crud-field">
                    Fecha de inicio
                    <input type="date" required value={memForm.fecha_inicio} onChange={(e) => setMemForm({ ...memForm, fecha_inicio: e.target.value })} />
                  </label>
                  <div className="actions form-grid-span-full">
                    <button type="button" className="button" onClick={() => setModal(null)}>Cancelar</button>
                    <button type="submit" className="button primary" disabled={busy}>Asignar cargo</button>
                  </div>
                </form>
              )}

              {modal === 'sesion' && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void run(
                      () =>
                        apiClient.post('/directorio/sesiones', {
                          periodo_id: sesForm.periodo_id,
                          tipo: sesForm.tipo,
                          fecha_hora: new Date(sesForm.fecha_hora).toISOString(),
                          lugar: sesForm.lugar,
                          convocatoria: sesForm.convocatoria,
                          asistentes: sesForm.asistentesTexto.split('\n').map((s) => s.trim()).filter(Boolean),
                          resoluciones: sesForm.resolucionesTexto.split('\n').map((s) => s.trim()).filter(Boolean),
                        }),
                      'Sesión del Directorio registrada.',
                    );
                  }}
                  className="form-grid-2"
                >
                  <label className="crud-field">
                    Tipo
                    <select value={sesForm.tipo} onChange={(e) => setSesForm({ ...sesForm, tipo: e.target.value })}>
                      <option value="ORDINARIA">Ordinaria</option>
                      <option value="EXTRAORDINARIA">Extraordinaria</option>
                    </select>
                  </label>
                  <label className="crud-field">
                    Fecha y hora
                    <input type="datetime-local" required value={sesForm.fecha_hora} onChange={(e) => setSesForm({ ...sesForm, fecha_hora: e.target.value })} />
                  </label>
                  <label className="crud-field">
                    Lugar
                    <input required value={sesForm.lugar} onChange={(e) => setSesForm({ ...sesForm, lugar: e.target.value })} />
                  </label>
                  <label className="crud-field">
                    Convocatoria / Agenda
                    <input required value={sesForm.convocatoria} onChange={(e) => setSesForm({ ...sesForm, convocatoria: e.target.value })} />
                  </label>
                  <label className="crud-field">
                    Asistentes (uno por línea)
                    <textarea rows={2} value={sesForm.asistentesTexto} onChange={(e) => setSesForm({ ...sesForm, asistentesTexto: e.target.value })} />
                  </label>
                  <label className="crud-field">
                    Resoluciones (una por línea)
                    <textarea rows={2} value={sesForm.resolucionesTexto} onChange={(e) => setSesForm({ ...sesForm, resolucionesTexto: e.target.value })} />
                  </label>
                  <div className="actions form-grid-span-full">
                    <button type="button" className="button" onClick={() => setModal(null)}>Cancelar</button>
                    <button type="submit" className="button primary" disabled={busy}>Guardar sesión</button>
                  </div>
                </form>
              )}

              {modal === 'admin' && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void run(
                      () =>
                        apiClient.post('/directorio/administradores', {
                          ...admForm,
                          fecha_fin: admForm.fecha_fin || null,
                        }),
                      'Administrador registrado.',
                    );
                  }}
                  className="form-grid-2"
                >
                  <label className="crud-field">
                    Nombres completos
                    <input required value={admForm.persona_nombre} onChange={(e) => setAdmForm({ ...admForm, persona_nombre: e.target.value })} />
                  </label>
                  <label className="crud-field">
                    Identificación
                    <input required value={admForm.identificacion} onChange={(e) => setAdmForm({ ...admForm, identificacion: e.target.value })} />
                  </label>
                  <label className="crud-field">
                    Correo electrónico
                    <input type="email" required value={admForm.correo} onChange={(e) => setAdmForm({ ...admForm, correo: e.target.value })} />
                  </label>
                  <label className="crud-field">
                    Teléfono
                    <input required value={admForm.telefono} onChange={(e) => setAdmForm({ ...admForm, telefono: e.target.value })} />
                  </label>
                  <label className="crud-field">
                    Fecha inicio
                    <input type="date" required value={admForm.fecha_inicio} onChange={(e) => setAdmForm({ ...admForm, fecha_inicio: e.target.value })} />
                  </label>
                  <label className="checkbox-row" style={{ alignSelf: 'end', paddingBottom: '.5rem' }}>
                    <input type="checkbox" checked={admForm.es_reemplazo_temporal} onChange={(e) => setAdmForm({ ...admForm, es_reemplazo_temporal: e.target.checked })} />
                    Es reemplazo temporal
                  </label>
                  <div className="actions form-grid-span-full">
                    <button type="button" className="button" onClick={() => setModal(null)}>Cancelar</button>
                    <button type="submit" className="button primary" disabled={busy}>Guardar</button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </>
      )}

      {reempTarget && (
        <>
          <div className="backdrop" onClick={() => !busy && setReempTarget(null)} />
          <div className="dialog-positioner">
            <div className="protected-card dialog" role="dialog" aria-modal="true">
              <div className="dialog-header">
                <h2 className="dialog-title"><i className="pi pi-sync" aria-hidden="true" /> Reemplazar {reempTarget.cargo}</h2>
                <button type="button" className="button icon-button" onClick={() => setReempTarget(null)} aria-label="Cerrar">
                  <i className="pi pi-times" aria-hidden="true" />
                </button>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void run(() => apiClient.post(`/directorio/miembros/${reempTarget.id}/reemplazar`, reempForm), 'Reemplazo registrado conservando historial.');
                }}
                className="form-grid"
              >
                <label className="crud-field">
                  Nuevo integrante
                  <select required value={reempForm.nueva_persona_id} onChange={(e) => setReempForm({ ...reempForm, nueva_persona_id: e.target.value })}>
                    {personas.map((p) => <option key={p.id} value={p.id}>{p.nombres}</option>)}
                  </select>
                </label>
                <label className="crud-field">
                  Vivienda del nuevo integrante
                  <select required value={reempForm.nueva_vivienda_id} onChange={(e) => setReempForm({ ...reempForm, nueva_vivienda_id: e.target.value })}>
                    {viviendas.map((v) => <option key={v.id} value={v.id}>{v.codigo}</option>)}
                  </select>
                </label>
                <label className="crud-field">
                  Fecha de vigencia
                  <input type="date" required value={reempForm.fecha_inicio} onChange={(e) => setReempForm({ ...reempForm, fecha_inicio: e.target.value })} />
                </label>
                <label className="crud-field">
                  Motivo del reemplazo
                  <input required value={reempForm.motivo_cambio} onChange={(e) => setReempForm({ ...reempForm, motivo_cambio: e.target.value })} />
                </label>
                <div className="actions">
                  <button type="button" className="button" onClick={() => setReempTarget(null)}>Cancelar</button>
                  <button type="submit" className="button primary" disabled={busy}>Confirmar reemplazo</button>
                </div>
              </form>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
