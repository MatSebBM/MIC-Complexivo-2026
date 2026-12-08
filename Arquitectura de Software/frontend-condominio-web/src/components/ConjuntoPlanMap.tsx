import React from 'react';
import type { SectorItem, ViviendaItem } from './ConjuntoEstructuraPanel';

interface Props {
  conjuntoNombre?: string;
  sectores: SectorItem[];
  viviendas: ViviendaItem[];
  selectedId: string | null;
  onSelect: (viviendaId: string) => void;
}

export const ConjuntoPlanMap: React.FC<Props> = ({
  conjuntoNombre,
  sectores,
  viviendas,
  selectedId,
  onSelect,
}) => {
  const etapas = sectores.filter((s) => s.tipo === 'ETAPA');
  const manzanas = sectores.filter((s) => s.tipo === 'MANZANA');
  const bloques = sectores.filter((s) => s.tipo === 'BLOQUE');
  const pisos = sectores.filter((s) => s.tipo === 'PISO');

  const renderUnitButton = (v: ViviendaItem) => (
    <button
      key={v.id}
      type="button"
      className="plan-parcel-button"
      data-inactive={!v.activa || undefined}
      aria-pressed={selectedId === v.id}
      onClick={() => onSelect(v.id)}
    >
      <i className={`pi ${v.tipo === 'CASA' ? 'pi-home' : 'pi-building'}`} aria-hidden="true" />
      <span>
        <small>{v.tipo === 'CASA' ? 'Casa' : 'Depto.'}</small>
        <strong>{v.codigo}</strong>
      </span>
    </button>
  );

  const renderManzana = (mzn: SectorItem) => {
    const casas = viviendas.filter((v) => v.sector_id === mzn.id);
    const blqs = bloques.filter((b) => b.padre_id === mzn.id);

    return (
      <section key={mzn.id} className="plan-parcel plan-manzanas">
        <h4 className="plan-sector-title">
          <i className="pi pi-th-large" aria-hidden="true" />
          <span>
            {mzn.codigo} · {mzn.nombre}
          </span>
        </h4>

        {casas.length > 0 && <div className="plan-units-grid">{casas.map(renderUnitButton)}</div>}

        {blqs.length > 0 && (
          <div className="form-grid" style={{ gap: '.5rem' }}>
            {blqs.map((blq) => {
              const pisosBlq = pisos
                .filter((p) => p.padre_id === blq.id)
                .sort((a, b) => (a.numero_nivel ?? 0) - (b.numero_nivel ?? 0));
              const unidadesDirectas = viviendas.filter((v) => v.sector_id === blq.id);
              return (
                <div key={blq.id} className="plan-parcel" style={{ padding: '.5rem' }}>
                  <div className="plan-sector-title" style={{ marginBottom: '.4rem' }}>
                    <i className="pi pi-building" aria-hidden="true" />
                    <span>
                      {blq.codigo} · {blq.nombre}
                    </span>
                  </div>
                  {pisosBlq.length > 0 ? (
                    <div className="form-grid" style={{ gap: '.35rem' }}>
                      {pisosBlq.map((piso) => {
                        const deps = viviendas.filter((v) => v.sector_id === piso.id);
                        return (
                          <div key={piso.id} className="sub-panel" style={{ padding: '.45rem' }}>
                            <div style={{ fontSize: '.78rem', fontWeight: 700, marginBottom: '.35rem', color: 'var(--muted)' }}>
                              <i className="pi pi-bars" style={{ marginInlineEnd: '.3rem' }} aria-hidden="true" />
                              {piso.codigo} · {piso.nombre}
                              {piso.numero_nivel != null ? ` (Nivel ${piso.numero_nivel})` : ''}
                            </div>
                            {deps.length > 0 ? (
                              <div className="plan-units-grid">{deps.map(renderUnitButton)}</div>
                            ) : (
                              <small style={{ color: 'var(--muted)' }}>Sin departamentos</small>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  ) : unidadesDirectas.length > 0 ? (
                    <div className="plan-units-grid">{unidadesDirectas.map(renderUnitButton)}</div>
                  ) : (
                    <small style={{ color: 'var(--muted)' }}>Sin pisos registrados</small>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {casas.length === 0 && blqs.length === 0 && (
          <small style={{ color: 'var(--muted)' }}>Manzana vacía (sin casas ni bloques)</small>
        )}
      </section>
    );
  };

  const orphanManzanas = manzanas.filter((m) => !etapas.some((e) => e.id === m.padre_id));
  const sinSector = viviendas.filter((v) => !sectores.some((s) => s.id === v.sector_id));

  return (
    <div className="plan-map" aria-label="Plano esquemático del conjunto">
      <div className="plan-map-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: '.5rem' }}>
          <i className="pi pi-map" style={{ color: 'var(--primary)' }} aria-hidden="true" />
          <strong>{conjuntoNombre || 'Conjunto habitacional'}</strong>
        </div>
        <small style={{ color: 'var(--muted)' }}>Plano esquemático · Etapa → Manzana → Casas / Bloques → Pisos</small>
      </div>

      <div className="form-grid" style={{ gap: '.75rem' }}>
        {etapas.map((etapa) => {
          const mzns = manzanas.filter((m) => m.padre_id === etapa.id);
          return (
            <section
              key={etapa.id}
              className="plan-parcel"
              style={{
                padding: '.65rem',
                background: 'var(--highlight)',
                borderStyle: 'dashed',
              }}
            >
              <h3 className="plan-sector-title">
                <i className="pi pi-flag" aria-hidden="true" />
                <span>
                  {etapa.codigo} · {etapa.nombre}
                </span>
              </h3>
              {mzns.length > 0 ? (
                <div className="plan-grid">{mzns.map(renderManzana)}</div>
              ) : (
                <small style={{ color: 'var(--muted)' }}>Sin manzanas registradas en esta etapa.</small>
              )}
            </section>
          );
        })}

        {orphanManzanas.length > 0 && <div className="plan-grid">{orphanManzanas.map(renderManzana)}</div>}

        {sinSector.length > 0 && (
          <section className="plan-parcel plan-manzanas">
            <h4 className="plan-sector-title">
              <i className="pi pi-question-circle" aria-hidden="true" />
              Sin sector asignado
            </h4>
            <div className="plan-units-grid">{sinSector.map(renderUnitButton)}</div>
          </section>
        )}
      </div>
    </div>
  );
};
