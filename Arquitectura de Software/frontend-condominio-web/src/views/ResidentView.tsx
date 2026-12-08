import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { SectionTabs } from '../components/SectionTabs';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { moduleAccess } from '../config/moduleAccess';

type Vivienda = {
  id: string;
  codigo: string;
  ubicacion: string;
  tipo: string;
  area_m2: string;
  alicuota_pct: string;
  activa: boolean;
};
type Ocupacion = {
  id: string;
  vivienda_codigo: string;
  tipo: string;
  fecha_inicio: string;
  fecha_fin: string | null;
};
type Vehiculo = {
  id: string;
  placa: string;
  marca: string;
  color: string;
  tipo: string;
  fecha_fin: string | null;
  vivienda_codigo: string;
};
type Obligacion = {
  id: number;
  period: string;
  type: string;
  due_date: string;
  total_amount: number;
  pagado: number;
  saldo: number;
  status: string;
};
type EstadoCuenta = {
  viviendaId: string;
  saldo: number;
  obligaciones: Obligacion[];
};

export const ResidentView: React.FC = () => {
  const { user } = useAuth();
  const [viviendas, setViviendas] = useState<Vivienda[]>([]);
  const [ocupaciones, setOcupaciones] = useState<Ocupacion[]>([]);
  const [vehiculos, setVehiculos] = useState<Vehiculo[]>([]);
  const [estados, setEstados] = useState<Record<string, EstadoCuenta>>({});
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    setViviendas([]);
    setOcupaciones([]);
    setVehiculos([]);
    setEstados({});
    Promise.all([
      apiClient.get<Vivienda[]>('/catastro/viviendas?solo_mios=true'),
      apiClient.get<Ocupacion[]>('/catastro/ocupaciones?solo_mios=true'),
      apiClient.get<Vehiculo[]>('/catastro/vehiculos?solo_mios=true'),
    ])
      .then(async ([v, o, c]) => {
        if (!active) return;
        setViviendas(v.data);
        setOcupaciones(o.data);
        setVehiculos(c.data);
        const map: Record<string, EstadoCuenta> = {};
        await Promise.all(
          v.data.map(async (home) => {
            try {
              const { data } = await apiClient.get<EstadoCuenta>(`/sprint2/cartera/${home.id}/conocidas`);
              map[home.id] = data;
            } catch {
              // ignore individual statement errors
            }
          }),
        );
        if (active) setEstados(map);
      })
      .catch(() => {
        if (active) setError('No fue posible consultar sus datos.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user?.activeConjunto?.id]);

  const saldoTotal = Object.values(estados).reduce((acc, e) => acc + Number(e.saldo || 0), 0);

  return (
    <div className="page-stack">
      <header className="protected-card page-header">
        <div className="page-header-title">
          <span className="page-header-icon" aria-hidden="true">
            <i className="pi pi-home" />
          </span>
          <div>
            <h1>Mi residencia</h1>
            <p>
              Conjunto: <strong>{user?.activeConjunto?.nombre}</strong>
            </p>
          </div>
        </div>
        <div className="toolbar-actions">
          <Link to="/areas-comunes" className="button primary session-button">
            <i className="pi pi-calendar" aria-hidden="true" />
            Reservar espacio
          </Link>
          <Link to="/multas" className="button session-button">
            <i className="pi pi-exclamation-circle" aria-hidden="true" />
            Mis multas
          </Link>
          <Link to="/sugerencias" className="button session-button">
            <i className="pi pi-comments" aria-hidden="true" />
            Sugerencias / Quejas
          </Link>
        </div>
      </header>

      <dl className="dashboard-stats">
        <div className="protected-card dashboard-stat">
          <span className="dashboard-stat-icon" aria-hidden="true">
            <i className="pi pi-home" />
          </span>
          <dt>Mis viviendas</dt>
          <dd>{viviendas.length}</dd>
        </div>
        <div className="protected-card dashboard-stat">
          <span className={`dashboard-stat-icon ${saldoTotal === 0 ? 'success' : ''}`} aria-hidden="true">
            <i className="pi pi-wallet" />
          </span>
          <dt>Saldo pendiente</dt>
          <dd>${saldoTotal.toFixed(2)}</dd>
        </div>
        <div className="protected-card dashboard-stat">
          <span className="dashboard-stat-icon success" aria-hidden="true">
            <i className="pi pi-id-card" />
          </span>
          <dt>Mis ocupaciones</dt>
          <dd>{ocupaciones.length}</dd>
        </div>
        <div className="protected-card dashboard-stat">
          <span className="dashboard-stat-icon" aria-hidden="true">
            <i className="pi pi-car" />
          </span>
          <dt>Mis vehículos</dt>
          <dd>{vehiculos.length}</dd>
        </div>
      </dl>

      {error && (
        <div role="alert" className="alert-banner danger">
          <i className="pi pi-exclamation-triangle" aria-hidden="true" />
          <span className="alert-body">{error}</span>
        </div>
      )}

      {loading ? (
        <section className="protected-card loading-state">
          <div className="isoj-spinner" role="status" />
          <span>Cargando…</span>
        </section>
      ) : (
        <section className="protected-card">
          <SectionTabs
            sections={[
              {
                id: 'homes',
                label: 'Viviendas',
                icon: 'pi-home',
                allowedRoles: moduleAccess.resident.tabs.homes,
                content: (
                  <section>
                    <h2>Mis viviendas</h2>
                    {viviendas.length ? (
                      <ul className="protected-modules">
                        {viviendas.map((v) => (
                          <li key={v.id}>
                            <span>
                              <strong>{v.codigo}</strong> · {v.ubicacion} · {v.area_m2} m²
                            </span>
                            <span className="toolbar-actions">
                              <span className="status-badge primary">{v.tipo}</span>
                              <span className={`status-badge ${v.activa ? 'success' : 'danger'}`}>
                                {v.activa ? 'Activa' : 'Inactiva'}
                              </span>
                            </span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p>No hay viviendas vinculadas a su cuenta en este conjunto.</p>
                    )}
                  </section>
                ),
              },
              {
                id: 'statement',
                label: 'Estado de cuenta',
                icon: 'pi-wallet',
                allowedRoles: moduleAccess.resident.tabs.statement,
                content: (
                  <section className="form-grid">
                    <h2>Estado de cuenta por vivienda</h2>
                    {viviendas.map((v) => {
                      const st = estados[v.id];
                      return (
                        <div key={v.id} className="sub-panel">
                          <div className="card-header-bar" style={{ marginBottom: '.5rem' }}>
                            <strong>{v.codigo} · {v.ubicacion}</strong>
                            <span className={`status-badge ${(st?.saldo ?? 0) === 0 ? 'success' : 'warning'}`}>
                              Saldo: ${Number(st?.saldo ?? 0).toFixed(2)}
                            </span>
                          </div>
                          {st?.obligaciones?.length ? (
                            <div className="crud-table-scroll">
                              <table className="admin-records">
                                <thead>
                                  <tr>
                                    <th>Período</th>
                                    <th>Concepto</th>
                                    <th>Vencimiento</th>
                                    <th>Total</th>
                                    <th>Pagado</th>
                                    <th>Saldo</th>
                                    <th>Estado</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {st.obligaciones.map((ob) => (
                                    <tr key={ob.id}>
                                      <td>{ob.period}</td>
                                      <td>{ob.type}</td>
                                      <td>{ob.due_date}</td>
                                      <td>${Number(ob.total_amount).toFixed(2)}</td>
                                      <td>${Number(ob.pagado).toFixed(2)}</td>
                                      <td><strong>${Number(ob.saldo).toFixed(2)}</strong></td>
                                      <td>
                                        <span className={`status-badge ${ob.status === 'PAGADO' || ob.status === 'ANULADO' ? 'success' : 'warning'}`}>
                                          {ob.status}
                                        </span>
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          ) : (
                            <p style={{ margin: 0 }}>Sin obligaciones registradas.</p>
                          )}
                        </div>
                      );
                    })}
                    {!viviendas.length && <p>No hay viviendas vinculadas.</p>}
                  </section>
                ),
              },
              {
                id: 'occupancies',
                label: 'Ocupaciones',
                icon: 'pi-id-card',
                allowedRoles: moduleAccess.resident.tabs.occupancies,
                content: (
                  <section>
                    <h2>Mis ocupaciones</h2>
                    {ocupaciones.length ? (
                      <ul className="protected-modules">
                        {ocupaciones.map((o) => (
                          <li key={o.id}>
                            <span>
                              <strong>{o.vivienda_codigo}</strong> · {o.tipo} · desde {o.fecha_inicio}
                              {o.fecha_fin ? ` hasta ${o.fecha_fin}` : ''}
                            </span>
                            <span className={`status-badge ${o.fecha_fin ? 'warning' : 'success'}`}>
                              {o.fecha_fin ? 'Finalizada' : 'Vigente'}
                            </span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p>No registra ocupaciones en este conjunto.</p>
                    )}
                  </section>
                ),
              },
              {
                id: 'vehicles',
                label: 'Vehículos',
                icon: 'pi-car',
                allowedRoles: moduleAccess.resident.tabs.vehicles,
                content: (
                  <section>
                    <h2>Mis vehículos</h2>
                    {vehiculos.length ? (
                      <ul className="protected-modules">
                        {vehiculos.map((c) => (
                          <li key={c.id}>
                            <span>
                              <strong>{c.placa}</strong> · {c.marca} · {c.color} · {c.tipo} ({c.vivienda_codigo})
                            </span>
                            <span className={`status-badge ${c.fecha_fin ? 'danger' : 'success'}`}>
                              {c.fecha_fin ? `Baja ${c.fecha_fin}` : 'Activo'}
                            </span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p>No registra vehículos en este conjunto.</p>
                    )}
                  </section>
                ),
              },
            ]}
          />
        </section>
      )}
    </div>
  );
};
