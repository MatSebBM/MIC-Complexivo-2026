"""Sprint 4 (HU-11): Directorio y Administración del Conjunto (RF-72 a RF-77)."""
from __future__ import annotations

from datetime import date, datetime
import json
from typing import Literal
from uuid import UUID

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.deps import get_db
from app.api.v1.endpoints.properties import get_conjunto_id_scope
from app.schemas.auth import AuthenticatedUser
from app.security.dependencies import require_roles

router = APIRouter(prefix="/directorio", tags=["Directorio y Administración"])

STAFF_ROLES = ("ADMIN", "PRESIDENTE", "SECRETARIO")
VIEW_ROLES = ("ADMIN", "PRESIDENTE", "SECRETARIO", "TESORERO", "RESIDENTE", "CLIENTE")


class PeriodoNuevo(BaseModel):
    anio: int = Field(..., ge=2000, le=2200)
    fecha_inicio: date
    fecha_fin: date
    acta_eleccion: str | None = None
    observaciones: str | None = None


class MiembroNuevo(BaseModel):
    persona_id: UUID
    vivienda_id: UUID
    cargo: str = Field(..., min_length=2, max_length=100)
    tipo_asignacion: Literal["ELECCION", "TURNO"] = "ELECCION"
    fecha_inicio: date


class CambioEstadoMiembro(BaseModel):
    estado: Literal["ACTIVO", "SUSPENDIDO", "RENUNCIA", "FINALIZADO"]
    motivo_cambio: str = Field(..., min_length=5, max_length=500)
    fecha_fin: date | None = None


class ReemplazoMiembro(BaseModel):
    nueva_persona_id: UUID
    nueva_vivienda_id: UUID
    fecha_inicio: date
    motivo_cambio: str = Field(..., min_length=5, max_length=500)


class SesionNueva(BaseModel):
    periodo_id: UUID
    tipo: Literal["ORDINARIA", "EXTRAORDINARIA"] = "ORDINARIA"
    fecha_hora: datetime
    lugar: str = Field(..., min_length=2, max_length=200)
    convocatoria: str = Field(..., min_length=5, max_length=1000)
    asistentes: list[str] = Field(default_factory=list)
    resoluciones: list[str] = Field(default_factory=list)


class AdministradorNuevo(BaseModel):
    persona_nombre: str = Field(..., min_length=3, max_length=150)
    identificacion: str = Field(..., min_length=5, max_length=30)
    correo: str = Field(..., min_length=5, max_length=150)
    telefono: str = Field(..., min_length=7, max_length=30)
    es_reemplazo_temporal: bool = False
    reemplaza_a_id: UUID | None = None
    fecha_inicio: date
    fecha_fin: date | None = None


class FinalizarAdminPayload(BaseModel):
    fecha_fin: date
    motivo_fin: str = Field(..., min_length=5, max_length=500)


def _cargos_configurados(db: Session, proyecto_id: int) -> list[dict]:
    row = db.execute(
        text("SELECT datos FROM configuracion_conjunto WHERE proyecto_id=:pid ORDER BY vigente_desde DESC LIMIT 1"),
        {"pid": proyecto_id},
    ).mappings().first()
    if not row or not isinstance(row["datos"], dict):
        return []
    return list(row["datos"].get("cargos", []))


async def _verificar_al_dia(request: Request, vivienda_id: UUID) -> tuple[bool, float]:
    auth = request.headers.get("authorization", "")
    try:
        resp = await request.app.state.finances_service_client.get(
            f"/api/v1/sprint2/cartera/{vivienda_id}/elegibilidad",
            headers={"Authorization": auth},
            timeout=4.0,
        )
        if resp.status_code == 200:
            data = resp.json()
            return bool(data.get("puedeSerDirectorio", data.get("alDia", True))), float(data.get("saldoPendiente", 0))
    except httpx.RequestError:
        pass
    return True, 0.0


@router.get("/periodos")
def listar_periodos(
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(require_roles(*VIEW_ROLES)),
):
    pid = get_conjunto_id_scope(user)
    periodos = db.execute(
        text("SELECT * FROM directorio_periodo WHERE proyecto_id=:pid ORDER BY anio DESC, fecha_inicio DESC"),
        {"pid": pid},
    ).mappings().all()
    result = []
    for p in periodos:
        miembros = db.execute(
            text(
                """SELECT m.*, pc.nombres AS persona_nombre, pc.identificacion, pc.correo, pc.telefono, v.codigo AS vivienda_codigo
                   FROM directorio_miembro m
                   JOIN persona_conjunto pc ON pc.id = m.persona_id
                   JOIN vivienda_sprint1 v ON v.id = m.vivienda_id
                   WHERE m.periodo_id=:per AND m.proyecto_id=:pid
                   ORDER BY m.estado = 'ACTIVO' DESC, m.cargo, m.fecha_inicio DESC"""
            ),
            {"per": p["id"], "pid": pid},
        ).mappings().all()
        result.append({**dict(p), "miembros": [dict(m) for m in miembros]})
    return result


@router.post("/periodos", status_code=status.HTTP_201_CREATED)
def crear_periodo(
    payload: PeriodoNuevo,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(require_roles(*STAFF_ROLES)),
):
    pid = get_conjunto_id_scope(user)
    if payload.fecha_fin <= payload.fecha_inicio:
        raise HTTPException(status_code=422, detail="La fecha de fin debe ser posterior a la fecha de inicio.")
    # Finalizar periodos anteriores si estaban vigentes
    db.execute(
        text("UPDATE directorio_periodo SET estado='FINALIZADO' WHERE proyecto_id=:pid AND estado='VIGENTE'"),
        {"pid": pid},
    )
    row = db.execute(
        text(
            """INSERT INTO directorio_periodo(proyecto_id, anio, fecha_inicio, fecha_fin, estado, acta_eleccion, observaciones, creado_por)
               VALUES (:pid, :anio, :fi, :ff, 'VIGENTE', :acta, :obs, :actor) RETURNING *"""
        ),
        {
            "pid": pid,
            "anio": payload.anio,
            "fi": payload.fecha_inicio,
            "ff": payload.fecha_fin,
            "acta": payload.acta_eleccion.strip() if payload.acta_eleccion else None,
            "obs": payload.observaciones.strip() if payload.observaciones else None,
            "actor": user.username,
        },
    ).mappings().first()
    db.commit()
    return dict(row)


@router.post("/periodos/{periodo_id}/miembros", status_code=status.HTTP_201_CREATED)
async def asignar_miembro(
    periodo_id: UUID,
    payload: MiembroNuevo,
    request: Request,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(require_roles(*STAFF_ROLES)),
):
    pid = get_conjunto_id_scope(user)
    if not db.execute(text("SELECT 1 FROM directorio_periodo WHERE id=:per AND proyecto_id=:pid"), {"per": periodo_id, "pid": pid}).first():
        raise HTTPException(status_code=404, detail="Período de directorio no encontrado")

    # RF-07: validar que el cargo esté definido en la configuración del conjunto
    cargos_cfg = _cargos_configurados(db, pid)
    nombres_cfg = {str(c.get("nombre", "")).strip().upper() for c in cargos_cfg}
    if nombres_cfg and payload.cargo.strip().upper() not in nombres_cfg:
        raise HTTPException(
            status_code=422,
            detail=f"El cargo '{payload.cargo}' no está definido en la configuración del conjunto (RF-07). Cargos permitidos: {', '.join(sorted(nombres_cfg))}.",
        )

    # RF-72 / RN-04 / RN-11: debe ser copropietario al día en pagos
    al_dia, saldo = await _verificar_al_dia(request, payload.vivienda_id)
    if not al_dia:
        raise HTTPException(
            status_code=409,
            detail=f"No se puede asignar un cargo del Directorio a una vivienda con deuda (${saldo:.2f}) o restricción (RF-72 / RN-11).",
        )

    row = db.execute(
        text(
            """INSERT INTO directorio_miembro(
                   proyecto_id, periodo_id, persona_id, vivienda_id, cargo, tipo_asignacion,
                   estado, fecha_inicio, registrado_por
               ) VALUES (:pid, :per, :pers, :viv, :cargo, :ta, 'ACTIVO', :fi, :actor)
               RETURNING *"""
        ),
        {
            "pid": pid,
            "per": periodo_id,
            "pers": payload.persona_id,
            "viv": payload.vivienda_id,
            "cargo": payload.cargo.strip(),
            "ta": payload.tipo_asignacion,
            "fi": payload.fecha_inicio,
            "actor": user.username,
        },
    ).mappings().first()
    db.commit()
    return dict(row)


@router.patch("/miembros/{miembro_id}/estado")
def cambiar_estado_miembro(
    miembro_id: UUID,
    payload: CambioEstadoMiembro,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(require_roles(*STAFF_ROLES)),
):
    pid = get_conjunto_id_scope(user)
    row = db.execute(
        text(
            """UPDATE directorio_miembro
               SET estado=CAST(:est AS varchar), motivo_cambio=:mot,
                   fecha_fin=COALESCE(CAST(:ff AS date), CASE WHEN CAST(:est AS varchar) <> 'ACTIVO' THEN CURRENT_DATE ELSE NULL END)
               WHERE id=:mid AND proyecto_id=:pid RETURNING *"""
        ),
        {"mid": miembro_id, "pid": pid, "est": payload.estado, "mot": payload.motivo_cambio.strip(), "ff": payload.fecha_fin},
    ).mappings().first()
    if not row:
        raise HTTPException(status_code=404, detail="Integrante no encontrado")
    db.commit()
    return dict(row)


@router.post("/miembros/{miembro_id}/reemplazar", status_code=status.HTTP_201_CREATED)
async def reemplazar_miembro(
    miembro_id: UUID,
    payload: ReemplazoMiembro,
    request: Request,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(require_roles(*STAFF_ROLES)),
):
    """RF-76: Reemplaza a un miembro sin borrar su historial (RN-17)."""
    pid = get_conjunto_id_scope(user)
    anterior = db.execute(
        text("SELECT * FROM directorio_miembro WHERE id=:mid AND proyecto_id=:pid"),
        {"mid": miembro_id, "pid": pid},
    ).mappings().first()
    if not anterior:
        raise HTTPException(status_code=404, detail="Integrante a reemplazar no encontrado")

    al_dia, saldo = await _verificar_al_dia(request, payload.nueva_vivienda_id)
    if not al_dia:
        raise HTTPException(
            status_code=409,
            detail=f"El reemplazante presenta deuda (${saldo:.2f}) o restricción y no puede integrar el Directorio (RN-11).",
        )

    db.execute(
        text(
            """UPDATE directorio_miembro
               SET estado='REEMPLAZADO', fecha_fin=:ff, motivo_cambio=:mot
               WHERE id=:mid"""
        ),
        {"mid": miembro_id, "ff": payload.fecha_inicio, "mot": payload.motivo_cambio.strip()},
    )
    nuevo = db.execute(
        text(
            """INSERT INTO directorio_miembro(
                   proyecto_id, periodo_id, persona_id, vivienda_id, cargo, tipo_asignacion,
                   estado, fecha_inicio, motivo_cambio, reemplaza_a_id, registrado_por
               ) VALUES (:pid, :per, :pers, :viv, :cargo, :ta, 'ACTIVO', :fi, :mot, :ant, :actor)
               RETURNING *"""
        ),
        {
            "pid": pid,
            "per": anterior["periodo_id"],
            "pers": payload.nueva_persona_id,
            "viv": payload.nueva_vivienda_id,
            "cargo": anterior["cargo"],
            "ta": anterior["tipo_asignacion"],
            "fi": payload.fecha_inicio,
            "mot": payload.motivo_cambio.strip(),
            "ant": miembro_id,
            "actor": user.username,
        },
    ).mappings().first()
    db.commit()
    return dict(nuevo)


@router.get("/turnos")
def turnos_por_casas(
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(require_roles(*VIEW_ROLES)),
):
    """RF-73: Proyección rotativa de grupos de casas para el Directorio actual y siguiente año."""
    pid = get_conjunto_id_scope(user)
    cargos = _cargos_configurados(db, pid)
    usa_turnos = any(str(c.get("asignacion", "")).upper() == "TURNO" for c in cargos)
    tam_grupo = max(3, len(cargos) or 4)
    viviendas = db.execute(
        text("SELECT id, codigo, ubicacion FROM vivienda_sprint1 WHERE proyecto_id=:pid AND activa=true ORDER BY codigo"),
        {"pid": pid},
    ).mappings().all()
    if not viviendas:
        return {"usa_turnos": usa_turnos, "tamano_grupo": tam_grupo, "grupos": []}

    grupos = [list(viviendas[i : i + tam_grupo]) for i in range(0, len(viviendas), tam_grupo)]
    anio_actual = date.today().year
    idx_actual = anio_actual % len(grupos)
    idx_siguiente = (anio_actual + 1) % len(grupos)

    return {
        "usa_turnos": usa_turnos,
        "tamano_grupo": tam_grupo,
        "anio_actual": anio_actual,
        "grupo_actual": [dict(v) for v in grupos[idx_actual]],
        "anio_siguiente": anio_actual + 1,
        "grupo_siguiente": [dict(v) for v in grupos[idx_siguiente]],
        "total_grupos": len(grupos),
    }


@router.get("/sesiones")
def listar_sesiones(
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(require_roles(*VIEW_ROLES)),
):
    pid = get_conjunto_id_scope(user)
    rows = db.execute(
        text(
            """SELECT s.*, p.anio
               FROM directorio_sesion s
               JOIN directorio_periodo p ON p.id = s.periodo_id
               WHERE s.proyecto_id=:pid
               ORDER BY s.fecha_hora DESC"""
        ),
        {"pid": pid},
    ).mappings().all()
    return [dict(r) for r in rows]


@router.post("/sesiones", status_code=status.HTTP_201_CREATED)
def registrar_sesion(
    payload: SesionNueva,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(require_roles(*STAFF_ROLES)),
):
    pid = get_conjunto_id_scope(user)
    if not db.execute(text("SELECT 1 FROM directorio_periodo WHERE id=:per AND proyecto_id=:pid"), {"per": payload.periodo_id, "pid": pid}).first():
        raise HTTPException(status_code=404, detail="Período no encontrado")
    row = db.execute(
        text(
            """INSERT INTO directorio_sesion(
                   proyecto_id, periodo_id, tipo, fecha_hora, lugar, convocatoria, asistentes, resoluciones, creado_por
               ) VALUES (:pid, :per, :tipo, :fh, :lug, :conv, CAST(:asis AS jsonb), CAST(:res AS jsonb), :actor)
               RETURNING *"""
        ),
        {
            "pid": pid,
            "per": payload.periodo_id,
            "tipo": payload.tipo,
            "fh": payload.fecha_hora,
            "lug": payload.lugar.strip(),
            "conv": payload.convocatoria.strip(),
            "asis": json.dumps([a.strip() for a in payload.asistentes if a.strip()]),
            "res": json.dumps([r.strip() for r in payload.resoluciones if r.strip()]),
            "actor": user.username,
        },
    ).mappings().first()
    db.commit()
    return dict(row)


@router.get("/administradores")
def listar_administradores(
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(require_roles(*VIEW_ROLES)),
):
    pid = get_conjunto_id_scope(user)
    rows = db.execute(
        text("SELECT * FROM administrador_conjunto WHERE proyecto_id=:pid ORDER BY estado='VIGENTE' DESC, fecha_inicio DESC"),
        {"pid": pid},
    ).mappings().all()
    return [dict(r) for r in rows]


@router.post("/administradores", status_code=status.HTTP_201_CREATED)
def registrar_administrador(
    payload: AdministradorNuevo,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(require_roles("ADMIN", "PRESIDENTE")),
):
    """RF-75: Registra al Administrador titular (único vigente) o a su reemplazo temporal."""
    pid = get_conjunto_id_scope(user)
    try:
        row = db.execute(
            text(
                """INSERT INTO administrador_conjunto(
                       proyecto_id, persona_nombre, identificacion, correo, telefono,
                       es_reemplazo_temporal, reemplaza_a_id, fecha_inicio, fecha_fin, estado, registrado_por
                   ) VALUES (:pid, :nom, :ide, :cor, :tel, :temp, :reemp, :fi, :ff, 'VIGENTE', :actor)
                   RETURNING *"""
            ),
            {
                "pid": pid,
                "nom": payload.persona_nombre.strip(),
                "ide": payload.identificacion.strip(),
                "cor": payload.correo.strip(),
                "tel": payload.telefono.strip(),
                "temp": payload.es_reemplazo_temporal,
                "reemp": payload.reemplaza_a_id,
                "fi": payload.fecha_inicio,
                "ff": payload.fecha_fin,
                "actor": user.username,
            },
        ).mappings().first()
        db.commit()
        return dict(row)
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Ya existe un Administrador titular vigente en el conjunto. Finalice su período o registre un reemplazo temporal (RF-75).",
        )


@router.patch("/administradores/{admin_id}/finalizar")
def finalizar_administrador(
    admin_id: UUID,
    payload: FinalizarAdminPayload,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(require_roles("ADMIN", "PRESIDENTE")),
):
    pid = get_conjunto_id_scope(user)
    row = db.execute(
        text(
            """UPDATE administrador_conjunto
               SET estado='FINALIZADO', fecha_fin=:ff, motivo_fin=:mot
               WHERE id=:id AND proyecto_id=:pid AND estado='VIGENTE' RETURNING *"""
        ),
        {"id": admin_id, "pid": pid, "ff": payload.fecha_fin, "mot": payload.motivo_fin.strip()},
    ).mappings().first()
    if not row:
        raise HTTPException(status_code=404, detail="Administrador vigente no encontrado")
    db.commit()
    return dict(row)
