import React, { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import { SectionTabs } from './SectionTabs';
import { TableFilters, TablePagination, useTableControls } from './TableControls';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { moduleAccess } from '../config/moduleAccess';

type Vivienda = { id: string; codigo: string; activa: boolean };
type Persona = { id: string; nombres: string; identificacion: string; activa: boolean };
type Registro = {
  id: string;
  vivienda_id: string;
  vivienda_codigo: string;
  persona_id: string;
  nombres: string;
  tipo: string;
  fecha_inicio: string;
  fecha_fin: string | null;
  motivo_fin: string | null;
  placa?: string;
  marca?: string;
  color?: string;
};
type Props = { modo: 'ocupaciones' | 'vehiculos' };

const hoy = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const initial = () => ({
  vivienda_id: '',
  persona_id: '',
  tipo: 'ARRENDATARIO',
  contrato: '',
  responsable_expensas: 'ARRENDATARIO',
  fecha_inicio: hoy(),
  placa: '',
  marca: '',
  color: '',
});
const errorTexto = (e: unknown) =>
  axios.isAxiosError(e) && typeof e.response?.data?.detail === 'string'
    ? e.response.data.detail
    : 'No se pudo completar la operación. Revise los datos.';

export function GestionRegistrosView({ modo }: Props) {
  const { user } = useAuth();
  const puedeEditar = user?.roles.some((role) => role === 'ADMIN' || role === 'SECRETARIO') ?? false;
  const [rows, setRows] = useState<Registro[]>([]);
  const [viviendas, setViviendas] = useState<Vivienda[]>([]);
  const [personas, setPersonas] = useState<Persona[]>([]);
  const [form, setForm] = useState(initial);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [mensaje, setMensaje] = useState('');
  const [finalizando, setFinalizando] = useState<Registro | null>(null);
  const [fechaFin, setFechaFin] = useState(hoy);
  const [motivo, setMotivo] = useState('');

  const cargar = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [r, v, p] = await Promise.all([
        apiClient.get<Registro[]>(`/catastro/${modo}`),
        apiClient.get<Vivienda[]>('/catastro/viviendas'),
        apiClient.get<Persona[]>('/catastro/personas'),
      ]);
      setRows(r.data);
      setViviendas(v.data);
      setPersonas(p.data);
    } catch (e) {
      setError(errorTexto(e));
    } finally {
      setLoading(false);
    }
  }, [modo, user?.activeConjunto?.id]);

  useEffect(() => {
    setForm(initial());
    setFinalizando(null);
    setMensaje('');
    void cargar();
  }, [cargar]);

  const table = useTableControls(
    rows,
    useCallback(
      (r: Registro) => `${r.vivienda_codigo} ${r.nombres} ${r.tipo} ${r.placa || ''} ${r.marca || ''} ${r.motivo_fin || ''}`,
      [],
    ),
    10,
  );

  const guardar = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    setMensaje('');
    const base = {
      vivienda_id: form.vivienda_id,
      persona_id: form.persona_id,
      tipo: form.tipo,
      fecha_inicio: form.fecha_inicio,
    };
    const payload =
      modo === 'ocupaciones'
        ? {
            ...base,
            contrato: form.tipo === 'ARRENDATARIO' ? form.contrato : null,
            responsable_expensas: form.tipo === 'ARRENDATARIO' ? form.responsable_expensas : null,
          }
        : { ...base, placa: form.placa, marca: form.marca, color: form.color };
    try {
      await apiClient.post(`/catastro/${modo}`, payload);
      setForm(initial());
      await cargar();
      setMensaje('Registro guardado.');
    } catch (e) {
      setError(errorTexto(e));
    } finally {
      setBusy(false);
    }
  };

  const cerrar = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!finalizando) return;
    setBusy(true);
    setError('');
    setMensaje('');
    try {
      await apiClient.post(`/catastro/${modo}/${finalizando.id}/finalizar`, { fecha_fin: fechaFin, motivo });
      setFinalizando(null);
      setMotivo('');
      await cargar();
      setMensaje('Registro finalizado y conservado en el historial.');
    } catch (e) {
      setError(errorTexto(e));
    } finally {
      setBusy(false);
    }
  };

  const cambiar = (key: keyof typeof form, value: string) => setForm((prev) => ({ ...prev, [key]: value }));

  return (
    <div className="page-stack">
      <header className="protected-card page-header">
        <div className="page-header-title">
          <span className="page-header-icon" aria-hidden="true">
            <i className={`pi ${modo === 'ocupaciones' ? 'pi-id-card' : 'pi-car'}`} />
          </span>
          <div>
            <h1>{modo === 'ocupaciones' ? 'Ocupaciones' : 'Vehículos'}</h1>
            <p>Conjunto: {user?.activeConjunto?.nombre}</p>
          </div>
        </div>
        <span className="status-badge primary">{rows.length} registros</span>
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
              id: 'records',
              label: 'Registros',
              icon: 'pi-list',
              allowedRoles:
                modo === 'ocupaciones'
                  ? moduleAccess.occupancies.tabs.records
                  : moduleAccess.vehicles.tabs.records,
              content: (
                <>
                  {loading ? (
                    <div className="loading-state">
                      <div className="isoj-spinner" role="status" />
                      <span>Cargando…</span>
                    </div>
                  ) : (
                    <>
                      <div className="roles-table-toolbar">
                        <TableFilters table={table} placeholder="Vivienda, persona, placa o tipo…" />
                      </div>
                      <div className="crud-table-scroll">
                        <table className="admin-records" aria-label={modo === 'ocupaciones' ? 'Ocupaciones' : 'Vehículos'}>
                          <thead>
                            <tr>
                              <th scope="col">Vivienda</th>
                              <th scope="col">Persona</th>
                              <th scope="col">{modo === 'ocupaciones' ? 'Tipo' : 'Placa'}</th>
                              <th scope="col">Inicio</th>
                              <th scope="col">Fin</th>
                              <th scope="col">Motivo</th>
                              <th scope="col" className="table-actions">
                                Acciones
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {table.rows.map((r) => (
                              <tr key={r.id}>
                                <td>
                                  <strong>{r.vivienda_codigo}</strong>
                                </td>
                                <td>{r.nombres}</td>
                                <td>
                                  {modo === 'ocupaciones' ? (
                                    <span className="status-badge primary">{r.tipo}</span>
                                  ) : (
                                    <code>{r.placa}</code>
                                  )}
                                </td>
                                <td>{r.fecha_inicio}</td>
                                <td>
                                  <span className={`status-badge ${r.fecha_fin ? '' : 'success'}`}>
                                    {r.fecha_fin || 'Vigente'}
                                  </span>
                                </td>
                                <td>{r.motivo_fin || '—'}</td>
                                <td className="table-actions">
                                  {puedeEditar && !r.fecha_fin && (
                                    <button
                                      className="button compact danger"
                                      type="button"
                                      onClick={() => {
                                        setFinalizando(r);
                                        setFechaFin(hoy());
                                        setMotivo('');
                                      }}
                                    >
                                      Finalizar
                                    </button>
                                  )}
                                </td>
                              </tr>
                            ))}
                            {!table.rows.length && (
                              <tr>
                                <td colSpan={7}>No hay registros.</td>
                              </tr>
                            )}
                          </tbody>
                        </table>
                      </div>
                      <TablePagination table={table} />
                    </>
                  )}

                  {finalizando && (
                    <form
                      className="sub-panel"
                      style={{ marginTop: '1rem', borderColor: 'var(--danger)' }}
                      onSubmit={cerrar}
                    >
                      <h2>Finalizar: {finalizando.nombres}</h2>
                      <div className="form-grid-2">
                        <label className="crud-field">
                          Fecha
                          <input
                            required
                            type="date"
                            max={hoy()}
                            value={fechaFin}
                            onChange={(e) => setFechaFin(e.target.value)}
                          />
                        </label>
                        <label className="crud-field">
                          Motivo
                          <input
                            required
                            minLength={5}
                            value={motivo}
                            onChange={(e) => setMotivo(e.target.value)}
                          />
                        </label>
                      </div>
                      <div className="actions">
                        <button
                          type="button"
                          className="button session-button"
                          onClick={() => setFinalizando(null)}
                        >
                          Cancelar
                        </button>
                        <button type="submit" className="button danger-solid session-button" disabled={busy}>
                          Confirmar baja
                        </button>
                      </div>
                    </form>
                  )}
                </>
              ),
            },
            ...(puedeEditar
              ? [
                  {
                    id: 'register',
                    label: 'Registrar',
                    icon: 'pi-plus-circle',
                    allowedRoles:
                      modo === 'ocupaciones'
                        ? moduleAccess.occupancies.tabs.register
                        : moduleAccess.vehicles.tabs.register,
                    content: (
                      <form className="sub-panel" onSubmit={guardar}>
                        <h2>Registrar {modo === 'ocupaciones' ? 'ocupación' : 'vehículo'}</h2>
                        <div className="form-grid-3">
                          <label className="crud-field">
                            Vivienda
                            <select
                              required
                              value={form.vivienda_id}
                              onChange={(e) => cambiar('vivienda_id', e.target.value)}
                            >
                              <option value="">Seleccione</option>
                              {viviendas
                                .filter((v) => v.activa)
                                .map((v) => (
                                  <option value={v.id} key={v.id}>
                                    {v.codigo}
                                  </option>
                                ))}
                            </select>
                          </label>
                          <label className="crud-field">
                            Persona
                            <select
                              required
                              value={form.persona_id}
                              onChange={(e) => cambiar('persona_id', e.target.value)}
                            >
                              <option value="">Seleccione</option>
                              {personas
                                .filter((p) => p.activa)
                                .map((p) => (
                                  <option value={p.id} key={p.id}>
                                    {p.nombres} — {p.identificacion}
                                  </option>
                                ))}
                            </select>
                          </label>
                          <label className="crud-field">
                            Fecha de inicio
                            <input
                              required
                              type="date"
                              max={hoy()}
                              value={form.fecha_inicio}
                              onChange={(e) => cambiar('fecha_inicio', e.target.value)}
                            />
                          </label>

                          {modo === 'ocupaciones' ? (
                            <>
                              <label className="crud-field">
                                Tipo
                                <select value={form.tipo} onChange={(e) => cambiar('tipo', e.target.value)}>
                                  <option value="ARRENDATARIO">Arrendatario</option>
                                  <option value="PROPIETARIO">Propietario</option>
                                </select>
                              </label>
                              {form.tipo === 'ARRENDATARIO' && (
                                <>
                                  <label className="crud-field">
                                    Responsable de expensas
                                    <select
                                      value={form.responsable_expensas}
                                      onChange={(e) => cambiar('responsable_expensas', e.target.value)}
                                    >
                                      <option value="ARRENDATARIO">Arrendatario</option>
                                      <option value="PROPIETARIO">Propietario</option>
                                    </select>
                                  </label>
                                  <label className="crud-field form-grid-span-full">
                                    Contrato
                                    <textarea
                                      required
                                      value={form.contrato}
                                      onChange={(e) => cambiar('contrato', e.target.value)}
                                    />
                                  </label>
                                </>
                              )}
                            </>
                          ) : (
                            (['placa', 'marca', 'color', 'tipo'] as const).map((k) => (
                              <label key={k} className="crud-field" style={{ textTransform: 'capitalize' }}>
                                {k}
                                <input
                                  required
                                  value={k === 'tipo' && form.tipo === 'ARRENDATARIO' ? '' : form[k]}
                                  onChange={(e) => cambiar(k, e.target.value)}
                                />
                              </label>
                            ))
                          )}
                        </div>
                        <div style={{ marginTop: '1rem' }}>
                          <button type="submit" className="button primary session-button" disabled={busy}>
                            <i className="pi pi-save" aria-hidden="true" />
                            Guardar
                          </button>
                        </div>
                      </form>
                    ),
                  },
                ]
              : []),
          ]}
        />
      </section>
    </div>
  );
}
