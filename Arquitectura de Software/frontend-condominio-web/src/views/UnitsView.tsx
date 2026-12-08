import React, { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import { SectionTabs } from '../components/SectionTabs';
import { TableFilters, TablePagination, useTableControls } from '../components/TableControls';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { moduleAccess } from '../config/moduleAccess';

type Vivienda = {
  id: string;
  codigo: string;
  tipo: string;
  ubicacion: string;
  area_m2: string;
  alicuota_pct: string;
  activa: boolean;
  sector_id: string | null;
};
type Sector = {
  id: string;
  tipo: 'ETAPA' | 'MANZANA' | 'BLOQUE';
  codigo: string;
  nombre: string;
  padre_id: string | null;
};
type Persona = {
  id: string;
  identificacion: string;
  nombres: string;
  telefono: string;
  correo: string;
  activa: boolean;
  usuario_id: string | null;
};
type Padron = {
  persona_id: string;
  nombres: string;
  identificacion: string;
  vivienda_id: string;
  vivienda_codigo: string;
  ubicacion: string;
  tipo: string;
  fecha_inicio: string;
  fecha_fin: string | null;
  vigente: boolean;
};
type Titular = { persona_id: string; porcentaje: string; mandatario: boolean };
type Historial = {
  vivienda: Vivienda;
  titularidades: Array<Record<string, string>>;
  ocupaciones: Array<Record<string, string>>;
  vehiculos: Array<Record<string, string>>;
  anexos: Array<Record<string, string>>;
  visitas: Array<Record<string, string>>;
};

const hoy = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const detalleError = (err: unknown) =>
  axios.isAxiosError(err) && typeof err.response?.data?.detail === 'string'
    ? err.response.data.detail
    : 'No se pudo completar la operación. Verifique los datos.';

const viviendaVacia = { codigo: '', tipo: 'CASA', ubicacion: '', area_m2: '', alicuota_pct: '', sector_id: '' };
const sectorVacio = { tipo: 'ETAPA', codigo: '', nombre: '', padre_id: '' };
const personaVacia = { identificacion: '', nombres: '', telefono: '', correo: '' };

export function UnitsView() {
  const { user } = useAuth();
  const admin = user?.roles.includes('ADMIN') ?? false;
  const editaPersonas = admin || !!user?.roles.includes('SECRETARIO');
  const [viviendas, setViviendas] = useState<Vivienda[]>([]);
  const [sectores, setSectores] = useState<Sector[]>([]);
  const [sector, setSector] = useState(sectorVacio);
  const [personas, setPersonas] = useState<Persona[]>([]);
  const [padron, setPadron] = useState<Padron[]>([]);
  const [filtroPadron, setFiltroPadron] = useState('');
  const [estadoPadron, setEstadoPadron] = useState('VIGENTE');
  const [vivienda, setVivienda] = useState(viviendaVacia);
  const [persona, setPersona] = useState(personaVacia);
  const [titulares, setTitulares] = useState<Titular[]>([{ persona_id: '', porcentaje: '100', mandatario: false }]);
  const [seleccion, setSeleccion] = useState('');
  const [modoTitularidad, setModoTitularidad] = useState<'inicial' | 'transferencia'>('inicial');
  const [fecha, setFecha] = useState(hoy);
  const [historial, setHistorial] = useState<Historial | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [mensaje, setMensaje] = useState('');
  const [mapaSeleccion, setMapaSeleccion] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    setLoading(true);
    setError('');
    setHistorial(null);
    setSeleccion('');
    try {
      const [resViviendas, resPersonas, resPadron, resSectores] = await Promise.all([
        apiClient.get<Vivienda[]>('/catastro/viviendas'),
        apiClient.get<Persona[]>('/catastro/personas'),
        apiClient.get<Padron[]>('/catastro/padron'),
        apiClient.get<Sector[]>('/catastro/sectores'),
      ]);
      setViviendas(resViviendas.data);
      setPersonas(resPersonas.data);
      setPadron(resPadron.data);
      setSectores(resSectores.data);
    } catch (err) {
      setError(detalleError(err));
    } finally {
      setLoading(false);
    }
  }, [user?.activeConjunto?.id]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const nombreSector = useCallback(
    (id: string | null | undefined) => {
      const actual = sectores.find((s) => s.id === id);
      if (!actual) return 'Sin asignar';
      const padre = sectores.find((s) => s.id === actual.padre_id);
      return `${padre ? `${padre.codigo} / ` : ''}${actual.tipo} ${actual.codigo} — ${actual.nombre}`;
    },
    [sectores],
  );

  const viviendasTable = useTableControls(
    viviendas,
    useCallback((v: Vivienda) => `${v.codigo} ${v.tipo} ${v.ubicacion} ${nombreSector(v.sector_id)}`, [nombreSector]),
    10,
  );

  const personasTable = useTableControls(
    personas,
    useCallback((p: Persona) => `${p.identificacion} ${p.nombres} ${p.telefono} ${p.correo}`, []),
    10,
  );

  const ejecutar = async (fn: () => Promise<unknown>, texto: string) => {
    setBusy(true);
    setError('');
    setMensaje('');
    try {
      await fn();
      await cargar();
      setMensaje(texto);
    } catch (err) {
      setError(detalleError(err));
    } finally {
      setBusy(false);
    }
  };

  const guardarVivienda = (event: React.FormEvent) => {
    event.preventDefault();
    void ejecutar(async () => {
      await apiClient.post('/catastro/viviendas', vivienda);
      setVivienda(viviendaVacia);
    }, 'Vivienda registrada.');
  };

  const guardarPersona = (event: React.FormEvent) => {
    event.preventDefault();
    void ejecutar(async () => {
      await apiClient.post('/catastro/personas', persona);
      setPersona(personaVacia);
    }, 'Persona registrada.');
  };

  const guardarSector = (event: React.FormEvent) => {
    event.preventDefault();
    void ejecutar(async () => {
      await apiClient.post('/catastro/sectores', { ...sector, padre_id: sector.padre_id || null });
      setSector(sectorVacio);
    }, 'Sector registrado.');
  };

  const guardarTitulares = (event: React.FormEvent) => {
    event.preventDefault();
    if (!seleccion) {
      setError('Seleccione una vivienda.');
      return;
    }
    const suma = titulares.reduce((total, titular) => total + Number(titular.porcentaje), 0);
    if (Math.abs(suma - 100) > 0.001) {
      setError('Los porcentajes de propiedad deben sumar 100 %.');
      return;
    }
    const accion = modoTitularidad === 'inicial' ? 'titularidades' : 'transferir';
    void ejecutar(
      () => apiClient.post(`/catastro/viviendas/${seleccion}/${accion}`, { fecha_inicio: fecha, titulares }),
      modoTitularidad === 'inicial' ? 'Titularidad registrada.' : 'Transferencia registrada.',
    );
  };

  const deshabilitar = async (v: Vivienda) => {
    const fechaBaja = window.prompt('Fecha de baja (AAAA-MM-DD):', hoy());
    if (!fechaBaja) return;
    const motivo = window.prompt('Motivo de la baja (mínimo 5 caracteres):');
    if (!motivo) return;
    await ejecutar(
      () => apiClient.post(`/catastro/viviendas/${v.id}/deshabilitar`, { fecha_baja: fechaBaja, motivo }),
      'Vivienda deshabilitada.',
    );
  };

  const verHistorial = async (id: string) => {
    setError('');
    try {
      const { data } = await apiClient.get<Historial>(`/catastro/viviendas/${id}/historial`);
      setHistorial(data);
    } catch (err) {
      setError(detalleError(err));
    }
  };

  const vincular = async (p: Persona) => {
    const id = window.prompt(`Identificador de usuario para ${p.nombres}:`);
    if (!id) return;
    await ejecutar(
      () => apiClient.post(`/catastro/personas/${p.id}/vinculo-usuario`, { usuario_id: id }),
      'Cuenta vinculada.',
    );
  };

  const editarPersona = async (p: Persona) => {
    const nombres = window.prompt('Nombres:', p.nombres);
    if (!nombres) return;
    const telefono = window.prompt('Teléfono:', p.telefono);
    if (!telefono) return;
    const correo = window.prompt('Correo:', p.correo);
    if (!correo) return;
    await ejecutar(
      () => apiClient.patch(`/catastro/personas/${p.id}`, { nombres, telefono, correo }),
      'Persona actualizada.',
    );
  };

  const deshabilitarPersona = async (p: Persona) => {
    const fechaBaja = window.prompt('Fecha de baja (AAAA-MM-DD):', hoy());
    if (!fechaBaja) return;
    const motivo = window.prompt(`Motivo de baja de ${p.nombres} (mínimo 5 caracteres):`);
    if (!motivo) return;
    await ejecutar(
      () => apiClient.post(`/catastro/personas/${p.id}/deshabilitar`, { fecha_baja: fechaBaja, motivo }),
      'Persona deshabilitada.',
    );
  };

  const total = viviendas.filter((v) => v.activa).reduce((acc, v) => acc + Number(v.alicuota_pct), 0);
  const padronFiltrado = padron.filter(
    (item) =>
      (estadoPadron === 'TODOS' || item.vigente === (estadoPadron === 'VIGENTE')) &&
      `${item.ubicacion} ${item.vivienda_codigo} ${item.nombres} ${item.identificacion} ${nombreSector(
        viviendas.find((v) => v.id === item.vivienda_id)?.sector_id,
      )}`
        .toLowerCase()
        .includes(filtroPadron.toLowerCase()),
  );

  const selectedMapUnit = viviendas.find((item) => item.id === mapaSeleccion);

  return (
    <div className="page-stack">
      <header className="protected-card page-header">
        <div className="page-header-title">
          <span className="page-header-icon" aria-hidden="true">
            <i className="pi pi-building" />
          </span>
          <div>
            <h1>Viviendas y copropietarios</h1>
            <p>
              Conjunto: <strong>{user?.activeConjunto?.nombre}</strong> · Alícuotas registradas:{' '}
              <strong>{total.toFixed(4)} %</strong>
            </p>
          </div>
        </div>
      </header>

      <dl className="dashboard-stats">
        <div className="protected-card dashboard-stat">
          <span className="dashboard-stat-icon" aria-hidden="true">
            <i className="pi pi-home" />
          </span>
          <dt>Viviendas registradas</dt>
          <dd>{viviendas.length}</dd>
        </div>
        <div className="protected-card dashboard-stat">
          <span className="dashboard-stat-icon" aria-hidden="true">
            <i className="pi pi-th-large" />
          </span>
          <dt>Sectores / Bloques</dt>
          <dd>{sectores.length}</dd>
        </div>
        <div className="protected-card dashboard-stat">
          <span className="dashboard-stat-icon success" aria-hidden="true">
            <i className="pi pi-chart-pie" />
          </span>
          <dt>Suma de alícuotas</dt>
          <dd>{total.toFixed(2)}%</dd>
        </div>
        <div className="protected-card dashboard-stat">
          <span className="dashboard-stat-icon" aria-hidden="true">
            <i className="pi pi-users" />
          </span>
          <dt>Personas registradas</dt>
          <dd>{personas.length}</dd>
        </div>
      </dl>

      <section className="protected-card" aria-label="Mapa esquemático del conjunto">
        <div className="card-header-bar">
          <div>
            <h2>
              <i className="pi pi-map" style={{ color: 'var(--primary)' }} aria-hidden="true" />
              Mapa del conjunto
            </h2>
            <p className="card-subtitle">
              Vista esquemática por sector; seleccione una vivienda para consultar sus datos. La posición no representa un plano geográfico.
            </p>
          </div>
        </div>

        {loading ? (
          <div className="loading-state">
            <div className="isoj-spinner" role="status" />
            <span>Cargando mapa…</span>
          </div>
        ) : !viviendas.length ? (
          <p>No hay viviendas registradas para mostrar.</p>
        ) : (
          <div className="plan-split">
            <div className="plan-map">
              <div className="plan-grid">
                {[
                  ...sectores,
                  ...(viviendas.some((v) => !v.sector_id)
                    ? [{ id: 'sin-sector', nombre: 'Sin sector asignado', codigo: '', tipo: 'MANZANA' as const, padre_id: null }]
                    : []),
                ].map((s) => {
                  const unidades = viviendas.filter((v) => (v.sector_id || 'sin-sector') === s.id);
                  if (!unidades.length) return null;
                  return (
                    <section key={s.id} className="plan-parcel plan-manzanas">
                      <h3 className="plan-sector-title">
                        <i className={`pi ${s.tipo === 'BLOQUE' ? 'pi-building' : 'pi-th-large'}`} aria-hidden="true" />
                        {s.nombre}
                      </h3>
                      <div className="plan-units-grid">
                        {unidades.map((v) => (
                          <button
                            key={v.id}
                            type="button"
                            className="plan-parcel-button"
                            data-inactive={!v.activa || undefined}
                            onClick={() => setMapaSeleccion(v.id)}
                            aria-pressed={mapaSeleccion === v.id}
                          >
                            <i className={`pi ${v.tipo === 'CASA' ? 'pi-home' : 'pi-building'}`} aria-hidden="true" />
                            <span>
                              <small>{v.tipo === 'CASA' ? 'Casa' : 'Depto.'}</small>
                              <strong>{v.codigo}</strong>
                            </span>
                          </button>
                        ))}
                      </div>
                    </section>
                  );
                })}
              </div>
            </div>

            <div className="sub-panel">
              {selectedMapUnit ? (
                <>
                  <h3 style={{ marginTop: 0 }}>
                    {selectedMapUnit.tipo === 'CASA' ? 'Casa' : 'Departamento'} {selectedMapUnit.codigo}
                  </h3>
                  <dl className="profile-details">
                    <div>
                      <dt>Sector</dt>
                      <dd>{nombreSector(selectedMapUnit.sector_id)}</dd>
                    </div>
                    <div>
                      <dt>Ubicación</dt>
                      <dd>{selectedMapUnit.ubicacion}</dd>
                    </div>
                    <div>
                      <dt>Área</dt>
                      <dd>{selectedMapUnit.area_m2} m²</dd>
                    </div>
                    <div>
                      <dt>Alícuota</dt>
                      <dd>{selectedMapUnit.alicuota_pct} %</dd>
                    </div>
                    <div>
                      <dt>Estado</dt>
                      <dd>
                        <span className={`status-badge ${selectedMapUnit.activa ? 'success' : 'danger'}`}>
                          {selectedMapUnit.activa ? 'Activa' : 'Inactiva'}
                        </span>
                      </dd>
                    </div>
                  </dl>
                </>
              ) : (
                <div className="empty-state" style={{ padding: '1.25rem .5rem' }}>
                  <i className="pi pi-info-circle" aria-hidden="true" />
                  <span>Seleccione una vivienda para ver su información.</span>
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      {error && (
        <div className="alert-banner danger" role="alert">
          <i className="pi pi-exclamation-triangle" aria-hidden="true" />
          <span className="alert-body">{error}</span>
          <button type="button" className="alert-dismiss" aria-label="Cerrar" onClick={() => setError('')}>
            <i className="pi pi-times" aria-hidden="true" />
          </button>
        </div>
      )}
      {mensaje && (
        <div className="alert-banner success" role="status">
          <i className="pi pi-check-circle" aria-hidden="true" />
          <span className="alert-body">{mensaje}</span>
          <button type="button" className="alert-dismiss" aria-label="Cerrar" onClick={() => setMensaje('')}>
            <i className="pi pi-times" aria-hidden="true" />
          </button>
        </div>
      )}

      {loading ? (
        <section className="protected-card loading-state">
          <div className="isoj-spinner" role="status" />
          <span>Cargando…</span>
        </section>
      ) : (
        <div className="protected-card">
          <SectionTabs
            sections={[
              {
                id: 'units',
                label: 'Viviendas',
                icon: 'pi-home',
                allowedRoles: moduleAccess.units.tabs.units,
                content: (
                  <>
                    <div className="roles-table-toolbar">
                      <TableFilters
                        table={viviendasTable}
                        label="Buscar vivienda"
                        placeholder="Código, ubicación o sector…"
                      />
                    </div>
                    <div className="crud-table-scroll">
                      <table className="admin-records" aria-label="Listado de viviendas">
                        <thead>
                          <tr>
                            <th scope="col">Código</th>
                            <th scope="col">Tipo</th>
                            <th scope="col">Sector</th>
                            <th scope="col">Ubicación</th>
                            <th scope="col">Área</th>
                            <th scope="col">Alícuota</th>
                            <th scope="col" className="table-actions">
                              Acciones
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {viviendasTable.rows.map((v) => (
                            <tr key={v.id}>
                              <td>
                                <strong>{v.codigo}</strong>
                              </td>
                              <td>
                                <span className="status-badge">{v.tipo}</span>
                              </td>
                              <td>
                                <div>{nombreSector(v.sector_id)}</div>
                                {admin && v.activa && !v.sector_id && (
                                  <select
                                    aria-label={`Asignar sector a ${v.codigo}`}
                                    defaultValue=""
                                    disabled={busy}
                                    style={{
                                      marginTop: '.3rem',
                                      padding: '.25rem .45rem',
                                      border: '1px solid var(--control-line)',
                                      borderRadius: '.4rem',
                                      background: 'var(--surface)',
                                      color: 'var(--text)',
                                      fontSize: '.8rem',
                                    }}
                                    onChange={(e) => {
                                      if (e.target.value) {
                                        void ejecutar(
                                          () =>
                                            apiClient.patch(`/catastro/viviendas/${v.id}/sector`, {
                                              sector_id: e.target.value,
                                            }),
                                          'Sector asignado.',
                                        );
                                      }
                                    }}
                                  >
                                    <option value="">Asignar sector</option>
                                    {sectores.map((s) => (
                                      <option key={s.id} value={s.id}>
                                        {nombreSector(s.id)}
                                      </option>
                                    ))}
                                  </select>
                                )}
                              </td>
                              <td>{v.ubicacion}</td>
                              <td>{v.area_m2} m²</td>
                              <td>
                                <code>{v.alicuota_pct} %</code>
                              </td>
                              <td className="table-actions">
                                <div className="role-actions">
                                  <button
                                    type="button"
                                    className="button compact"
                                    onClick={() => void verHistorial(v.id)}
                                  >
                                    <i className="pi pi-history" aria-hidden="true" />
                                    Historial
                                  </button>
                                  {admin && v.activa && (
                                    <button
                                      type="button"
                                      className="button icon-button danger-icon"
                                      title="Deshabilitar vivienda"
                                      aria-label={`Deshabilitar ${v.codigo}`}
                                      disabled={busy}
                                      onClick={() => void deshabilitar(v)}
                                    >
                                      <i className="pi pi-ban" aria-hidden="true" />
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          ))}
                          {!viviendasTable.rows.length && (
                            <tr>
                              <td colSpan={7}>No hay viviendas registradas.</td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                    <TablePagination table={viviendasTable} />

                    {historial && (
                      <section className="sub-panel" style={{ marginTop: '1rem' }}>
                        <div className="card-header-bar">
                          <h3>
                            <i className="pi pi-history" style={{ color: 'var(--primary)' }} aria-hidden="true" />
                            Historial: {historial.vivienda.codigo}
                          </h3>
                          <button
                            type="button"
                            className="button icon-button"
                            aria-label="Cerrar historial"
                            onClick={() => setHistorial(null)}
                          >
                            <i className="pi pi-times" aria-hidden="true" />
                          </button>
                        </div>
                        <div className="form-grid-2">
                          {(['titularidades', 'ocupaciones', 'vehiculos', 'anexos', 'visitas'] as const).map((key) => (
                            <div key={key}>
                              <h4 style={{ textTransform: 'capitalize', margin: '0 0 .35rem', fontSize: '.9rem' }}>
                                {key}
                              </h4>
                              {historial[key].length ? (
                                <ul className="protected-modules">
                                  {historial[key].map((row, i) => (
                                    <li key={row.id || i}>
                                      {[
                                        row.nombres || row.codigo || row.placa,
                                        row.fecha_inicio || row.inicio,
                                        row.fecha_fin || row.fin,
                                        row.motivo_fin || row.motivo_cancelacion,
                                      ]
                                        .filter(Boolean)
                                        .join(' · ')}
                                    </li>
                                  ))}
                                </ul>
                              ) : (
                                <p style={{ fontSize: '.82rem', margin: 0 }}>Sin registros.</p>
                              )}
                            </div>
                          ))}
                        </div>
                      </section>
                    )}
                  </>
                ),
              },
              ...(admin
                ? [
                    {
                      id: 'create',
                      label: 'Registrar vivienda',
                      icon: 'pi-plus-circle',
                      allowedRoles: moduleAccess.units.tabs.create,
                      content: (
                        <div className="form-grid">
                          <form className="sub-panel" onSubmit={guardarSector}>
                            <h2>Registrar etapa, manzana o bloque</h2>
                            <div className="form-grid-4">
                              <label className="crud-field">
                                Tipo
                                <select
                                  value={sector.tipo}
                                  onChange={(e) => setSector({ ...sector, tipo: e.target.value, padre_id: '' })}
                                >
                                  <option value="ETAPA">Etapa</option>
                                  <option value="MANZANA">Manzana</option>
                                  <option value="BLOQUE">Bloque</option>
                                </select>
                              </label>
                              <label className="crud-field">
                                Código
                                <input
                                  required
                                  maxLength={50}
                                  value={sector.codigo}
                                  onChange={(e) => setSector({ ...sector, codigo: e.target.value })}
                                />
                              </label>
                              <label className="crud-field">
                                Nombre
                                <input
                                  required
                                  maxLength={150}
                                  value={sector.nombre}
                                  onChange={(e) => setSector({ ...sector, nombre: e.target.value })}
                                />
                              </label>
                              <label className="crud-field">
                                Sector superior
                                <select
                                  value={sector.padre_id}
                                  onChange={(e) => setSector({ ...sector, padre_id: e.target.value })}
                                >
                                  <option value="">Sin sector superior</option>
                                  {sectores
                                    .filter(
                                      (s) =>
                                        (sector.tipo === 'MANZANA' && s.tipo === 'ETAPA') ||
                                        (sector.tipo === 'BLOQUE' && ['ETAPA', 'MANZANA'].includes(s.tipo)),
                                    )
                                    .map((s) => (
                                      <option key={s.id} value={s.id}>
                                        {nombreSector(s.id)}
                                      </option>
                                    ))}
                                </select>
                              </label>
                            </div>
                            <div style={{ marginTop: '.85rem' }}>
                              <button type="submit" className="button session-button" disabled={busy}>
                                <i className="pi pi-plus" aria-hidden="true" />
                                Registrar sector
                              </button>
                            </div>
                          </form>

                          <form className="sub-panel" onSubmit={guardarVivienda}>
                            <h2>Registrar vivienda</h2>
                            <div className="form-grid-3">
                              <label className="crud-field">
                                Código
                                <input
                                  required
                                  maxLength={50}
                                  value={vivienda.codigo}
                                  onChange={(e) => setVivienda({ ...vivienda, codigo: e.target.value })}
                                />
                              </label>
                              <label className="crud-field">
                                Tipo
                                <select
                                  value={vivienda.tipo}
                                  onChange={(e) => setVivienda({ ...vivienda, tipo: e.target.value })}
                                >
                                  <option value="CASA">Casa</option>
                                  <option value="DEPARTAMENTO">Departamento</option>
                                </select>
                              </label>
                              <label className="crud-field">
                                Ubicación
                                <input
                                  required
                                  maxLength={200}
                                  value={vivienda.ubicacion}
                                  onChange={(e) => setVivienda({ ...vivienda, ubicacion: e.target.value })}
                                />
                              </label>
                              <label className="crud-field">
                                Sector
                                <select
                                  required
                                  value={vivienda.sector_id}
                                  onChange={(e) => setVivienda({ ...vivienda, sector_id: e.target.value })}
                                >
                                  <option value="">Seleccione o registre un sector</option>
                                  {sectores.map((s) => (
                                    <option key={s.id} value={s.id}>
                                      {nombreSector(s.id)}
                                    </option>
                                  ))}
                                </select>
                              </label>
                              <label className="crud-field">
                                Área m²
                                <input
                                  required
                                  type="number"
                                  min="0.01"
                                  step="0.01"
                                  value={vivienda.area_m2}
                                  onChange={(e) => setVivienda({ ...vivienda, area_m2: e.target.value })}
                                />
                              </label>
                              <label className="crud-field">
                                Alícuota %
                                <input
                                  required
                                  type="number"
                                  min="0"
                                  max="100"
                                  step="0.0001"
                                  value={vivienda.alicuota_pct}
                                  onChange={(e) => setVivienda({ ...vivienda, alicuota_pct: e.target.value })}
                                />
                              </label>
                            </div>
                            <div style={{ marginTop: '.85rem' }}>
                              <button type="submit" className="button primary session-button" disabled={busy}>
                                <i className="pi pi-save" aria-hidden="true" />
                                Registrar vivienda
                              </button>
                            </div>
                          </form>
                        </div>
                      ),
                    },
                  ]
                : []),
              {
                id: 'people',
                label: 'Personas',
                icon: 'pi-users',
                allowedRoles: moduleAccess.units.tabs.people,
                content: (
                  <div className="form-grid">
                    <div>
                      <div className="roles-table-toolbar">
                        <TableFilters
                          table={personasTable}
                          label="Buscar persona"
                          placeholder="Identificación, nombre o correo…"
                        />
                      </div>
                      <div className="crud-table-scroll">
                        <table className="admin-records" aria-label="Listado de personas">
                          <thead>
                            <tr>
                              <th scope="col">Identificación</th>
                              <th scope="col">Nombre</th>
                              <th scope="col">Contacto</th>
                              <th scope="col">Cuenta</th>
                              <th scope="col">Estado</th>
                              <th scope="col" className="table-actions">
                                Acciones
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {personasTable.rows.map((p) => (
                              <tr key={p.id}>
                                <td>
                                  <code>{p.identificacion}</code>
                                </td>
                                <td>
                                  <strong>{p.nombres}</strong>
                                </td>
                                <td>
                                  <div>{p.telefono}</div>
                                  <small style={{ color: 'var(--muted)' }}>{p.correo}</small>
                                </td>
                                <td>
                                  <span className={`status-badge ${p.usuario_id ? 'primary' : ''}`}>
                                    {p.usuario_id ? 'Vinculada' : 'Sin vincular'}
                                  </span>
                                </td>
                                <td>
                                  <span className={`status-badge ${p.activa ? 'success' : 'danger'}`}>
                                    {p.activa ? 'Activa' : 'Inactiva'}
                                  </span>
                                </td>
                                <td className="table-actions">
                                  <div className="role-actions">
                                    {p.activa && editaPersonas && (
                                      <button
                                        type="button"
                                        className="button icon-button"
                                        title="Editar persona"
                                        onClick={() => void editarPersona(p)}
                                      >
                                        <i className="pi pi-pencil" aria-hidden="true" />
                                      </button>
                                    )}
                                    {p.activa && admin && !p.usuario_id && (
                                      <button
                                        type="button"
                                        className="button compact"
                                        onClick={() => void vincular(p)}
                                      >
                                        <i className="pi pi-link" aria-hidden="true" />
                                        Vincular
                                      </button>
                                    )}
                                    {p.activa && admin && (
                                      <button
                                        type="button"
                                        disabled={busy}
                                        className="button icon-button danger-icon"
                                        title="Deshabilitar persona"
                                        onClick={() => void deshabilitarPersona(p)}
                                      >
                                        <i className="pi pi-ban" aria-hidden="true" />
                                      </button>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            ))}
                            {!personasTable.rows.length && (
                              <tr>
                                <td colSpan={6}>No hay personas registradas.</td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                      </div>
                      <TablePagination table={personasTable} />
                    </div>

                    {editaPersonas && (
                      <form className="sub-panel" onSubmit={guardarPersona}>
                        <h3>Registrar persona</h3>
                        <div className="form-grid-4">
                          {(['identificacion', 'nombres', 'telefono', 'correo'] as const).map((k) => (
                            <label key={k} className="crud-field" style={{ textTransform: 'capitalize' }}>
                              {k}
                              <input
                                required
                                type={k === 'correo' ? 'email' : 'text'}
                                value={persona[k]}
                                onChange={(e) => setPersona({ ...persona, [k]: e.target.value })}
                              />
                            </label>
                          ))}
                        </div>
                        <div style={{ marginTop: '.85rem' }}>
                          <button type="submit" className="button primary session-button" disabled={busy}>
                            <i className="pi pi-user-plus" aria-hidden="true" />
                            Registrar persona
                          </button>
                        </div>
                      </form>
                    )}

                    <section className="sub-panel">
                      <h3>Padrón de copropietarios y arrendatarios</h3>
                      <div className="form-grid-2" style={{ marginBottom: '.85rem' }}>
                        <label className="crud-field">
                          Buscar por sector, ubicación, vivienda o persona
                          <input value={filtroPadron} onChange={(e) => setFiltroPadron(e.target.value)} />
                        </label>
                        <label className="crud-field">
                          Estado
                          <select value={estadoPadron} onChange={(e) => setEstadoPadron(e.target.value)}>
                            <option value="VIGENTE">Vigentes</option>
                            <option value="HISTORICO">Históricos</option>
                            <option value="TODOS">Todos</option>
                          </select>
                        </label>
                      </div>
                      <div className="crud-table-scroll">
                        <table className="admin-records">
                          <thead>
                            <tr>
                              <th scope="col">Sector</th>
                              <th scope="col">Ubicación</th>
                              <th scope="col">Vivienda</th>
                              <th scope="col">Persona</th>
                              <th scope="col">Tipo</th>
                              <th scope="col">Desde</th>
                              <th scope="col">Hasta</th>
                            </tr>
                          </thead>
                          <tbody>
                            {padronFiltrado.map((item, i) => (
                              <tr key={`${item.persona_id}-${item.vivienda_id}-${item.tipo}-${item.fecha_inicio}-${i}`}>
                                <td>
                                  {nombreSector(viviendas.find((v) => v.id === item.vivienda_id)?.sector_id)}
                                </td>
                                <td>{item.ubicacion}</td>
                                <td>
                                  <strong>{item.vivienda_codigo}</strong>
                                </td>
                                <td>
                                  {item.nombres} — <code>{item.identificacion}</code>
                                </td>
                                <td>
                                  <span className="status-badge primary">{item.tipo}</span>
                                </td>
                                <td>{item.fecha_inicio}</td>
                                <td>{item.fecha_fin || 'Vigente'}</td>
                              </tr>
                            ))}
                            {!padronFiltrado.length && (
                              <tr>
                                <td colSpan={7}>No hay registros para los filtros seleccionados.</td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                      </div>
                    </section>
                  </div>
                ),
              },
              ...(admin
                ? [
                    {
                      id: 'ownership',
                      label: 'Titularidades',
                      icon: 'pi-id-card',
                      allowedRoles: moduleAccess.units.tabs.ownership,
                      content: (
                        <form className="sub-panel" onSubmit={guardarTitulares}>
                          <h2>Titularidad de la vivienda</h2>
                          <div className="form-grid-3" style={{ marginBottom: '1rem' }}>
                            <label className="crud-field">
                              Operación
                              <select
                                value={modoTitularidad}
                                onChange={(e) => setModoTitularidad(e.target.value as 'inicial' | 'transferencia')}
                              >
                                <option value="inicial">Registrar titularidad inicial</option>
                                <option value="transferencia">Transferir titularidad</option>
                              </select>
                            </label>
                            <label className="crud-field">
                              Vivienda
                              <select
                                required
                                value={seleccion}
                                onChange={(e) => setSeleccion(e.target.value)}
                              >
                                <option value="">Seleccione</option>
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
                              Fecha de inicio
                              <input
                                type="date"
                                required
                                value={fecha}
                                onChange={(e) => setFecha(e.target.value)}
                              />
                            </label>
                          </div>

                          <div className="form-grid" style={{ marginBottom: '1rem' }}>
                            {titulares.map((t, i) => (
                              <div className="form-grid-4" style={{ alignItems: 'end' }} key={i}>
                                <label className="crud-field">
                                  Persona
                                  <select
                                    required
                                    value={t.persona_id}
                                    onChange={(e) =>
                                      setTitulares(
                                        titulares.map((x, n) =>
                                          n === i ? { ...x, persona_id: e.target.value } : x,
                                        ),
                                      )
                                    }
                                  >
                                    <option value="">Seleccione</option>
                                    {personas
                                      .filter((p) => p.activa)
                                      .map((p) => (
                                        <option key={p.id} value={p.id}>
                                          {p.nombres} — {p.identificacion}
                                        </option>
                                      ))}
                                  </select>
                                </label>
                                <label className="crud-field">
                                  Propiedad %
                                  <input
                                    required
                                    type="number"
                                    min="0.01"
                                    max="100"
                                    step="0.01"
                                    value={t.porcentaje}
                                    onChange={(e) =>
                                      setTitulares(
                                        titulares.map((x, n) =>
                                          n === i ? { ...x, porcentaje: e.target.value } : x,
                                        ),
                                      )
                                    }
                                  />
                                </label>
                                <label className="checkbox-row" style={{ paddingBottom: '.55rem' }}>
                                  <input
                                    type="radio"
                                    name="mandatario"
                                    checked={t.mandatario}
                                    onChange={() =>
                                      setTitulares(titulares.map((x, n) => ({ ...x, mandatario: n === i })))
                                    }
                                  />
                                  Mandatario
                                </label>
                                {titulares.length > 1 && (
                                  <div>
                                    <button
                                      type="button"
                                      className="button compact danger"
                                      onClick={() => setTitulares(titulares.filter((_, n) => n !== i))}
                                    >
                                      <i className="pi pi-trash" aria-hidden="true" />
                                      Quitar
                                    </button>
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>

                          <div className="toolbar-actions">
                            <button
                              type="button"
                              className="button session-button"
                              onClick={() =>
                                setTitulares([...titulares, { persona_id: '', porcentaje: '', mandatario: false }])
                              }
                            >
                              <i className="pi pi-plus" aria-hidden="true" />
                              Agregar propietario
                            </button>
                            <button type="submit" className="button primary session-button" disabled={busy}>
                              <i className="pi pi-save" aria-hidden="true" />
                              {modoTitularidad === 'inicial'
                                ? 'Registrar titularidad'
                                : 'Transferir titularidad'}
                            </button>
                          </div>
                        </form>
                      ),
                    },
                  ]
                : []),
            ]}
          />
        </div>
      )}
    </div>
  );
}
