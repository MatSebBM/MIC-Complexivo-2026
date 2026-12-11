import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { SectorItem, ViviendaItem } from './ConjuntoEstructuraPanel';

interface Props {
  sectores: SectorItem[];
  viviendas: ViviendaItem[];
  selectedId?: string | null;
  onSelect?: (viviendaId: string) => void;
  onHoverVivienda?: (viviendaId: string | null) => void;
  renderViviendaExtra?: (vivienda: ViviendaItem) => React.ReactNode;
}

type HoverTarget =
  | { kind: 'vivienda'; vivienda: ViviendaItem; rect: DOMRect }
  | { kind: 'sector'; sector: SectorItem; rect: DOMRect };

const POPOVER_WIDTH = 312;
const POPOVER_ESTIMATED_HEIGHT = 295;
const VIEWPORT_MARGIN = 12;

function computePopoverStyle(rect: DOMRect): React.CSSProperties {
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;

  let left = rect.right + 12;
  if (left + POPOVER_WIDTH > vw - VIEWPORT_MARGIN) {
    left = rect.left - POPOVER_WIDTH - 12;
  }
  if (left < VIEWPORT_MARGIN) {
    left = Math.max(VIEWPORT_MARGIN, Math.min(rect.left, vw - POPOVER_WIDTH - VIEWPORT_MARGIN));
  }

  let top = rect.top - 6;
  if (top + POPOVER_ESTIMATED_HEIGHT > vh - VIEWPORT_MARGIN) {
    top = vh - POPOVER_ESTIMATED_HEIGHT - VIEWPORT_MARGIN;
  }
  if (top < VIEWPORT_MARGIN) {
    top = VIEWPORT_MARGIN;
  }

  return { top, left };
}

export const ConjuntoPlanMap: React.FC<Props> = ({
  sectores,
  viviendas,
  selectedId = null,
  onSelect,
  onHoverVivienda,
  renderViviendaExtra,
}) => {
  const [hovered, setHovered] = useState<HoverTarget | null>(null);
  const [fitScale, setFitScale] = useState(1);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLDivElement | null>(null);

  const etapas = useMemo(() => sectores.filter((s) => s.tipo === 'ETAPA'), [sectores]);
  const manzanas = useMemo(() => sectores.filter((s) => s.tipo === 'MANZANA'), [sectores]);
  const bloques = useMemo(() => sectores.filter((s) => s.tipo === 'BLOQUE'), [sectores]);
  const pisos = useMemo(() => sectores.filter((s) => s.tipo === 'PISO'), [sectores]);

  useLayoutEffect(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    if (!stage || !canvas) return;

    const recalc = () => {
      const availW = stage.clientWidth;
      const availH = stage.clientHeight;
      if (!availW || !availH) return;

      const contentW = canvas.scrollWidth;
      const contentH = canvas.scrollHeight;
      if (!contentW || !contentH) return;

      const nextScale = Math.min(1, availW / contentW, availH / contentH);
      setFitScale((prev) => (Math.abs(prev - nextScale) > 0.005 ? nextScale : prev));
    };

    recalc();
    const ro = new ResizeObserver(recalc);
    ro.observe(stage);
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [sectores, viviendas]);

  const rutaSector = (sectorId: string | null): string => {
    if (!sectorId) return 'Sin sector asignado';
    const partes: string[] = [];
    let actual = sectores.find((s) => s.id === sectorId);
    const visitados = new Set<string>();
    while (actual && !visitados.has(actual.id)) {
      visitados.add(actual.id);
      partes.unshift(`${actual.codigo} · ${actual.nombre}`);
      actual = actual.padre_id ? sectores.find((s) => s.id === actual!.padre_id) : undefined;
    }
    return partes.length ? partes.join(' › ') : 'Sin sector asignado';
  };

  const getDescendantSectorIds = (rootId: string): Set<string> => {
    const ids = new Set<string>([rootId]);
    let added = true;
    while (added) {
      added = false;
      for (const s of sectores) {
        if (s.padre_id && ids.has(s.padre_id) && !ids.has(s.id)) {
          ids.add(s.id);
          added = true;
        }
      }
    }
    return ids;
  };

  const activateViviendaHover = (v: ViviendaItem, el: HTMLElement) => {
    setHovered({ kind: 'vivienda', vivienda: v, rect: el.getBoundingClientRect() });
    onHoverVivienda?.(v.id);
  };

  const activateSectorHover = (sector: SectorItem, el: HTMLElement) => {
    setHovered({ kind: 'sector', sector, rect: el.getBoundingClientRect() });
    onHoverVivienda?.(null);
  };

  const clearHover = () => {
    setHovered(null);
    onHoverVivienda?.(null);
  };

  const renderUnitButton = (v: ViviendaItem, parentPiso?: SectorItem) => (
    <button
      key={v.id}
      type="button"
      className="plan-parcel-button"
      data-inactive={!v.activa || undefined}
      aria-pressed={selectedId ? selectedId === v.id : undefined}
      onClick={() => onSelect?.(v.id)}
      onMouseEnter={(e) => {
        e.stopPropagation();
        activateViviendaHover(v, e.currentTarget);
      }}
      onFocus={(e) => {
        e.stopPropagation();
        activateViviendaHover(v, e.currentTarget);
      }}
      onMouseLeave={(e) => {
        e.stopPropagation();
        if (parentPiso) {
          const pisoEl = e.currentTarget.closest('.plan-piso-card') as HTMLElement | null;
          if (pisoEl) {
            activateSectorHover(parentPiso, pisoEl);
            return;
          }
        }
        clearHover();
      }}
      onBlur={clearHover}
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
        <h4
          className="plan-sector-title plan-sector-hoverable"
          onMouseEnter={(e) => activateSectorHover(mzn, e.currentTarget)}
          onMouseLeave={clearHover}
        >
          <i className="pi pi-th-large" aria-hidden="true" />
          <span>
            {mzn.codigo} · {mzn.nombre}
          </span>
        </h4>

        {casas.length > 0 && <div className="plan-units-grid">{casas.map((c) => renderUnitButton(c))}</div>}

        {blqs.length > 0 && (
          <div className="plan-bloques-grid">
            {blqs.map((blq) => {
              const pisosBlq = pisos
                .filter((p) => p.padre_id === blq.id)
                .sort((a, b) => (a.numero_nivel ?? 0) - (b.numero_nivel ?? 0));
              const unidadesDirectas = viviendas.filter((v) => v.sector_id === blq.id);
              return (
                <div key={blq.id} className="plan-parcel" style={{ padding: '.45rem' }}>
                  <div
                    className="plan-sector-title plan-sector-hoverable"
                    style={{ marginBottom: '.35rem' }}
                    onMouseEnter={(e) => activateSectorHover(blq, e.currentTarget)}
                    onMouseLeave={clearHover}
                  >
                    <i className="pi pi-building" aria-hidden="true" />
                    <span>
                      {blq.codigo} · {blq.nombre}
                    </span>
                  </div>
                  {pisosBlq.length > 0 ? (
                    <div className="form-grid" style={{ gap: '.3rem' }}>
                      {pisosBlq.map((piso) => {
                        const deps = viviendas.filter((v) => v.sector_id === piso.id);
                        return (
                          <div
                            key={piso.id}
                            className="sub-panel plan-piso-card"
                            onMouseEnter={(e) => activateSectorHover(piso, e.currentTarget)}
                            onMouseLeave={clearHover}
                          >
                            <div
                              style={{
                                fontSize: '.74rem',
                                fontWeight: 700,
                                marginBottom: '.25rem',
                                color: 'var(--muted)',
                              }}
                            >
                              <i className="pi pi-bars" style={{ marginInlineEnd: '.28rem' }} aria-hidden="true" />
                              {piso.codigo} · {piso.nombre}
                              {piso.numero_nivel != null ? ` (N${piso.numero_nivel})` : ''}
                            </div>
                            {deps.length > 0 ? (
                              <div className="plan-units-grid">{deps.map((d) => renderUnitButton(d, piso))}</div>
                            ) : (
                              <small style={{ color: 'var(--muted)' }}>Sin departamentos</small>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  ) : unidadesDirectas.length > 0 ? (
                    <div className="plan-units-grid">{unidadesDirectas.map((u) => renderUnitButton(u))}</div>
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

  const renderPopoverContent = () => {
    if (!hovered) return null;

    if (hovered.kind === 'vivienda') {
      const v = hovered.vivienda;
      return (
        <>
          <div className="plan-hover-header">
            <span className="plan-hover-title">
              <i className={`pi ${v.tipo === 'CASA' ? 'pi-home' : 'pi-building'}`} aria-hidden="true" />
              {v.tipo === 'CASA' ? 'Casa' : 'Departamento'} {v.codigo}
            </span>
            <span className={`status-badge ${v.activa ? 'success' : 'danger'}`}>
              {v.activa ? 'Activa' : 'Inactiva'}
            </span>
          </div>
          <dl className="plan-hover-meta">
            <div className="plan-hover-row">
              <dt>Ruta jerárquica</dt>
              <dd>{rutaSector(v.sector_id)}</dd>
            </div>
            <div className="plan-hover-row">
              <dt>Ubicación</dt>
              <dd>{v.ubicacion}</dd>
            </div>
            <div className="plan-hover-row">
              <dt>Propietario</dt>
              <dd>
                {v.propietario_actual ? (
                  <strong>{v.propietario_actual}</strong>
                ) : (
                  <span style={{ color: 'var(--muted)' }}>Sin propietario registrado</span>
                )}
              </dd>
            </div>
            <div className="plan-hover-row">
              <dt>
                {v.ocupante_actual
                  ? v.ocupacion_tipo === 'ARRENDATARIO'
                    ? 'Arrendatario'
                    : 'Residente'
                  : 'Residente / Arrendatario'}
              </dt>
              <dd>
                {v.ocupante_actual ? (
                  <strong>{v.ocupante_actual}</strong>
                ) : (
                  <span style={{ color: 'var(--muted)' }}>Sin residente registrado</span>
                )}
              </dd>
            </div>
            <div className="plan-hover-metrics">
              <div className="plan-hover-row">
                <dt>Área</dt>
                <dd>
                  <strong>{v.area_m2} m²</strong>
                </dd>
              </div>
              <div className="plan-hover-row">
                <dt>Alícuota</dt>
                <dd>
                  <strong>{Number(v.alicuota_pct).toFixed(4)} %</strong>
                </dd>
              </div>
            </div>
          </dl>
          {renderViviendaExtra && renderViviendaExtra(v)}
        </>
      );
    }

    const s = hovered.sector;
    const descIds = getDescendantSectorIds(s.id);
    const unidades = viviendas.filter((v) => v.sector_id && descIds.has(v.sector_id));
    const areaTotal = unidades.reduce((acc, u) => acc + Number(u.area_m2 || 0), 0);
    const alicuotaTotal = unidades.reduce((acc, u) => acc + Number(u.alicuota_pct || 0), 0);

    const iconByTipo: Record<SectorItem['tipo'], string> = {
      ETAPA: 'pi-flag',
      MANZANA: 'pi-th-large',
      BLOQUE: 'pi-building',
      PISO: 'pi-bars',
    };

    const badgeText = (() => {
      if (s.tipo === 'PISO') {
        return s.numero_nivel != null ? `Nivel ${s.numero_nivel}` : 'Piso';
      }
      if (s.tipo === 'BLOQUE') {
        const countPisos = pisos.filter((p) => p.padre_id === s.id).length;
        return `${countPisos} ${countPisos === 1 ? 'piso' : 'pisos'}`;
      }
      if (s.tipo === 'MANZANA') {
        const hasBloques = bloques.some((b) => b.padre_id === s.id);
        const hasCasas = viviendas.some((v) => v.sector_id === s.id);
        if (hasBloques) return 'Solo Bloques';
        if (hasCasas) return 'Solo Casas';
        return 'Sin definir';
      }
      const countMzn = manzanas.filter((m) => m.padre_id === s.id).length;
      return `${countMzn} ${countMzn === 1 ? 'manzana' : 'manzanas'}`;
    })();

    return (
      <>
        <div className="plan-hover-header">
          <span className="plan-hover-title">
            <i className={`pi ${iconByTipo[s.tipo]}`} aria-hidden="true" />
            {s.codigo} · {s.nombre}
          </span>
          <span className="status-badge primary">{badgeText}</span>
        </div>
        <dl className="plan-hover-meta">
          {s.padre_id && (
            <div className="plan-hover-row">
              <dt>Pertenece a</dt>
              <dd>{rutaSector(s.padre_id)}</dd>
            </div>
          )}
          {s.descripcion && (
            <div className="plan-hover-row">
              <dt>Descripción</dt>
              <dd>{s.descripcion}</dd>
            </div>
          )}
          <div className="plan-hover-metrics">
            <div className="plan-hover-row">
              <dt>{s.tipo === 'PISO' || s.tipo === 'BLOQUE' ? 'Departamentos' : 'Unidades'}</dt>
              <dd>
                <strong>{unidades.length}</strong>
                {s.tipo === 'PISO' && unidades.length > 0
                  ? ` (${unidades.map((u) => u.codigo).join(', ')})`
                  : ''}
              </dd>
            </div>
            <div className="plan-hover-row">
              <dt>Área / Alícuota</dt>
              <dd>
                <strong>{areaTotal.toFixed(0)} m²</strong> · {alicuotaTotal.toFixed(2)} %
              </dd>
            </div>
          </div>
        </dl>
      </>
    );
  };

  const orphanManzanas = manzanas.filter((m) => !etapas.some((e) => e.id === m.padre_id));
  const sinSector = viviendas.filter((v) => !sectores.some((s) => s.id === v.sector_id));

  return (
    <div className="plan-map" aria-label="Mapa del conjunto" onMouseLeave={clearHover}>
      <div className="plan-fit-stage" ref={stageRef}>
        <div
          ref={canvasRef}
          className="plan-fit-canvas"
          style={{
            transform: fitScale < 1 ? `scale(${fitScale})` : undefined,
          }}
        >
          <div className="plan-etapas-grid">
            {etapas.map((etapa) => {
              const mzns = manzanas.filter((m) => m.padre_id === etapa.id);
              return (
                <section
                  key={etapa.id}
                  className="plan-parcel"
                  style={{
                    padding: '.55rem',
                    background: 'var(--highlight)',
                    borderStyle: 'dashed',
                  }}
                >
                  <h3
                    className="plan-sector-title plan-sector-hoverable"
                    onMouseEnter={(e) => activateSectorHover(etapa, e.currentTarget)}
                    onMouseLeave={clearHover}
                  >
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
                <div className="plan-units-grid">{sinSector.map((v) => renderUnitButton(v))}</div>
              </section>
            )}
          </div>
        </div>
      </div>

      {hovered && (
        <aside className="plan-hover-popover" role="tooltip" style={computePopoverStyle(hovered.rect)}>
          {renderPopoverContent()}
        </aside>
      )}
    </div>
  );
};
