import { useCallback, useEffect, useRef, useState } from 'react';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { ConjuntoPlanMap } from '../components/ConjuntoPlanMap';
import type { SectorItem, ViviendaItem } from '../components/ConjuntoEstructuraPanel';

type EstadoApi = { saldoConocido: number | string; saldoCompleto: boolean };
type SaldoCacheEntry =
  | { estado: 'cargando' }
  | { estado: 'error' }
  | { estado: 'disponible'; saldo: number; completo: boolean };

export function ConjuntoDashboardView() {
  const { user } = useAuth();
  const [viviendas, setViviendas] = useState<ViviendaItem[]>([]);
  const [sectores, setSectores] = useState<SectorItem[]>([]);
  const [saldosCache, setSaldosCache] = useState<Record<string, SaldoCacheEntry>>({});
  const inFlightRef = useRef<Set<string>>(new Set());
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const puedeVerSaldo =
    user?.roles.some((r) => ['ADMIN', 'PRESIDENTE', 'TESORERO', 'RESIDENTE', 'CLIENTE'].includes(r)) ?? false;

  useEffect(() => {
    let vigente = true;
    setCargando(true);
    setError('');
    setSaldosCache({});
    inFlightRef.current.clear();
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

  const handleHoverVivienda = useCallback(
    (viviendaId: string | null) => {
      if (!viviendaId || !puedeVerSaldo) return;
      if (saldosCache[viviendaId] || inFlightRef.current.has(viviendaId)) return;

      inFlightRef.current.add(viviendaId);
      setSaldosCache((prev) => ({ ...prev, [viviendaId]: { estado: 'cargando' } }));

      apiClient
        .get<EstadoApi>(`/sprint2/cartera/${viviendaId}/resumen`)
        .then(({ data }) => {
          const value = Number(data.saldoConocido);
          if (
            data.saldoConocido == null ||
            typeof data.saldoCompleto !== 'boolean' ||
            !Number.isFinite(value) ||
            value < 0
          ) {
            setSaldosCache((prev) => ({ ...prev, [viviendaId]: { estado: 'error' } }));
          } else {
            setSaldosCache((prev) => ({
              ...prev,
              [viviendaId]: { estado: 'disponible', saldo: value, completo: data.saldoCompleto },
            }));
          }
        })
        .catch(() => {
          setSaldosCache((prev) => ({ ...prev, [viviendaId]: { estado: 'error' } }));
        })
        .finally(() => {
          inFlightRef.current.delete(viviendaId);
        });
    },
    [puedeVerSaldo, saldosCache],
  );

  const renderSaldoHover = useCallback(
    (v: ViviendaItem) => {
      if (!puedeVerSaldo) return null;
      const entry = saldosCache[v.id];
      if (!entry) return null;

      const tone =
        entry.estado === 'disponible'
          ? entry.saldo === 0 && entry.completo
            ? 'success'
            : 'warning'
          : 'info';

      return (
        <div
          role="status"
          className={`alert-banner ${tone}`}
          style={{ marginTop: '.6rem', marginBottom: 0, padding: '.45rem .6rem', fontSize: '.78rem' }}
        >
          <i
            className={`pi ${
              entry.estado === 'disponible' && entry.saldo === 0 && entry.completo ? 'pi-check-circle' : 'pi-wallet'
            }`}
            aria-hidden="true"
          />
          <span className="alert-body">
            {entry.estado === 'cargando'
              ? 'Consultando saldo…'
              : entry.estado === 'error'
                ? 'Saldo no disponible.'
                : entry.saldo === 0
                  ? entry.completo
                    ? 'Al día'
                    : 'Saldo total no verificable.'
                  : `${entry.completo ? 'Saldo pendiente' : 'Deuda conocida'}: $${entry.saldo.toFixed(2)}`}
          </span>
        </div>
      );
    },
    [puedeVerSaldo, saldosCache],
  );

  return (
    <div className="map-viewport-page">
      <header className="protected-card page-header map-viewport-header">
        <div className="page-header-title">
          <span className="page-header-icon" aria-hidden="true">
            <i className="pi pi-map" />
          </span>
          <div>
            <h1>Mapa del conjunto</h1>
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
        <div className="alert-banner danger" role="alert" style={{ marginBottom: 0 }}>
          <i className="pi pi-exclamation-triangle" aria-hidden="true" />
          <span className="alert-body">{error}</span>
          <button type="button" className="button compact danger" onClick={() => window.location.reload()}>
            <i className="pi pi-refresh" aria-hidden="true" />
            Reintentar
          </button>
        </div>
      )}

      {cargando ? (
        <section className="protected-card loading-state map-viewport-card">
          <div className="isoj-spinner" role="status" aria-label="Cargando mapa" />
          <span>Cargando mapa…</span>
        </section>
      ) : !error && viviendas.length === 0 && sectores.length === 0 ? (
        <section className="protected-card empty-state map-viewport-card">
          <i className="pi pi-map" aria-hidden="true" />
          <span>No hay viviendas disponibles para mostrar.</span>
        </section>
      ) : (
        <section className="protected-card map-viewport-card">
          <ConjuntoPlanMap
            sectores={sectores}
            viviendas={viviendas}
            onHoverVivienda={handleHoverVivienda}
            renderViviendaExtra={renderSaldoHover}
          />
        </section>
      )}
    </div>
  );
}
