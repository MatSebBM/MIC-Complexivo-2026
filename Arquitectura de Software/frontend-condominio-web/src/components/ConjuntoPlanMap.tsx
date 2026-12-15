import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { formatAlicuota } from '../utils/formatAlicuota';
import { createPortal } from 'react-dom';
import type { SectorItem, ViviendaItem } from './ConjuntoEstructuraPanel';

interface Props {
  sectores: SectorItem[];
  viviendas: ViviendaItem[];
  onShowVivienda?: (viviendaId: string) => void;
  renderViviendaExtra?: (vivienda: ViviendaItem) => React.ReactNode;
}

type Detail =
  | { kind: 'vivienda'; vivienda: ViviendaItem }
  | { kind: 'sector'; sector: SectorItem };

function MapBranch({ label, children, onExpand }: {
  label: string;
  children: () => React.ReactNode;
  onExpand?: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  return (
    <details onToggle={event => {
      setExpanded(event.currentTarget.open);
      if (event.currentTarget.open) onExpand?.();
    }}>
      <summary>{label}</summary>
      {expanded && children()}
    </details>
  );
}

export const ConjuntoPlanMap: React.FC<Props> = ({
  sectores,
  viviendas,
  onShowVivienda,
  renderViviendaExtra,
}) => {
  const [view, setView] = useState<{ detail: Detail; anchor: DOMRect | null } | null>(null);
  const detail = view?.detail;
  const previewRef = useRef<HTMLElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [zoom, setZoom] = useState(100);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLDivElement | null>(null);

  const etapas = useMemo(() => sectores.filter((s) => s.tipo === 'ETAPA'), [sectores]);
  const manzanas = useMemo(() => sectores.filter((s) => s.tipo === 'MANZANA'), [sectores]);
  const bloques = useMemo(() => sectores.filter((s) => s.tipo === 'BLOQUE'), [sectores]);
  const pisos = useMemo(() => sectores.filter((s) => s.tipo === 'PISO'), [sectores]);

  useLayoutEffect(() => {
    if (!view) return;
    const { anchor } = view;
    if (!anchor) {
      dialogRef.current?.showModal();
      return;
    }
    const preview = previewRef.current;
    if (!preview) return;
    const position = () => {
      const margin = 12;
      const right = anchor.right + margin;
      const left = right + preview.offsetWidth <= window.innerWidth - margin
        ? right : Math.max(margin, anchor.left - preview.offsetWidth - margin);
      preview.style.left = `${left}px`;
      preview.style.top = `${Math.max(margin, Math.min(anchor.top, window.innerHeight - preview.offsetHeight - margin))}px`;
    };
    position();
    const observer = new ResizeObserver(position);
    observer.observe(preview);
    const dismiss = () => setView(current => current?.anchor ? null : current);
    window.addEventListener('resize', dismiss);
    window.addEventListener('scroll', dismiss, true);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', dismiss);
      window.removeEventListener('scroll', dismiss, true);
    };
  }, [view]);

  const detailEvents = (target: Detail) => {
    const show = (anchor: DOMRect | null) => {
      if (view && !view.anchor) return;
      setView({ detail: target, anchor });
      if (target.kind === 'vivienda') onShowVivienda?.(target.vivienda.id);
    };
    const preview = (event: React.SyntheticEvent<HTMLButtonElement>) =>
      show(event.currentTarget.getBoundingClientRect());
    const hide = () => setView(current => current?.anchor ? null : current);
    return {
      onMouseEnter: preview,
      onMouseLeave: hide,
      onFocus: preview,
      onBlur: hide,
      onClick: () => show(null),
    };
  };

  const fitMap = () => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    if (!stage || !canvas) return;
    const scale = Math.min(stage.clientWidth / canvas.scrollWidth, stage.clientHeight / canvas.scrollHeight);
    setZoom(Math.max(1, Math.min(100, Math.floor(scale * 100))));
    stage.scrollTo(0, 0);
  };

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

  const renderSectorButton = (sector: SectorItem, icon: string) => (
    <button
      type="button"
      className="plan-sector-title plan-sector-button"
      aria-haspopup="dialog"
      {...detailEvents({ kind: 'sector', sector })}
    >
      <i className={`pi ${icon}`} aria-hidden="true" />
      <span>
        {sector.codigo} · {sector.nombre}
        {sector.tipo === 'PISO' && sector.numero_nivel != null ? ` (N${sector.numero_nivel})` : ''}
      </span>
    </button>
  );

  const renderUnitButton = (v: ViviendaItem) => (
    <button
      key={v.id}
      type="button"
      className="plan-parcel-button"
      data-inactive={!v.activa || undefined}
      aria-haspopup="dialog"
      {...detailEvents({ kind: 'vivienda', vivienda: v })}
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
        {renderSectorButton(mzn, 'pi-th-large')}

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
                  {renderSectorButton(blq, 'pi-building')}
                  {pisosBlq.length > 0 ? (
                    <div className="form-grid" style={{ gap: '.3rem' }}>
                      {pisosBlq.map((piso) => {
                        const deps = viviendas.filter((v) => v.sector_id === piso.id);
                        return (
                          <div key={piso.id} className="sub-panel plan-piso-card">
                            {renderSectorButton(piso, 'pi-bars')}
                            {deps.length > 0 ? (
                              <div className="plan-units-grid">{deps.map((d) => renderUnitButton(d))}</div>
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

  const renderContents = (parentId: string, path: string[] = []): React.ReactNode => {
    const children = sectores
      .filter(s => s.padre_id === parentId && s.id !== parentId && !path.includes(s.id))
      .sort((a, b) => (a.numero_nivel ?? 0) - (b.numero_nivel ?? 0) || a.codigo.localeCompare(b.codigo));
    const units = viviendas.filter(v => v.sector_id === parentId);
    if (!children.length && !units.length) return <small>Sin sectores ni viviendas registrados.</small>;

    return (
      <>
        {children.map(child => (
          <MapBranch key={child.id} label={`${child.nombre} · ${child.codigo}`}>
            {() => renderContents(child.id, [...path, parentId])}
          </MapBranch>
        ))}
        {['CASA', 'DEPARTAMENTO'].map(tipo => {
          const group = units.filter(v => v.tipo === tipo);
          if (!group.length) return null;
          const label = tipo === 'CASA' ? 'Casas' : 'Departamentos';
          return (
            <MapBranch key={tipo} label={`${label} (${group.length})`}>
              {() => group.map(v => (
                <MapBranch key={v.id} label={v.codigo} onExpand={() => onShowVivienda?.(v.id)}>
                  {() => renderDetail({ kind: 'vivienda', vivienda: v }, true)}
                </MapBranch>
              ))}
            </MapBranch>
          );
        })}
      </>
    );
  };

  const renderDetail = (item = detail, nested = false): React.ReactNode => {
    if (!item) return null;

    if (item.kind === 'vivienda') {
      const v = item.vivienda;
      return (
        <>
          <div className="plan-hover-header">
            <span id={nested ? undefined : 'plan-detail-title'} className="plan-hover-title">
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
                  <strong>{formatAlicuota(v.alicuota_pct)}</strong>
                </dd>
              </div>
            </div>
          </dl>
          {renderViviendaExtra && renderViviendaExtra(v)}
        </>
      );
    }

    const s = item.sector;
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
          <span id="plan-detail-title" className="plan-hover-title">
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
                <strong>{areaTotal.toFixed(0)} m²</strong> · {formatAlicuota(alicuotaTotal)}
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
    <div className="plan-map" aria-label="Mapa del conjunto">
      <div className="plan-controls" role="group" aria-label="Zoom del mapa">
        <button type="button" aria-label="Alejar mapa" disabled={zoom <= 10} onClick={() => setZoom(Math.max(10, zoom - 10))}>
          <i className="pi pi-minus" aria-hidden="true" />
        </button>
        <button type="button" title="Restablecer al 100 %" onClick={() => setZoom(100)}>{zoom}%</button>
        <button type="button" aria-label="Acercar mapa" disabled={zoom >= 300} onClick={() => setZoom(Math.min(300, zoom + 10))}>
          <i className="pi pi-plus" aria-hidden="true" />
        </button>
        <button type="button" onClick={fitMap}>
          <i className="pi pi-arrows-alt" aria-hidden="true" /> Ajustar
        </button>
      </div>
      <div className="plan-fit-stage" ref={stageRef}>
        <div ref={canvasRef} className="plan-fit-canvas" style={{ zoom: zoom / 100 }}>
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
                  {renderSectorButton(etapa, 'pi-flag')}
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

      {view?.anchor && createPortal(
        <aside ref={previewRef} role="tooltip" className="plan-preview">
          {renderDetail()}
        </aside>,
        document.body,
      )}
      <dialog
        ref={dialogRef}
        className="plan-dialog"
        aria-labelledby="plan-detail-title"
        onClose={() => setView(null)}
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}
      >
        <div className="plan-detail">
          {view && !view.anchor && renderDetail()}
          {view && !view.anchor && detail?.kind === 'sector' && (
            <section className="plan-contents">
              <h3>Contenido del sector</h3>
              {renderContents(detail.sector.id)}
            </section>
          )}
          <form method="dialog">
            <button type="submit" className="button compact">Cerrar</button>
          </form>
        </div>
      </dialog>
    </div>
  );
};
