import React, { useEffect, useState } from 'react';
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

export const ResidentView: React.FC = () => {
  const { user } = useAuth();
  const [viviendas, setViviendas] = useState<Vivienda[]>([]);
  const [ocupaciones, setOcupaciones] = useState<Ocupacion[]>([]);
  const [vehiculos, setVehiculos] = useState<Vehiculo[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    setViviendas([]);
    setOcupaciones([]);
    setVehiculos([]);
    Promise.all([
      apiClient.get<Vivienda[]>('/catastro/viviendas?solo_mios=true'),
      apiClient.get<Ocupacion[]>('/catastro/ocupaciones?solo_mios=true'),
      apiClient.get<Vehiculo[]>('/catastro/vehiculos?solo_mios=true'),
    ])
      .then(([v, o, c]) => {
        if (active) {
          setViviendas(v.data);
          setOcupaciones(o.data);
          setVehiculos(c.data);
        }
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
                              <strong>{o.vivienda_codigo}</strong> · {o.fecha_inicio} — {o.fecha_fin || 'vigente'}
                            </span>
                            <span className="status-badge primary">{o.tipo}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p>No hay ocupaciones registradas.</p>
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
                        {vehiculos.map((v) => (
                          <li key={v.id}>
                            <span>
                              <code>{v.placa}</code> · <strong>{v.marca}</strong> ({v.color}) · {v.vivienda_codigo}{' '}
                              {v.fecha_fin ? `· hasta ${v.fecha_fin}` : ''}
                            </span>
                            <span className={`status-badge ${v.fecha_fin ? '' : 'success'}`}>
                              {v.fecha_fin ? 'Finalizado' : 'Vigente'}
                            </span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p>No hay vehículos registrados.</p>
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
