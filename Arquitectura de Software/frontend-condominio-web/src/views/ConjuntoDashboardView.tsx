import { useEffect, useState } from 'react';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { ConjuntoPlanMap } from '../components/ConjuntoPlanMap';
import type { SectorItem, ViviendaItem } from '../components/ConjuntoEstructuraPanel';

type Estado = { saldoConocido: number | string; saldoCompleto: boolean };

export function ConjuntoDashboardView() {
  const { user } = useAuth();
  const [viviendas, setViviendas] = useState<ViviendaItem[]>([]);
  const [sectores, setSectores] = useState<SectorItem[]>([]);
  const [seleccion, setSeleccion] = useState<string | null>(null);
  const [saldo, setSaldo] = useState<number | null>(null);
  const [saldoCompleto, setSaldoCompleto] = useState(false);
  const [saldoEstado, setSaldoEstado] = useState<'inicial' | 'cargando' | 'disponible' | 'error'>('inicial');
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const puedeVerSaldo =
    user?.roles.some((r) => ['ADMIN', 'PRESIDENTE', 'TESORERO', 'RESIDENTE', 'CLIENTE'].includes(r)) ?? false;

  useEffect(() => {
    let vigente = true;
    setCargando(true);
    setError('');
    setSeleccion(null);
    setSaldo(null);
    setSaldoEstado('inicial');
    Promise.all([
      apiClient.get<ViviendaItem[]>('/catastro/viviendas'),
      apiClient.get<SectorItem[]>('/catastro/sectores'),
    ])
      .then(([v, s]) => {
        if (vigente) {
          setViviendas(v.data);
          setSectores(s.data);
        }
      })
      .catch(() => {
        if (vigente) {
          setViviendas([]);
          setSectores([]);
          setError('No se pudo cargar el mapa. Intente nuevamente.');
        }
      })
      .finally(() => {
        if (vigente) setCargando(false);
      });
    return () => {
      vigente = false;
    };
  }, [user?.activeConjunto?.id]);

  useEffect(() => {
    let vigente = true;
    setSaldo(null);
    if (!seleccion || !puedeVerSaldo) {
      setSaldoEstado('inicial');
      return;
    }
    setSaldoEstado('cargando');
    apiClient
      .get<Estado>(`/sprint2/cartera/${seleccion}/resumen`)
      .then(({ data }) => {
        const value = Number(data.saldoConocido);
        if (vigente) {
          if (
            data.saldoConocido == null ||
            typeof data.saldoCompleto !== 'boolean' ||
            !Number.isFinite(value) ||
            value < 0
          ) {
            setSaldoEstado('error');
          } else {
            setSaldo(value);
            setSaldoCompleto(data.saldoCompleto);
            setSaldoEstado('disponible');
          }
        }
      })
      .catch(() => {
        if (vigente) setSaldoEstado('error');
      });
    return () => {
      vigente = false;
    };
  }, [seleccion, puedeVerSaldo, user?.activeConjunto?.id]);

  const vivienda = viviendas.find((v) => v.id === seleccion);

  const rutaSector = (sectorId: string | null) => {
    if (!sectorId) return 'Sin sector asignado';
    const partes: string[] = [];
    let actual = sectores.find((s) => s.id === sectorId);
    const visitados = new Set<string>();
    while (actual && !visitados.has(actual.id)) {
      visitados.add(actual.id);
      partes.unshift(`${actual.codigo} (${actual.nombre})`);
      actual = actual.padre_id ? sectores.find((s) => s.id === actual!.padre_id) : undefined;
    }
    return partes.length ? partes.join(' / ') : 'Sin sector asignado';
  };

  return (
    <div className="page-stack">
      <header className="protected-card page-header">
        <div className="page-header-title">
          <span className="page-header-icon" aria-hidden="true">
            <i className="pi pi-map" />
          </span>
          <div>
            <h1>Mapa del conjunto</h1>
            <p>
              {user?.activeConjunto?.nombre} · Vista jerárquica esquemática (Etapa → Manzana → Casas / Bloques → Pisos).
            </p>
          </div>
        </div>
        <div className="toolbar-actions">
          <span className="status-badge primary">
            <i className="pi pi-home" aria-hidden="true" />
            {viviendas.length} viviendas
          </span>
          <span className="status-badge">
            <i className="pi pi-th-large" aria-hidden="true" />
            {sectores.length} sectores
          </span>
        </div>
      </header>

      {error && (
        <div className="alert-banner danger" role="alert">
          <i className="pi pi-exclamation-triangle" aria-hidden="true" />
          <span className="alert-body">{error}</span>
          <button type="button" className="button compact danger" onClick={() => window.location.reload()}>
            <i className="pi pi-refresh" aria-hidden="true" />
            Reintentar
          </button>
        </div>
      )}

      {cargando ? (
        <section className="protected-card loading-state">
          <div className="isoj-spinner" role="status" aria-label="Cargando mapa" />
          <span>Cargando mapa…</span>
        </section>
      ) : !error && viviendas.length === 0 && sectores.length === 0 ? (
        <section className="protected-card empty-state">
          <i className="pi pi-map" aria-hidden="true" />
          <span>No hay viviendas disponibles para mostrar.</span>
        </section>
      ) : (
        <div className="plan-split">
          <section className="protected-card">
            <ConjuntoPlanMap
              conjuntoNombre={user?.activeConjunto?.nombre}
              sectores={sectores}
              viviendas={viviendas}
              selectedId={seleccion}
              onSelect={(id) => {
                if (seleccion !== id) {
                  setSaldo(null);
                  setSaldoEstado('cargando');
                  setSeleccion(id);
                }
              }}
            />
          </section>

          <section className="protected-card">
            <div className="card-header-bar">
              <h2>
                <i className="pi pi-info-circle" style={{ color: 'var(--primary)' }} aria-hidden="true" />
                Detalle de vivienda
              </h2>
            </div>
            {vivienda ? (
              <>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '.5rem',
                    marginBottom: '.75rem',
                  }}
                >
                  <h3 style={{ margin: 0 }}>
                    {vivienda.tipo === 'CASA' ? 'Casa' : 'Departamento'} {vivienda.codigo}
                  </h3>
                  <span className={`status-badge ${vivienda.activa ? 'success' : 'danger'}`}>
                    {vivienda.activa ? 'Activa' : 'Inactiva'}
                  </span>
                </div>
                <dl className="profile-details">
                  <div>
                    <dt>Ruta jerárquica</dt>
                    <dd>{rutaSector(vivienda.sector_id)}</dd>
                  </div>
                  <div>
                    <dt>Ubicación</dt>
                    <dd>{vivienda.ubicacion}</dd>
                  </div>
                  <div>
                    <dt>Área</dt>
                    <dd>{vivienda.area_m2} m²</dd>
                  </div>
                  <div>
                    <dt>Estado</dt>
                    <dd>{vivienda.activa ? 'Activa' : 'Inactiva'}</dd>
                  </div>
                </dl>
                {puedeVerSaldo && (
                  <div
                    role="status"
                    className={`alert-banner ${
                      saldoEstado === 'disponible'
                        ? saldo === 0 && saldoCompleto
                          ? 'success'
                          : 'warning'
                        : 'info'
                    }`}
                    style={{ marginTop: '.85rem', marginBottom: 0 }}
                  >
                    <i
                      className={`pi ${
                        saldoEstado === 'disponible' && saldo === 0 && saldoCompleto
                          ? 'pi-check-circle'
                          : 'pi-wallet'
                      }`}
                      aria-hidden="true"
                    />
                    <span className="alert-body">
                      {saldoEstado === 'cargando'
                        ? 'Consultando saldo…'
                        : saldoEstado === 'error'
                          ? 'Saldo no disponible; no se puede verificar si está al día.'
                          : saldoEstado === 'disponible'
                            ? saldo === 0
                              ? saldoCompleto
                                ? 'Al día'
                                : 'Saldo total no disponible; hay obligaciones sin identificar.'
                              : `${saldoCompleto ? 'Saldo pendiente' : 'Deuda conocida'}: $${saldo?.toFixed(2)}${saldoCompleto ? '' : ' · Saldo total no verificable.'}`
                            : ''}
                    </span>
                  </div>
                )}
              </>
            ) : (
              <div className="empty-state" style={{ padding: '1.5rem .5rem' }}>
                <i className="pi pi-map-marker" aria-hidden="true" />
                <span>Seleccione una vivienda para consultar su información.</span>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
