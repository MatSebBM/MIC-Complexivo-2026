"""Sprint 4 (HU-10): Asambleas Generales de Copropietarios (RF-64 a RF-71)."""
from __future__ import annotations

from datetime import date, datetime, timezone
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

router = APIRouter(prefix="/asambleas", tags=["Asambleas"])

STAFF_ROLES = ("ADMIN", "PRESIDENTE", "SECRETARIO")
VIEW_ROLES = ("ADMIN", "PRESIDENTE", "SECRETARIO", "TESORERO", "RESIDENTE", "CLIENTE")


class AsambleaNueva(BaseModel):
    tipo: Literal["ORDINARIA", "EXTRAORDINARIA"] = "ORDINARIA"
    titulo: str = Field(..., min_length=4, max_length=200)
    fecha_hora: datetime
    lugar: str = Field(..., min_length=3, max_length=200)
    modalidad: Literal["PRESENCIAL", "VIRTUAL", "MIXTA"] = "PRESENCIAL"
    orden_del_dia: list[str] = Field(..., min_length=1)
    omitir_plazo: bool = False


class AsambleaCambio(BaseModel):
    titulo: str | None = Field(default=None, min_length=4, max_length=200)
    fecha_hora: datetime | None = None
    lugar: str | None = Field(default=None, min_length=3, max_length=200)
    modalidad: Literal["PRESENCIAL", "VIRTUAL", "MIXTA"] | None = None
    orden_del_dia: list[str] | None = None
    motivo_cambio: str = Field(..., min_length=5, max_length=500)


class CancelacionPayload(BaseModel):
    motivo: str = Field(..., min_length=5, max_length=500)


class RepresentacionNueva(BaseModel):
    vivienda_id: UUID
    poderdante_nombre: str = Field(..., min_length=3, max_length=150)
    representante_identificacion: str = Field(..., min_length=5, max_length=30)
    representante_nombre: str = Field(..., min_length=3, max_length=150)
    documento_ref: str = Field(..., min_length=3, max_length=250)


class AsistenciaPayload(BaseModel):
    vivienda_id: UUID
    asistente_nombre: str = Field(..., min_length=2, max_length=150)
    tipo_asistencia: Literal["TITULAR", "REPRESENTANTE", "AUSENTE", "JUSTIFICADO"]
    representacion_id: UUID | None = None
    justificacion_motivo: str | None = None


class InstalarPayload(BaseModel):
    convocatoria: Literal["PRIMERA", "SEGUNDA"] = "PRIMERA"


class VotacionNueva(BaseModel):
    mocion: str = Field(..., min_length=4, max_length=300)
    tipo_votacion: Literal["SIMPLE", "NOMINAL", "SECRETA"] = "SIMPLE"
    mayoria_requerida_pct: float = Field(default=50.01, gt=0, le=100)


class VotoPayload(BaseModel):
    vivienda_id: UUID
    votante_nombre: str = Field(..., min_length=2, max_length=150)
    opcion: Literal["A_FAVOR", "EN_CONTRA", "ABSTENCION"]


class ResolucionNueva(BaseModel):
    descripcion: str = Field(..., min_length=5, max_length=1000)
    responsable: str = Field(..., min_length=2, max_length=150)
    fecha_cumplimiento: date | None = None


class ActaNueva(BaseModel):
    resumen: str = Field(..., min_length=10, max_length=3000)
    observaciones: str | None = None


class AprobarActaPayload(BaseModel):
    aprobada_en_asamblea_id: UUID


class MultaInasistenciaPayload(BaseModel):
    catalogo_multa_id: int | None = None
    monto: float = Field(default=50.0, gt=0)


def _get_asamblea_config(db: Session, proyecto_id: int, fecha_ref: date) -> dict:
    row = db.execute(
        text(
            """SELECT datos FROM configuracion_conjunto
               WHERE proyecto_id=:pid AND vigente_desde <= :f
               ORDER BY vigente_desde DESC LIMIT 1"""
        ),
        {"pid": proyecto_id, "f": fecha_ref},
    ).mappings().first()
    if not row:
        row = db.execute(
            text("SELECT datos FROM configuracion_conjunto WHERE proyecto_id=:pid ORDER BY vigente_desde DESC LIMIT 1"),
            {"pid": proyecto_id},
        ).mappings().first()
    if not row or not isinstance(row["datos"], dict):
        return {"plazo_convocatoria_dias": 7, "quorum_pct": 50, "voto": "PERSONA", "segunda_convocatoria_minutos": 30}
    return row["datos"].get("asamblea", {})


async def _check_elegibilidad_vivienda(request: Request, vivienda_id: UUID) -> dict:
    auth = request.headers.get("authorization", "")
    try:
        resp = await request.app.state.finances_service_client.get(
            f"/api/v1/sprint2/cartera/{vivienda_id}/elegibilidad",
            headers={"Authorization": auth},
            timeout=4.0,
        )
        if resp.status_code == 200:
            return resp.json()
    except httpx.RequestError:
        pass
    return {"alDia": True, "puedeVotar": True, "restriccionesActivas": 0, "saldoPendiente": 0}


def _calcular_quorum(db: Session, proyecto_id: int, asamblea_row: dict) -> dict:
    viviendas_activas = db.execute(
        text("SELECT id, alicuota_pct FROM vivienda_sprint1 WHERE proyecto_id=:pid AND activa=true"),
        {"pid": proyecto_id},
    ).mappings().all()
    asistentes = db.execute(
        text(
            """SELECT vivienda_id, tipo_asistencia, alicuota_pct
               FROM asamblea_asistencia
               WHERE asamblea_id=:aid AND tipo_asistencia IN ('TITULAR', 'REPRESENTANTE')"""
        ),
        {"aid": asamblea_row["id"]},
    ).mappings().all()

    total_viviendas = len(viviendas_activas)
    total_alicuota = sum(float(v["alicuota_pct"]) for v in viviendas_activas) or 100.0
    presentes_count = len(asistentes)
    presentes_alicuota = sum(float(a["alicuota_pct"]) for a in asistentes)

    forma = asamblea_row["forma_voto"]
    regla_pct = float(asamblea_row["quorum_regla_pct"])
    if forma == "ALICUOTA":
        pct_actual = round((presentes_alicuota / total_alicuota) * 100.0, 2) if total_alicuota else 0.0
    else:
        pct_actual = round((presentes_count / total_viviendas) * 100.0, 2) if total_viviendas else 0.0

    return {
        "forma_voto": forma,
        "quorum_requerido_pct": regla_pct,
        "porcentaje_actual": pct_actual,
        "presentes": presentes_count,
        "total_viviendas": total_viviendas,
        "alicuota_presente": round(presentes_alicuota, 4),
        "cumple_primera_convocatoria": pct_actual >= regla_pct,
        "puede_segunda_convocatoria": presentes_count > 0,
    }


@router.get("")
def listar_asambleas(
    tipo: str | None = None,
    estado: str | None = None,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(require_roles(*VIEW_ROLES)),
):
    pid = get_conjunto_id_scope(user)
    rows = db.execute(
        text(
            """SELECT a.*,
                      (SELECT COUNT(*) FROM asamblea_asistencia asis
                       WHERE asis.asamblea_id=a.id AND asis.tipo_asistencia IN ('TITULAR','REPRESENTANTE')) AS asistentes_count,
                      (SELECT COUNT(*) FROM asamblea_resolucion r WHERE r.asamblea_id=a.id) AS resoluciones_count,
                      (SELECT jsonb_build_object('id', ac.id, 'numero_acta', ac.numero_acta, 'estado', ac.estado,
                                                 'firma_presidente', ac.firma_presidente, 'firma_secretario', ac.firma_secretario)
                       FROM asamblea_acta ac WHERE ac.asamblea_id=a.id LIMIT 1) AS acta
               FROM asamblea a
               WHERE a.proyecto_id=:pid
                 AND (CAST(:tipo AS varchar) IS NULL OR a.tipo = CAST(:tipo AS varchar))
                 AND (CAST(:estado AS varchar) IS NULL OR a.estado = CAST(:estado AS varchar))
               ORDER BY a.fecha_hora DESC"""
        ),
        {"pid": pid, "tipo": tipo.upper() if tipo else None, "estado": estado.upper() if estado else None},
    ).mappings().all()
    return [dict(r) for r in rows]


@router.post("", status_code=status.HTTP_201_CREATED)
def convocar_asamblea(
    payload: AsambleaNueva,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(require_roles(*STAFF_ROLES)),
):
    pid = get_conjunto_id_scope(user)
    cfg = _get_asamblea_config(db, pid, payload.fecha_hora.date())
    plazo_dias = int(cfg.get("plazo_convocatoria_dias", 7))
    now_utc = datetime.now(timezone.utc)
    fh = payload.fecha_hora if payload.fecha_hora.tzinfo else payload.fecha_hora.replace(tzinfo=timezone.utc)
    dias_antic = (fh - now_utc).total_seconds() / 86400.0

    # RF-64: No se envía convocatoria fuera del plazo configurado
    if not payload.omitir_plazo and payload.tipo == "ORDINARIA" and dias_antic < plazo_dias:
        raise HTTPException(
            status_code=422,
            detail=f"La convocatoria ordinaria requiere al menos {plazo_dias} días de anticipación según la configuración del conjunto (RF-64).",
        )
    if not payload.omitir_plazo and payload.tipo == "EXTRAORDINARIA" and dias_antic < 1:
        raise HTTPException(
            status_code=422,
            detail="La convocatoria extraordinaria requiere al menos 24 horas de anticipación (RF-64).",
        )

    quorum_pct = float(cfg.get("quorum_pct", 50))
    forma_voto = str(cfg.get("voto", "PERSONA")).upper()
    if forma_voto not in ("ALICUOTA", "PERSONA"):
        forma_voto = "PERSONA"

    row = db.execute(
        text(
            """INSERT INTO asamblea(
                   proyecto_id, tipo, titulo, fecha_hora, lugar, modalidad,
                   orden_del_dia, estado, quorum_regla_pct, forma_voto, creado_por
               ) VALUES (
                   :pid, :tipo, :titulo, :fh, :lugar, :mod,
                   CAST(:orden AS jsonb), 'CONVOCADA', :qp, :fv, :actor
               ) RETURNING *"""
        ),
        {
            "pid": pid,
            "tipo": payload.tipo,
            "titulo": payload.titulo.strip(),
            "fh": fh,
            "lugar": payload.lugar.strip(),
            "mod": payload.modalidad,
            "orden": json.dumps([item.strip() for item in payload.orden_del_dia if item.strip()]),
            "qp": quorum_pct,
            "fv": forma_voto,
            "actor": user.username,
        },
    ).mappings().first()

    dest_count = db.execute(
        text("SELECT COUNT(*) FROM persona_conjunto WHERE proyecto_id=:pid AND activa=true"),
        {"pid": pid},
    ).scalar_one()

    db.execute(
        text(
            """INSERT INTO asamblea_notificacion(proyecto_id, asamblea_id, tipo, asunto, destinatarios_count, detalle, enviado_por)
               VALUES (:pid, :aid, 'CONVOCATORIA', :asunto, :cnt, :det, :actor)"""
        ),
        {
            "pid": pid,
            "aid": row["id"],
            "asunto": f"Convocatoria {payload.tipo}: {payload.titulo.strip()}",
            "cnt": dest_count,
            "det": f"Fecha: {fh.isoformat()} · Lugar: {payload.lugar}",
            "actor": user.username,
        },
    )
    db.commit()
    return dict(row)


@router.get("/{asamblea_id}")
def detalle_asamblea(
    asamblea_id: UUID,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(require_roles(*VIEW_ROLES)),
):
    pid = get_conjunto_id_scope(user)
    asam = db.execute(
        text("SELECT * FROM asamblea WHERE id=:aid AND proyecto_id=:pid"),
        {"aid": asamblea_id, "pid": pid},
    ).mappings().first()
    if not asam:
        raise HTTPException(status_code=404, detail="Asamblea no encontrada")

    representaciones = db.execute(
        text(
            """SELECT r.*, v.codigo AS vivienda_codigo
               FROM asamblea_representacion r
               JOIN vivienda_sprint1 v ON v.id = r.vivienda_id
               WHERE r.asamblea_id=:aid AND r.proyecto_id=:pid
               ORDER BY r.fecha_recepcion DESC"""
        ),
        {"aid": asamblea_id, "pid": pid},
    ).mappings().all()

    asistencia = db.execute(
        text("SELECT * FROM asamblea_asistencia WHERE asamblea_id=:aid AND proyecto_id=:pid ORDER BY vivienda_codigo"),
        {"aid": asamblea_id, "pid": pid},
    ).mappings().all()

    votaciones_raw = db.execute(
        text("SELECT * FROM asamblea_votacion WHERE asamblea_id=:aid AND proyecto_id=:pid ORDER BY creado_en"),
        {"aid": asamblea_id, "pid": pid},
    ).mappings().all()

    votaciones = []
    for vot in votaciones_raw:
        votos = db.execute(
            text("SELECT * FROM asamblea_voto WHERE votacion_id=:vid ORDER BY registrado_en"),
            {"vid": vot["id"]},
        ).mappings().all()
        favor = sum(float(v["peso"]) for v in votos if v["opcion"] == "A_FAVOR")
        contra = sum(float(v["peso"]) for v in votos if v["opcion"] == "EN_CONTRA")
        abst = sum(float(v["peso"]) for v in votos if v["opcion"] == "ABSTENCION")
        total_peso = favor + contra + abst
        pct_favor = round((favor / total_peso) * 100.0, 2) if total_peso > 0 else 0.0
        votaciones.append({
            **dict(vot),
            "votos": [dict(v) for v in votos] if vot["tipo_votacion"] != "SECRETA" else [],
            "total_votos": len(votos),
            "peso_favor": round(favor, 4),
            "peso_contra": round(contra, 4),
            "peso_abstencion": round(abst, 4),
            "porcentaje_favor": pct_favor,
            "aprobada": total_peso > 0 and pct_favor >= float(vot["mayoria_requerida_pct"]),
        })

    resoluciones = db.execute(
        text("SELECT * FROM asamblea_resolucion WHERE asamblea_id=:aid AND proyecto_id=:pid ORDER BY numero"),
        {"aid": asamblea_id, "pid": pid},
    ).mappings().all()

    acta = db.execute(
        text("SELECT * FROM asamblea_acta WHERE asamblea_id=:aid AND proyecto_id=:pid"),
        {"aid": asamblea_id, "pid": pid},
    ).mappings().first()

    notificaciones = db.execute(
        text("SELECT * FROM asamblea_notificacion WHERE asamblea_id=:aid AND proyecto_id=:pid ORDER BY enviado_en DESC"),
        {"aid": asamblea_id, "pid": pid},
    ).mappings().all()

    return {
        "asamblea": dict(asam),
        "quorum": _calcular_quorum(db, pid, dict(asam)),
        "representaciones": [dict(r) for r in representaciones],
        "asistencia": [dict(a) for a in asistencia],
        "votaciones": votaciones,
        "resoluciones": [dict(r) for r in resoluciones],
        "acta": dict(acta) if acta else None,
        "notificaciones": [dict(n) for n in notificaciones],
    }


@router.patch("/{asamblea_id}")
def modificar_asamblea(
    asamblea_id: UUID,
    payload: AsambleaCambio,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(require_roles(*STAFF_ROLES)),
):
    pid = get_conjunto_id_scope(user)
    asam = db.execute(
        text("SELECT * FROM asamblea WHERE id=:aid AND proyecto_id=:pid"),
        {"aid": asamblea_id, "pid": pid},
    ).mappings().first()
    if not asam:
        raise HTTPException(status_code=404, detail="Asamblea no encontrada")
    if asam["estado"] in ("CANCELADA", "FINALIZADA"):
        raise HTTPException(status_code=409, detail="No se puede modificar una asamblea finalizada o cancelada")
    if asam["estado"] == "SEGUNDA_CONVOCATORIA" and payload.orden_del_dia is not None:
        raise HTTPException(status_code=422, detail="En segunda convocatoria no se puede alterar el orden del día (RN-09)")

    updated = db.execute(
        text(
            """UPDATE asamblea SET
                   titulo = COALESCE(CAST(:titulo AS varchar), titulo),
                   fecha_hora = COALESCE(CAST(:fh AS timestamptz), fecha_hora),
                   lugar = COALESCE(CAST(:lugar AS varchar), lugar),
                   modalidad = COALESCE(CAST(:mod AS varchar), modalidad),
                   orden_del_dia = COALESCE(CAST(:orden AS jsonb), orden_del_dia),
                   motivo_cambio = :motivo
               WHERE id=:aid AND proyecto_id=:pid
               RETURNING *"""
        ),
        {
            "aid": asamblea_id,
            "pid": pid,
            "titulo": payload.titulo.strip() if payload.titulo else None,
            "fh": payload.fecha_hora,
            "lugar": payload.lugar.strip() if payload.lugar else None,
            "mod": payload.modalidad,
            "orden": json.dumps(payload.orden_del_dia) if payload.orden_del_dia is not None else None,
            "motivo": payload.motivo_cambio.strip(),
        },
    ).mappings().first()

    dest_count = db.execute(
        text("SELECT COUNT(*) FROM persona_conjunto WHERE proyecto_id=:pid AND activa=true"),
        {"pid": pid},
    ).scalar_one()
    db.execute(
        text(
            """INSERT INTO asamblea_notificacion(proyecto_id, asamblea_id, tipo, asunto, destinatarios_count, detalle, enviado_por)
               VALUES (:pid, :aid, 'CAMBIO', :asunto, :cnt, :det, :actor)"""
        ),
        {
            "pid": pid,
            "aid": asamblea_id,
            "asunto": f"Modificación de Asamblea: {updated['titulo']}",
            "cnt": dest_count,
            "det": payload.motivo_cambio.strip(),
            "actor": user.username,
        },
    )
    db.commit()
    return dict(updated)


@router.post("/{asamblea_id}/cancelar")
def cancelar_asamblea(
    asamblea_id: UUID,
    payload: CancelacionPayload,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(require_roles(*STAFF_ROLES)),
):
    pid = get_conjunto_id_scope(user)
    updated = db.execute(
        text(
            """UPDATE asamblea SET estado='CANCELADA', motivo_cambio=:motivo
               WHERE id=:aid AND proyecto_id=:pid AND estado <> 'FINALIZADA'
               RETURNING *"""
        ),
        {"aid": asamblea_id, "pid": pid, "motivo": payload.motivo.strip()},
    ).mappings().first()
    if not updated:
        raise HTTPException(status_code=404, detail="Asamblea no encontrada o ya finalizada")
    dest_count = db.execute(
        text("SELECT COUNT(*) FROM persona_conjunto WHERE proyecto_id=:pid AND activa=true"),
        {"pid": pid},
    ).scalar_one()
    db.execute(
        text(
            """INSERT INTO asamblea_notificacion(proyecto_id, asamblea_id, tipo, asunto, destinatarios_count, detalle, enviado_por)
               VALUES (:pid, :aid, 'CANCELACION', :asunto, :cnt, :det, :actor)"""
        ),
        {
            "pid": pid,
            "aid": asamblea_id,
            "asunto": f"Cancelación de Asamblea: {updated['titulo']}",
            "cnt": dest_count,
            "det": payload.motivo.strip(),
            "actor": user.username,
        },
    )
    db.commit()
    return dict(updated)


@router.post("/{asamblea_id}/recordatorio")
def enviar_recordatorio(
    asamblea_id: UUID,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(require_roles(*STAFF_ROLES)),
):
    pid = get_conjunto_id_scope(user)
    asam = db.execute(
        text("SELECT * FROM asamblea WHERE id=:aid AND proyecto_id=:pid"),
        {"aid": asamblea_id, "pid": pid},
    ).mappings().first()
    if not asam:
        raise HTTPException(status_code=404, detail="Asamblea no encontrada")
    if asam["estado"] == "CANCELADA":
        raise HTTPException(status_code=409, detail="Una Asamblea cancelada no puede enviar recordatorios (RF-65).")
    if asam["estado"] == "FINALIZADA":
        raise HTTPException(status_code=409, detail="La Asamblea ya finalizó.")

    dest_count = db.execute(
        text("SELECT COUNT(*) FROM persona_conjunto WHERE proyecto_id=:pid AND activa=true"),
        {"pid": pid},
    ).scalar_one()
    db.execute(
        text("UPDATE asamblea SET recordatorios_enviados = recordatorios_enviados + 1 WHERE id=:aid"),
        {"aid": asamblea_id},
    )
    db.execute(
        text(
            """INSERT INTO asamblea_notificacion(proyecto_id, asamblea_id, tipo, asunto, destinatarios_count, detalle, enviado_por)
               VALUES (:pid, :aid, 'RECORDATORIO', :asunto, :cnt, :det, :actor)"""
        ),
        {
            "pid": pid,
            "aid": asamblea_id,
            "asunto": f"Recordatorio de Asamblea: {asam['titulo']}",
            "cnt": dest_count,
            "det": f"Recordatorio enviado para la fecha {asam['fecha_hora'].isoformat()}",
            "actor": user.username,
        },
    )
    db.commit()
    return {"enviado": True, "destinatarios": dest_count}


@router.post("/{asamblea_id}/representaciones", status_code=status.HTTP_201_CREATED)
def registrar_representacion(
    asamblea_id: UUID,
    payload: RepresentacionNueva,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(require_roles(*STAFF_ROLES)),
):
    pid = get_conjunto_id_scope(user)
    asam = db.execute(
        text("SELECT estado FROM asamblea WHERE id=:aid AND proyecto_id=:pid"),
        {"aid": asamblea_id, "pid": pid},
    ).mappings().first()
    if not asam:
        raise HTTPException(status_code=404, detail="Asamblea no encontrada")
    if asam["estado"] in ("CANCELADA", "FINALIZADA"):
        raise HTTPException(status_code=409, detail="No se aceptan delegaciones en una asamblea cerrada o cancelada")

    try:
        row = db.execute(
            text(
                """INSERT INTO asamblea_representacion(
                       proyecto_id, asamblea_id, vivienda_id, poderdante_nombre,
                       representante_identificacion, representante_nombre, documento_ref
                   ) VALUES (:pid, :aid, :vid, :pod, :rid, :rnom, :doc)
                   RETURNING *"""
            ),
            {
                "pid": pid,
                "aid": asamblea_id,
                "vid": payload.vivienda_id,
                "pod": payload.poderdante_nombre.strip(),
                "rid": payload.representante_identificacion.strip(),
                "rnom": payload.representante_nombre.strip(),
                "doc": payload.documento_ref.strip(),
            },
        ).mappings().first()
        db.commit()
        return dict(row)
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Cada persona puede llevar una sola representación por Asamblea y cada vivienda una sola delegación (RF-66).",
        )


@router.post("/{asamblea_id}/asistencia")
async def registrar_asistencia(
    asamblea_id: UUID,
    payload: AsistenciaPayload,
    request: Request,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(require_roles(*STAFF_ROLES)),
):
    pid = get_conjunto_id_scope(user)
    asam = db.execute(
        text("SELECT * FROM asamblea WHERE id=:aid AND proyecto_id=:pid"),
        {"aid": asamblea_id, "pid": pid},
    ).mappings().first()
    if not asam:
        raise HTTPException(status_code=404, detail="Asamblea no encontrada")
    viv = db.execute(
        text("SELECT id, codigo, alicuota_pct FROM vivienda_sprint1 WHERE id=:vid AND proyecto_id=:pid"),
        {"vid": payload.vivienda_id, "pid": pid},
    ).mappings().first()
    if not viv:
        raise HTTPException(status_code=404, detail="Vivienda no encontrada en este conjunto")

    eleg = await _check_elegibilidad_vivienda(request, payload.vivienda_id)
    al_dia = bool(eleg.get("puedeVotar", True))

    row = db.execute(
        text(
            """INSERT INTO asamblea_asistencia(
                   proyecto_id, asamblea_id, vivienda_id, vivienda_codigo, asistente_nombre,
                   tipo_asistencia, representacion_id, alicuota_pct, al_dia, justificacion_motivo
               ) VALUES (:pid, :aid, :vid, :cod, :nom, :tipo, :rep, :ali, :aldia, :just)
               ON CONFLICT (asamblea_id, vivienda_id) DO UPDATE SET
                   asistente_nombre = EXCLUDED.asistente_nombre,
                   tipo_asistencia = EXCLUDED.tipo_asistencia,
                   representacion_id = EXCLUDED.representacion_id,
                   al_dia = EXCLUDED.al_dia,
                   justificacion_motivo = EXCLUDED.justificacion_motivo,
                   hora_registro = now()
               RETURNING *"""
        ),
        {
            "pid": pid,
            "aid": asamblea_id,
            "vid": payload.vivienda_id,
            "cod": viv["codigo"],
            "nom": payload.asistente_nombre.strip(),
            "tipo": payload.tipo_asistencia,
            "rep": payload.representacion_id,
            "ali": viv["alicuota_pct"],
            "aldia": al_dia,
            "just": payload.justificacion_motivo.strip() if payload.justificacion_motivo else None,
        },
    ).mappings().first()
    db.commit()
    return {"registro": dict(row), "quorum": _calcular_quorum(db, pid, dict(asam))}


@router.post("/{asamblea_id}/instalar")
def instalar_asamblea(
    asamblea_id: UUID,
    payload: InstalarPayload,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(require_roles(*STAFF_ROLES)),
):
    pid = get_conjunto_id_scope(user)
    asam = db.execute(
        text("SELECT * FROM asamblea WHERE id=:aid AND proyecto_id=:pid"),
        {"aid": asamblea_id, "pid": pid},
    ).mappings().first()
    if not asam:
        raise HTTPException(status_code=404, detail="Asamblea no encontrada")
    if asam["estado"] in ("CANCELADA", "FINALIZADA"):
        raise HTTPException(status_code=409, detail="La asamblea no puede instalarse en su estado actual")

    q = _calcular_quorum(db, pid, dict(asam))
    if payload.convocatoria == "PRIMERA" and not q["cumple_primera_convocatoria"]:
        raise HTTPException(
            status_code=409,
            detail=f"Quórum insuficiente ({q['porcentaje_actual']}% < {q['quorum_requerido_pct']}%). Habilite segunda convocatoria (RN-09).",
        )
    if payload.convocatoria == "SEGUNDA" and not q["puede_segunda_convocatoria"]:
        raise HTTPException(status_code=409, detail="Debe existir al menos un asistente para instalar en segunda convocatoria.")

    nuevo_estado = "EN_CURSO" if payload.convocatoria == "PRIMERA" else "SEGUNDA_CONVOCATORIA"
    updated = db.execute(
        text("UPDATE asamblea SET estado=:est WHERE id=:aid RETURNING *"),
        {"est": nuevo_estado, "aid": asamblea_id},
    ).mappings().first()
    db.commit()
    return {"asamblea": dict(updated), "quorum": q}


@router.post("/{asamblea_id}/votaciones", status_code=status.HTTP_201_CREATED)
def crear_votacion(
    asamblea_id: UUID,
    payload: VotacionNueva,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(require_roles(*STAFF_ROLES)),
):
    pid = get_conjunto_id_scope(user)
    asam = db.execute(
        text("SELECT estado FROM asamblea WHERE id=:aid AND proyecto_id=:pid"),
        {"aid": asamblea_id, "pid": pid},
    ).mappings().first()
    if not asam:
        raise HTTPException(status_code=404, detail="Asamblea no encontrada")
    if asam["estado"] not in ("EN_CURSO", "SEGUNDA_CONVOCATORIA"):
        raise HTTPException(status_code=409, detail="Instale la asamblea antes de abrir votaciones.")

    row = db.execute(
        text(
            """INSERT INTO asamblea_votacion(proyecto_id, asamblea_id, mocion, tipo_votacion, mayoria_requerida_pct)
               VALUES (:pid, :aid, :moc, :tv, :maj) RETURNING *"""
        ),
        {"pid": pid, "aid": asamblea_id, "moc": payload.mocion.strip(), "tv": payload.tipo_votacion, "maj": payload.mayoria_requerida_pct},
    ).mappings().first()
    db.commit()
    return dict(row)


@router.post("/{asamblea_id}/votaciones/{votacion_id}/votar")
async def emitir_voto(
    asamblea_id: UUID,
    votacion_id: UUID,
    payload: VotoPayload,
    request: Request,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(require_roles(*STAFF_ROLES)),
):
    pid = get_conjunto_id_scope(user)
    asam = db.execute(
        text("SELECT * FROM asamblea WHERE id=:aid AND proyecto_id=:pid"),
        {"aid": asamblea_id, "pid": pid},
    ).mappings().first()
    if not asam:
        raise HTTPException(status_code=404, detail="Asamblea no encontrada")
    vot = db.execute(
        text("SELECT * FROM asamblea_votacion WHERE id=:vid AND asamblea_id=:aid"),
        {"vid": votacion_id, "aid": asamblea_id},
    ).mappings().first()
    if not vot or vot["estado"] != "ABIERTA":
        raise HTTPException(status_code=409, detail="La votación no existe o ya está cerrada.")

    asis = db.execute(
        text(
            """SELECT * FROM asamblea_asistencia
               WHERE asamblea_id=:aid AND vivienda_id=:vid AND tipo_asistencia IN ('TITULAR','REPRESENTANTE')"""
        ),
        {"aid": asamblea_id, "vid": payload.vivienda_id},
    ).mappings().first()
    if not asis:
        raise HTTPException(status_code=409, detail="La vivienda debe estar registrada como asistente para votar.")

    # RN-04 / RF-68 / RF-31: Solo votan quienes están al día y sin restricción
    eleg = await _check_elegibilidad_vivienda(request, payload.vivienda_id)
    if not eleg.get("puedeVotar", True):
        raise HTTPException(
            status_code=409,
            detail="La vivienda mantiene deuda o restricción por mora y no puede ejercer derecho a voto (RN-04 / RF-68).",
        )

    peso = float(asis["alicuota_pct"]) if asam["forma_voto"] == "ALICUOTA" else 1.0
    row = db.execute(
        text(
            """INSERT INTO asamblea_voto(votacion_id, vivienda_id, vivienda_codigo, votante_nombre, opcion, peso)
               VALUES (:vot, :vid, :cod, :nom, :op, :peso)
               ON CONFLICT (votacion_id, vivienda_id) DO UPDATE SET opcion=EXCLUDED.opcion, registrado_en=now()
               RETURNING *"""
        ),
        {
            "vot": votacion_id,
            "vid": payload.vivienda_id,
            "cod": asis["vivienda_codigo"],
            "nom": payload.votante_nombre.strip(),
            "op": payload.opcion,
            "peso": peso,
        },
    ).mappings().first()
    db.commit()
    return dict(row)


@router.post("/{asamblea_id}/resoluciones", status_code=status.HTTP_201_CREATED)
def registrar_resolucion(
    asamblea_id: UUID,
    payload: ResolucionNueva,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(require_roles(*STAFF_ROLES)),
):
    pid = get_conjunto_id_scope(user)
    if not db.execute(text("SELECT 1 FROM asamblea WHERE id=:aid AND proyecto_id=:pid"), {"aid": asamblea_id, "pid": pid}).first():
        raise HTTPException(status_code=404, detail="Asamblea no encontrada")
    num = db.execute(
        text("SELECT COALESCE(MAX(numero), 0) + 1 FROM asamblea_resolucion WHERE asamblea_id=:aid"),
        {"aid": asamblea_id},
    ).scalar_one()
    row = db.execute(
        text(
            """INSERT INTO asamblea_resolucion(proyecto_id, asamblea_id, numero, descripcion, responsable, fecha_cumplimiento)
               VALUES (:pid, :aid, :num, :desc, :resp, :fc) RETURNING *"""
        ),
        {
            "pid": pid,
            "aid": asamblea_id,
            "num": num,
            "desc": payload.descripcion.strip(),
            "resp": payload.responsable.strip(),
            "fc": payload.fecha_cumplimiento,
        },
    ).mappings().first()
    db.commit()
    return dict(row)


@router.post("/{asamblea_id}/acta", status_code=status.HTTP_201_CREATED)
def generar_acta(
    asamblea_id: UUID,
    payload: ActaNueva,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(require_roles(*STAFF_ROLES)),
):
    pid = get_conjunto_id_scope(user)
    asam = db.execute(
        text("SELECT * FROM asamblea WHERE id=:aid AND proyecto_id=:pid"),
        {"aid": asamblea_id, "pid": pid},
    ).mappings().first()
    if not asam:
        raise HTTPException(status_code=404, detail="Asamblea no encontrada")

    seq = db.execute(text("SELECT COUNT(*) + 1 FROM asamblea_acta WHERE proyecto_id=:pid"), {"pid": pid}).scalar_one()
    numero = f"ACTA-{datetime.now().year}-{seq:03d}"

    row = db.execute(
        text(
            """INSERT INTO asamblea_acta(proyecto_id, asamblea_id, numero_acta, resumen, observaciones, estado, creado_por)
               VALUES (:pid, :aid, :num, :res, :obs, 'PENDIENTE_APROBACION', :actor)
               ON CONFLICT (asamblea_id) DO UPDATE SET resumen=EXCLUDED.resumen, observaciones=EXCLUDED.observaciones
               RETURNING *"""
        ),
        {
            "pid": pid,
            "aid": asamblea_id,
            "num": numero,
            "res": payload.resumen.strip(),
            "obs": payload.observaciones.strip() if payload.observaciones else None,
            "actor": user.username,
        },
    ).mappings().first()
    db.execute(text("UPDATE asamblea SET estado='FINALIZADA' WHERE id=:aid"), {"aid": asamblea_id})
    db.commit()
    return dict(row)


@router.patch("/actas/{acta_id}/firmar")
def firmar_acta(
    acta_id: UUID,
    rol_firma: Literal["PRESIDENTE", "SECRETARIO"],
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(require_roles("ADMIN", "PRESIDENTE", "SECRETARIO")),
):
    pid = get_conjunto_id_scope(user)
    if rol_firma == "PRESIDENTE":
        sql = "UPDATE asamblea_acta SET firma_presidente=:actor, firma_presidente_en=now() WHERE id=:id AND proyecto_id=:pid RETURNING *"
    else:
        sql = "UPDATE asamblea_acta SET firma_secretario=:actor, firma_secretario_en=now() WHERE id=:id AND proyecto_id=:pid RETURNING *"
    row = db.execute(text(sql), {"actor": user.username, "id": acta_id, "pid": pid}).mappings().first()
    if not row:
        raise HTTPException(status_code=404, detail="Acta no encontrada")
    db.commit()
    return dict(row)


@router.patch("/actas/{acta_id}/aprobar")
def aprobar_acta(
    acta_id: UUID,
    payload: AprobarActaPayload,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(require_roles(*STAFF_ROLES)),
):
    pid = get_conjunto_id_scope(user)
    acta = db.execute(
        text("SELECT * FROM asamblea_acta WHERE id=:id AND proyecto_id=:pid"),
        {"id": acta_id, "pid": pid},
    ).mappings().first()
    if not acta:
        raise HTTPException(status_code=404, detail="Acta no encontrada")
    if acta["asamblea_id"] == payload.aprobada_en_asamblea_id:
        raise HTTPException(status_code=422, detail="El acta debe aprobarse en una Asamblea posterior (RN-10).")
    if not acta["firma_presidente"] or not acta["firma_secretario"]:
        raise HTTPException(status_code=409, detail="El acta requiere firma del Presidente y Secretario antes de aprobarse (RN-10).")

    updated = db.execute(
        text(
            """UPDATE asamblea_acta
               SET estado='APROBADA', aprobada_en_asamblea_id=:next_id, aprobada_en=now()
               WHERE id=:id AND proyecto_id=:pid RETURNING *"""
        ),
        {"id": acta_id, "pid": pid, "next_id": payload.aprobada_en_asamblea_id},
    ).mappings().first()
    db.commit()
    return dict(updated)


@router.post("/{asamblea_id}/multas-inasistencia")
async def generar_multas_inasistencia(
    asamblea_id: UUID,
    payload: MultaInasistenciaPayload,
    request: Request,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(require_roles("ADMIN", "PRESIDENTE", "SECRETARIO")),
):
    """RF-70: Genera multas a viviendas que no asistieron ni enviaron representante ni tienen justificación."""
    pid = get_conjunto_id_scope(user)
    asam = db.execute(
        text("SELECT * FROM asamblea WHERE id=:aid AND proyecto_id=:pid"),
        {"aid": asamblea_id, "pid": pid},
    ).mappings().first()
    if not asam:
        raise HTTPException(status_code=404, detail="Asamblea no encontrada")

    ausentes = db.execute(
        text(
            """SELECT v.id, v.codigo
               FROM vivienda_sprint1 v
               WHERE v.proyecto_id=:pid AND v.activa=true
                 AND NOT EXISTS (
                     SELECT 1 FROM asamblea_asistencia a
                     WHERE a.asamblea_id=:aid AND a.vivienda_id=v.id
                       AND a.tipo_asistencia IN ('TITULAR', 'REPRESENTANTE', 'JUSTIFICADO')
                 )
               ORDER BY v.codigo"""
        ),
        {"pid": pid, "aid": asamblea_id},
    ).mappings().all()

    auth = request.headers.get("authorization", "")
    generadas = []
    for viv in ausentes:
        try:
            resp = await request.app.state.finances_service_client.post(
                "/api/v1/sprint2/cargos-externos",
                headers={"Authorization": auth},
                json={
                    "viviendaId": str(viv["id"]),
                    "unitCode": viv["codigo"],
                    "residentName": f"Inasistencia Asamblea {asam['titulo']}",
                    "tipo": "MULTA",
                    "monto": payload.monto,
                    "rubroCodigo": "ING-06",
                },
                timeout=5.0,
            )
            if resp.status_code in (200, 201):
                generadas.append({"vivienda": viv["codigo"], "obligacion_id": resp.json().get("id")})
        except httpx.RequestError:
            continue

    return {"asamblea": asam["titulo"], "ausentes_detectados": len(ausentes), "multas_generadas": generadas}
