import React, { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { formatCurrency, openPrintDocument } from '../lib/printTemplate';
import { SectionTabs } from '../components/SectionTabs';

type Categoria = { id: number; codigo: string; nombre: string; descripcion: string | null; activa: boolean; bienesActivos: number };
type Bien = {
  id: number;
  categoriaId: number;
  categoriaCodigo: string;
  categoriaNombre: string;
  codigo: string;
  descripcion: string;
  cantidad: number;
  valorUnitario: number;
  valorTotal: number;
  estado: string;
  ubicacion: string;
  observacion: string | null;
  activo: boolean;
  fechaBaja: string | null;
  motivoBaja: string | null;
};
type Mantenimiento = {
  id: number;
  bienDescripcion: string | null;
  amenityNombre: string | null;
  tipo: string;
  fecha: string;
  responsable: string;
  costo: number;
  descripcion: string;
  estado: string;
};
type Dano = {
  id: number;
  bienDescripcion: string | null;
  amenityNombre: string | null;
  viviendaCodigo: string;
  personaNombre: string;
  fecha: string;
  descripcion: string;
  costo: number;
  evidencia: string;
  cargoFinancieroId: number | null;
  estado: string;
};
type AmenityOpt = { id: number; name: string };
type ViviendaOpt = { id: string; codigo: string; ubicacion: string };

const errMsg = (e: unknown) =>
  axios.isAxiosError(e) && typeof e.response?.data?.detail === 'string'
    ? e.response.data.detail
    : 'No se pudo completar la operación.';

const hoy = () => new Date().toISOString().slice(0, 10);

export const MaintenanceInventoryView: React.FC = () => {
  const { user } = useAuth();
  const puedeEditar = user?.roles.some((r) => ['ADMIN', 'TESORERO'].includes(r)) ?? false;
  const puedeRegistrarMant = user?.roles.some((r) => ['ADMIN', 'PRESIDENTE', 'TESORERO'].includes(r)) ?? false;

  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [bienes, setBienes] = useState<Bien[]>([]);
  const [mantenimientos, setMantenimientos] = useState<Mantenimiento[]>([]);
  const [danos, setDanos] = useState<Dano[]>([]);
  const [amenities, setAmenities] = useState<AmenityOpt[]>([]);
  const [viviendas, setViviendas] = useState<ViviendaOpt[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tipo: 'success' | 'danger'; texto: string } | null>(null);
  const [modal, setModal] = useState<'categoria' | 'bien' | 'mantenimiento' | 'dano' | null>(null);

  const [catForm, setCatForm] = useState({ codigo: '', nombre: '', descripcion: '' });
  const [bienForm, setBienForm] = useState({
    categoriaId: '',
    codigo: '',
    descripcion: '',
    cantidad: '1',
    valorUnitario: '0',
    estado: 'BUENO',
    ubicacion: '',
    observacion: '',
  });
  const [mantForm, setMantForm] = useState({
    bienId: '',
    amenityId: '',
    tipo: 'PREVENTIVO',
    fecha: hoy(),
    responsable: '',
    costo: '0',
    descripcion: '',
    evidencia: '',
  });
  const [danoForm, setDanoForm] = useState({
    bienId: '',
    amenityId: '',
    viviendaId: '',
    personaNombre: '',
    fecha: hoy(),
    descripcion: '',
    costo: '0',
    evidencia: '',
  });

  const cargar = useCallback(async () => {
    setLoading(true);
    try {
      const [c, b, m, d, a, v] = await Promise.all([
        apiClient.get<Categoria[]>('/inventario/categorias'),
        apiClient.get<Bien[]>('/inventario/bienes?incluirBajas=true'),
        apiClient.get<Mantenimiento[]>('/mantenimientos'),
        apiClient.get<Dano[]>('/danos'),
        apiClient.get<AmenityOpt[]>('/amenities'),
        apiClient.get<ViviendaOpt[]>('/catastro/viviendas'),
      ]);
      setCategorias(c.data);
      setBienes(b.data);
      setMantenimientos(m.data);
      setDanos(d.data);
      setAmenities(a.data);
      setViviendas(v.data);
    } catch (e) {
      setMsg({ tipo: 'danger', texto: errMsg(e) });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const run = async (fn: () => Promise<unknown>, okText: string) => {
    setBusy(true);
    setMsg(null);
    try {
      await fn();
      setModal(null);
      await cargar();
      setMsg({ tipo: 'success', texto: okText });
    } catch (e) {
      setMsg({ tipo: 'danger', texto: errMsg(e) });
    } finally {
      setBusy(false);
    }
  };

  const imprimirInventario = () => {
    const activos = bienes.filter((b) => b.activo);
    const total = activos.reduce((acc, b) => acc + Number(b.valorTotal || 0), 0);
    const totalUnidades = activos.reduce((acc, b) => acc + Number(b.cantidad || 0), 0);
    const categoriasUnicas = new Set(activos.map((b) => b.categoriaNombre)).size;

    const ok = openPrintDocument({
      conjuntoNombre: user?.activeConjunto?.nombre || 'Conjunto Habitacional',
      conjuntoCodigo: user?.activeConjunto?.codigo,
      documentType: 'REPORTE DE INVENTARIO',
      title: 'Inventario General de Bienes por Categoría',
      subtitle: `Corte al ${hoy()} · Bienes activos registrados`,
      issuedBy: user?.username,
      orientation: 'landscape',
      kpis: [
        { label: 'Bienes activos', value: String(activos.length), tone: 'primary' },
        { label: 'Unidades totales', value: String(totalUnidades), tone: 'default' },
        { label: 'Categorías', value: String(categoriasUnicas), tone: 'default' },
        { label: 'Valor totalizado', value: formatCurrency(total), tone: 'success' },
      ],
      sections: [
        {
          title: 'Detalle de bienes activos',
          subtitle: `${activos.length} registros`,
          headers: [
            { text: 'Categoría' },
            { text: 'Código' },
            { text: 'Descripción' },
            { text: 'Cant.', align: 'right' },
            { text: 'Valor unit.', align: 'right' },
            { text: 'Valor total', align: 'right' },
            { text: 'Estado' },
            { text: 'Ubicación' },
          ],
          rows: activos.map((b) => [
            { text: b.categoriaNombre },
            { text: b.codigo, mono: true, bold: true },
            { text: b.descripcion },
            { text: String(b.cantidad), align: 'right' },
            { text: formatCurrency(b.valorUnitario), align: 'right' },
            { text: formatCurrency(b.valorTotal), align: 'right', bold: true },
            {
              text: b.estado,
              badge:
                b.estado === 'BUENO' || b.estado === 'OPERATIVO'
                  ? 'success'
                  : b.estado === 'REGULAR'
                    ? 'warning'
                    : 'danger',
            },
            { text: b.ubicacion || '—' },
          ]),
          footerRow: [
            { text: 'TOTAL INVENTARIO', bold: true },
            { text: '' },
            { text: '' },
            { text: String(totalUnidades), align: 'right', bold: true },
            { text: '' },
            { text: formatCurrency(total), align: 'right', bold: true },
            { text: '' },
            { text: '' },
          ],
          emptyText: 'No hay bienes activos registrados.',
        },
      ],
      signatures: [
        { role: 'Responsable de Inventario / Administración', name: user?.username },
        { role: 'Presidencia / Verificación' },
      ],
    });
    if (!ok) {
      setMsg({ tipo: 'danger', texto: 'Permita ventanas emergentes para imprimir el reporte de inventario.' });
    }
  };

  const valorInventario = bienes.filter((b) => b.activo).reduce((acc, b) => acc + Number(b.valorTotal || 0), 0);

  return (
    <div className="page-stack">
      <header className="protected-card page-header">
        <div className="page-header-title">
          <span className="page-header-icon" aria-hidden="true">
            <i className="pi pi-wrench" />
          </span>
          <div>
            <h1>Mantenimiento e inventario</h1>
            <p>
              {user?.activeConjunto?.nombre} · Activos del conjunto (${valorInventario.toFixed(2)}), bitácora técnica y cobro de daños.
            </p>
          </div>
        </div>
        <div className="toolbar-actions">
          <button type="button" className="button session-button" onClick={imprimirInventario}>
            <i className="pi pi-print" aria-hidden="true" />
            Imprimir inventario
          </button>
          {puedeEditar && (
            <button
              type="button"
              className="button primary session-button"
              onClick={() => {
                setBienForm((f) => ({ ...f, categoriaId: f.categoriaId || String(categorias.find((c) => c.activa)?.id ?? '') }));
                setModal('bien');
              }}
            >
              <i className="pi pi-plus" aria-hidden="true" />
              Nuevo bien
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
          <span>Cargando inventario y mantenimientos…</span>
        </section>
      ) : (
        <section className="protected-card">
          <SectionTabs
            sections={[
              {
                id: 'bienes',
                label: `Inventario (${bienes.length})`,
                icon: 'pi-box',
                content: (
                  <div className="crud-table-scroll">
                    <table className="admin-records">
                      <thead>
                        <tr>
                          <th>Código</th>
                          <th>Categoría</th>
                          <th>Descripción / Ubicación</th>
                          <th>Cant.</th>
                          <th>Valor total</th>
                          <th>Estado</th>
                          {puedeEditar && <th className="table-actions">Acciones</th>}
                        </tr>
                      </thead>
                      <tbody>
                        {bienes.map((b) => (
                          <tr key={b.id}>
                            <td><code>{b.codigo}</code></td>
                            <td>{b.categoriaNombre}</td>
                            <td>
                              <strong>{b.descripcion}</strong>
                              <div><small style={{ color: 'var(--muted)' }}>{b.ubicacion}</small></div>
                            </td>
                            <td>{b.cantidad}</td>
                            <td>${Number(b.valorTotal).toFixed(2)}</td>
                            <td>
                              <span className={`status-badge ${b.activo ? 'success' : 'danger'}`}>{b.estado}</span>
                            </td>
                            {puedeEditar && (
                              <td className="table-actions">
                                {b.activo && (
                                  <button
                                    type="button"
                                    className="button compact danger"
                                    onClick={() => {
                                      const motivo = window.prompt(`Motivo de baja para ${b.codigo} (mínimo 5 caracteres):`);
                                      if (!motivo) return;
                                      void run(() => apiClient.post(`/inventario/bienes/${b.id}/baja`, { motivoBaja: motivo }), 'Bien dado de baja.');
                                    }}
                                  >
                                    Dar de baja
                                  </button>
                                )}
                              </td>
                            )}
                          </tr>
                        ))}
                        {!bienes.length && (
                          <tr><td colSpan={puedeEditar ? 7 : 6}>No hay bienes registrados.</td></tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                ),
              },
              {
                id: 'categorias',
                label: `Categorías (${categorias.length})`,
                icon: 'pi-tags',
                content: (
                  <div className="form-grid">
                    <div className="card-header-bar" style={{ marginBottom: 0 }}>
                      <h2>Categorías de inventario</h2>
                      {puedeEditar && (
                        <button type="button" className="button compact primary" onClick={() => setModal('categoria')}>
                          <i className="pi pi-plus" aria-hidden="true" />
                          Nueva categoría
                        </button>
                      )}
                    </div>
                    <div className="crud-table-scroll">
                      <table className="admin-records">
                        <thead>
                          <tr>
                            <th>Código</th>
                            <th>Nombre</th>
                            <th>Descripción</th>
                            <th>Bienes activos</th>
                            <th>Estado</th>
                            {puedeEditar && <th className="table-actions">Acciones</th>}
                          </tr>
                        </thead>
                        <tbody>
                          {categorias.map((c) => (
                            <tr key={c.id}>
                              <td><code>{c.codigo}</code></td>
                              <td><strong>{c.nombre}</strong></td>
                              <td>{c.descripcion || '—'}</td>
                              <td>{c.bienesActivos}</td>
                              <td>
                                <span className={`status-badge ${c.activa ? 'success' : 'danger'}`}>
                                  {c.activa ? 'Activa' : 'Inactiva'}
                                </span>
                              </td>
                              {puedeEditar && (
                                <td className="table-actions">
                                  <button
                                    type="button"
                                    className="button compact danger"
                                    disabled={busy}
                                    onClick={() => void run(() => apiClient.delete(`/inventario/categorias/${c.id}`), 'Categoría eliminada.')}
                                  >
                                    Eliminar
                                  </button>
                                </td>
                              )}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ),
              },
              {
                id: 'mantenimientos',
                label: `Mantenimientos (${mantenimientos.length})`,
                icon: 'pi-wrench',
                content: (
                  <div className="form-grid">
                    <div className="card-header-bar" style={{ marginBottom: 0 }}>
                      <h2>Bitácora de mantenimientos</h2>
                      {puedeRegistrarMant && (
                        <button type="button" className="button compact primary" onClick={() => setModal('mantenimiento')}>
                          <i className="pi pi-plus" aria-hidden="true" />
                          Registrar mantenimiento
                        </button>
                      )}
                    </div>
                    <div className="crud-table-scroll">
                      <table className="admin-records">
                        <thead>
                          <tr>
                            <th>Fecha</th>
                            <th>Bien / Espacio común</th>
                            <th>Tipo</th>
                            <th>Responsable</th>
                            <th>Descripción</th>
                            <th>Costo</th>
                          </tr>
                        </thead>
                        <tbody>
                          {mantenimientos.map((m) => (
                            <tr key={m.id}>
                              <td>{m.fecha}</td>
                              <td><strong>{m.bienDescripcion || m.amenityNombre}</strong></td>
                              <td><span className="status-badge primary">{m.tipo}</span></td>
                              <td>{m.responsable}</td>
                              <td>{m.descripcion}</td>
                              <td>${Number(m.costo).toFixed(2)}</td>
                            </tr>
                          ))}
                          {!mantenimientos.length && (
                            <tr><td colSpan={6}>No hay mantenimientos registrados.</td></tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ),
              },
              {
                id: 'danos',
                label: `Daños por responsables (${danos.length})`,
                icon: 'pi-exclamation-triangle',
                content: (
                  <div className="form-grid">
                    <div className="card-header-bar" style={{ marginBottom: 0 }}>
                      <h2>Daños a bienes comunes cargados a viviendas</h2>
                      {puedeRegistrarMant && (
                        <button
                          type="button"
                          className="button compact danger"
                          onClick={() => {
                            setDanoForm((f) => ({ ...f, viviendaId: f.viviendaId || (viviendas[0]?.id ?? '') }));
                            setModal('dano');
                          }}
                        >
                          <i className="pi pi-plus" aria-hidden="true" />
                          Registrar daño
                        </button>
                      )}
                    </div>
                    <div className="crud-table-scroll">
                      <table className="admin-records">
                        <thead>
                          <tr>
                            <th>Fecha</th>
                            <th>Vivienda / Responsable</th>
                            <th>Bien / Espacio</th>
                            <th>Descripción / Evidencia</th>
                            <th>Costo</th>
                            <th>Estado cobro</th>
                          </tr>
                        </thead>
                        <tbody>
                          {danos.map((d) => (
                            <tr key={d.id}>
                              <td>{d.fecha}</td>
                              <td><code>{d.viviendaCodigo}</code> · {d.personaNombre}</td>
                              <td>{d.bienDescripcion || d.amenityNombre}</td>
                              <td>{d.descripcion} <small style={{ color: 'var(--muted)' }}>({d.evidencia})</small></td>
                              <td><strong>${Number(d.costo).toFixed(2)}</strong></td>
                              <td>
                                <span className={`status-badge ${d.cargoFinancieroId ? 'success' : 'warning'}`}>
                                  {d.cargoFinancieroId ? `Cargado (#${d.cargoFinancieroId})` : d.estado}
                                </span>
                              </td>
                            </tr>
                          ))}
                          {!danos.length && (
                            <tr><td colSpan={6}>No hay daños registrados.</td></tr>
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
                  <i className="pi pi-wrench" aria-hidden="true" />
                  {modal === 'categoria' && 'Nueva categoría de inventario'}
                  {modal === 'bien' && 'Nuevo bien de inventario'}
                  {modal === 'mantenimiento' && 'Registrar mantenimiento'}
                  {modal === 'dano' && 'Registrar daño a bien común'}
                </h2>
                <button type="button" className="button icon-button" onClick={() => setModal(null)} aria-label="Cerrar">
                  <i className="pi pi-times" aria-hidden="true" />
                </button>
              </div>

              {modal === 'categoria' && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void run(() => apiClient.post('/inventario/categorias', catForm), 'Categoría registrada.');
                  }}
                  className="form-grid-2"
                >
                  <label className="crud-field">
                    Código
                    <input required placeholder="Ej. BOMBAS, SEDE, ADMIN" value={catForm.codigo} onChange={(e) => setCatForm({ ...catForm, codigo: e.target.value })} />
                  </label>
                  <label className="crud-field">
                    Nombre
                    <input required value={catForm.nombre} onChange={(e) => setCatForm({ ...catForm, nombre: e.target.value })} />
                  </label>
                  <label className="crud-field form-grid-span-full">
                    Descripción
                    <input value={catForm.descripcion} onChange={(e) => setCatForm({ ...catForm, descripcion: e.target.value })} />
                  </label>
                  <div className="actions form-grid-span-full">
                    <button type="button" className="button" onClick={() => setModal(null)}>Cancelar</button>
                    <button type="submit" className="button primary" disabled={busy}>Guardar</button>
                  </div>
                </form>
              )}

              {modal === 'bien' && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void run(
                      () =>
                        apiClient.post('/inventario/bienes', {
                          ...bienForm,
                          categoriaId: Number(bienForm.categoriaId),
                          cantidad: Number(bienForm.cantidad),
                          valorUnitario: Number(bienForm.valorUnitario),
                        }),
                      'Bien registrado en inventario.',
                    );
                  }}
                  className="form-grid-2"
                >
                  <label className="crud-field">
                    Categoría
                    <select required value={bienForm.categoriaId} onChange={(e) => setBienForm({ ...bienForm, categoriaId: e.target.value })}>
                      <option value="">Seleccione categoría</option>
                      {categorias.filter((c) => c.activa).map((c) => (
                        <option key={c.id} value={c.id}>{c.codigo} · {c.nombre}</option>
                      ))}
                    </select>
                  </label>
                  <label className="crud-field">
                    Código del bien
                    <input required placeholder="Ej. INV-001" value={bienForm.codigo} onChange={(e) => setBienForm({ ...bienForm, codigo: e.target.value })} />
                  </label>
                  <label className="crud-field form-grid-span-full">
                    Descripción
                    <input required value={bienForm.descripcion} onChange={(e) => setBienForm({ ...bienForm, descripcion: e.target.value })} />
                  </label>
                  <label className="crud-field">
                    Cantidad
                    <input type="number" min={0} required value={bienForm.cantidad} onChange={(e) => setBienForm({ ...bienForm, cantidad: e.target.value })} />
                  </label>
                  <label className="crud-field">
                    Valor unitario ($)
                    <input type="number" min={0} step="0.01" required value={bienForm.valorUnitario} onChange={(e) => setBienForm({ ...bienForm, valorUnitario: e.target.value })} />
                  </label>
                  <label className="crud-field">
                    Estado
                    <select value={bienForm.estado} onChange={(e) => setBienForm({ ...bienForm, estado: e.target.value })}>
                      <option value="BUENO">Bueno</option>
                      <option value="REGULAR">Regular</option>
                      <option value="MALO">Malo</option>
                    </select>
                  </label>
                  <label className="crud-field">
                    Ubicación
                    <input required value={bienForm.ubicacion} onChange={(e) => setBienForm({ ...bienForm, ubicacion: e.target.value })} />
                  </label>
                  <div className="actions form-grid-span-full">
                    <button type="button" className="button" onClick={() => setModal(null)}>Cancelar</button>
                    <button type="submit" className="button primary" disabled={busy}>Guardar bien</button>
                  </div>
                </form>
              )}

              {modal === 'mantenimiento' && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void run(
                      () =>
                        apiClient.post('/mantenimientos', {
                          bienId: mantForm.bienId ? Number(mantForm.bienId) : null,
                          amenityId: mantForm.amenityId ? Number(mantForm.amenityId) : null,
                          tipo: mantForm.tipo,
                          fecha: mantForm.fecha,
                          responsable: mantForm.responsable,
                          costo: Number(mantForm.costo),
                          descripcion: mantForm.descripcion,
                          evidencia: mantForm.evidencia || null,
                        }),
                      'Mantenimiento registrado.',
                    );
                  }}
                  className="form-grid-2"
                >
                  <label className="crud-field">
                    Bien de inventario (o elija espacio)
                    <select value={mantForm.bienId} onChange={(e) => setMantForm({ ...mantForm, bienId: e.target.value })}>
                      <option value="">Ninguno</option>
                      {bienes.filter((b) => b.activo).map((b) => (
                        <option key={b.id} value={b.id}>{b.codigo} · {b.descripcion}</option>
                      ))}
                    </select>
                  </label>
                  <label className="crud-field">
                    Espacio común
                    <select value={mantForm.amenityId} onChange={(e) => setMantForm({ ...mantForm, amenityId: e.target.value })}>
                      <option value="">Ninguno</option>
                      {amenities.map((a) => (
                        <option key={a.id} value={a.id}>{a.name}</option>
                      ))}
                    </select>
                  </label>
                  <label className="crud-field">
                    Tipo
                    <select value={mantForm.tipo} onChange={(e) => setMantForm({ ...mantForm, tipo: e.target.value })}>
                      <option value="PREVENTIVO">Preventivo</option>
                      <option value="CORRECTIVO">Correctivo</option>
                    </select>
                  </label>
                  <label className="crud-field">
                    Fecha
                    <input type="date" required value={mantForm.fecha} onChange={(e) => setMantForm({ ...mantForm, fecha: e.target.value })} />
                  </label>
                  <label className="crud-field">
                    Responsable / Técnico
                    <input required value={mantForm.responsable} onChange={(e) => setMantForm({ ...mantForm, responsable: e.target.value })} />
                  </label>
                  <label className="crud-field">
                    Costo ($)
                    <input type="number" min={0} step="0.01" required value={mantForm.costo} onChange={(e) => setMantForm({ ...mantForm, costo: e.target.value })} />
                  </label>
                  <label className="crud-field form-grid-span-full">
                    Descripción del trabajo
                    <input required value={mantForm.descripcion} onChange={(e) => setMantForm({ ...mantForm, descripcion: e.target.value })} />
                  </label>
                  <div className="actions form-grid-span-full">
                    <button type="button" className="button" onClick={() => setModal(null)}>Cancelar</button>
                    <button type="submit" className="button primary" disabled={busy}>Registrar</button>
                  </div>
                </form>
              )}

              {modal === 'dano' && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const viv = viviendas.find((v) => v.id === danoForm.viviendaId);
                    if (!viv) return;
                    void run(
                      () =>
                        apiClient.post('/danos', {
                          bienId: danoForm.bienId ? Number(danoForm.bienId) : null,
                          amenityId: danoForm.amenityId ? Number(danoForm.amenityId) : null,
                          viviendaId: viv.id,
                          viviendaCodigo: viv.codigo,
                          personaNombre: danoForm.personaNombre,
                          fecha: danoForm.fecha,
                          descripcion: danoForm.descripcion,
                          costo: Number(danoForm.costo),
                          evidencia: danoForm.evidencia,
                        }),
                      'Daño registrado y cargado al estado de cuenta de la vivienda.',
                    );
                  }}
                  className="form-grid-2"
                >
                  <label className="crud-field">
                    Vivienda responsable
                    <select required value={danoForm.viviendaId} onChange={(e) => setDanoForm({ ...danoForm, viviendaId: e.target.value })}>
                      <option value="">Seleccione vivienda</option>
                      {viviendas.map((v) => (
                        <option key={v.id} value={v.id}>{v.codigo} · {v.ubicacion}</option>
                      ))}
                    </select>
                  </label>
                  <label className="crud-field">
                    Persona responsable
                    <input required value={danoForm.personaNombre} onChange={(e) => setDanoForm({ ...danoForm, personaNombre: e.target.value })} />
                  </label>
                  <label className="crud-field">
                    Bien afectado
                    <select value={danoForm.bienId} onChange={(e) => setDanoForm({ ...danoForm, bienId: e.target.value })}>
                      <option value="">Ninguno</option>
                      {bienes.filter((b) => b.activo).map((b) => (
                        <option key={b.id} value={b.id}>{b.codigo} · {b.descripcion}</option>
                      ))}
                    </select>
                  </label>
                  <label className="crud-field">
                    Espacio afectado
                    <select value={danoForm.amenityId} onChange={(e) => setDanoForm({ ...danoForm, amenityId: e.target.value })}>
                      <option value="">Ninguno</option>
                      {amenities.map((a) => (
                        <option key={a.id} value={a.id}>{a.name}</option>
                      ))}
                    </select>
                  </label>
                  <label className="crud-field">
                    Fecha
                    <input type="date" required value={danoForm.fecha} onChange={(e) => setDanoForm({ ...danoForm, fecha: e.target.value })} />
                  </label>
                  <label className="crud-field">
                    Costo de reparación ($)
                    <input type="number" min="0.01" step="0.01" required value={danoForm.costo} onChange={(e) => setDanoForm({ ...danoForm, costo: e.target.value })} />
                  </label>
                  <label className="crud-field">
                    Evidencia / Acta
                    <input required placeholder="Ej. Informe técnico / foto garita" value={danoForm.evidencia} onChange={(e) => setDanoForm({ ...danoForm, evidencia: e.target.value })} />
                  </label>
                  <label className="crud-field">
                    Descripción
                    <input required value={danoForm.descripcion} onChange={(e) => setDanoForm({ ...danoForm, descripcion: e.target.value })} />
                  </label>
                  <div className="actions form-grid-span-full">
                    <button type="button" className="button" onClick={() => setModal(null)}>Cancelar</button>
                    <button type="submit" className="button danger" disabled={busy}>Registrar y cargar</button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
