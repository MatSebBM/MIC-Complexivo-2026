from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import List, Any
from app.api.deps import get_db
from app.models.mer_sprint1 import (
    ProyectoHabitacional,
    Etapa,
    Manzana,
    BloqueTorre,
    PisoNivel,
    UnidadInmobiliaria,
    Persona,
    Titularidad,
    Anexo,
    AreaComun,
)
from app.security.dependencies import get_current_user
from app.schemas.auth import AuthenticatedUser
from app.security.roles import READ_ROLES, ROLE_RESIDENTE, ROLE_CLIENT

router = APIRouter(prefix="/properties", tags=["Propiedades - MER Sprint 1"])

def to_dict(obj: Any) -> dict:
    if hasattr(obj, "__table__"):
        res = {}
        for c in obj.__table__.columns:
            val = getattr(obj, c.name)
            if hasattr(val, "__float__"):
                res[c.name] = float(val)
            elif hasattr(val, "isoformat"):
                res[c.name] = val.isoformat()
            else:
                res[c.name] = val
        return res
    return dict(obj)

def get_conjunto_id_scope(current_user: AuthenticatedUser) -> int:
    if current_user.activeConjunto:
        return current_user.activeConjunto.id
    return 1

@router.get("/proyectos", response_model=List[Any])
def list_proyectos(
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
):
    """Consulta proyectos habitacionales (conjuntos) según alcance del usuario."""
    conjunto_id = get_conjunto_id_scope(current_user)
    proyectos = db.query(ProyectoHabitacional).filter(ProyectoHabitacional.id == conjunto_id).all()
    return [to_dict(p) for p in proyectos]


@router.get("/unidades-inmobiliarias", response_model=List[Any])
def list_unidades_inmobiliarias(
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
):
    """Consulta unidades inmobiliarias respetando el alcance del conjunto y rol.
    Si el rol es RESIDENTE, se limita a las unidades donde figure como titular.
    """
    conjunto_id = get_conjunto_id_scope(current_user)
    is_residente = any(r in [ROLE_RESIDENTE, ROLE_CLIENT] for r in current_user.roles) and not any(
        r in ["ADMIN", "PRESIDENTE", "SECRETARIO", "TESORERO"] for r in current_user.roles
    )

    query = db.query(UnidadInmobiliaria).filter(
        UnidadInmobiliaria.manzana_etapa_proyecto_habitacional_id == conjunto_id
    )

    if is_residente:
        # Filtrar únicamente unidades vinculadas por titularidad
        persona = db.query(Persona).filter(Persona.correo == current_user.email.lower()).first()
        if not persona:
            return []
        
        owned_unit_ids = [
            t.unidad_inmobiliaria_id
            for t in db.query(Titularidad).filter(Titularidad.persona_id == persona.id).all()
        ]
        query = query.filter(UnidadInmobiliaria.id.in_(owned_unit_ids))

    unidades = query.all()
    results = []
    for u in unidades:
        results.append({
            "id": u.id,
            "codigo": u.codigo,
            "tipo_unidad": u.tipo_unidad,
            "area_m2": float(u.area_m2),
            "alicuota_pct": float(u.alicuota_pct),
            "manzana_id": u.manzana_id,
            "piso_nivel_id": u.piso_nivel_id,
            "proyecto_id": u.manzana_etapa_proyecto_habitacional_id,
        })
    return results


@router.get("/titularidades", response_model=List[Any])
def list_titularidades(
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
):
    """Consulta propietarios y porcentaje de titularidad según el MER."""
    conjunto_id = get_conjunto_id_scope(current_user)
    is_residente = any(r in [ROLE_RESIDENTE, ROLE_CLIENT] for r in current_user.roles) and not any(
        r in ["ADMIN", "PRESIDENTE", "SECRETARIO", "TESORERO"] for r in current_user.roles
    )

    query = db.query(Titularidad).filter(
        Titularidad.unidad_inmobiliaria_manzana_etapa_proyecto_habitacional_id == conjunto_id
    )

    if is_residente:
        persona = db.query(Persona).filter(Persona.correo == current_user.email.lower()).first()
        if not persona:
            return []
        query = query.filter(Titularidad.persona_id == persona.id)

    titulares = query.all()
    results = []
    for t in titulares:
        results.append({
            "id": t.id,
            "porcentaje": float(t.porcentaje),
            "fecha_inicio": str(t.fecha_inicio),
            "fecha_fin": str(t.fecha_fin) if t.fecha_fin else None,
            "unidad_inmobiliaria_id": t.unidad_inmobiliaria_id,
            "persona_id": t.persona_id,
            "persona_nombres": t.persona.nombres if t.persona else None,
            "persona_identificacion": t.persona.identificacion if t.persona else None,
            "brecha_inquilino": "Ausencia de ocupacion en el MER de 10 tablas",
        })
    return results


@router.get("/anexos", response_model=List[Any])
def list_anexos(
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
):
    """Consulta parqueaderos y bodegas del conjunto activo."""
    conjunto_id = get_conjunto_id_scope(current_user)
    anexos = db.query(Anexo).filter(Anexo.proyecto_habitacional_id == conjunto_id).all()
    return [to_dict(a) for a in anexos]


@router.get("/export-dump")
def export_dump(
    conjunto_id: int = 1,
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
):
    """Exporta el volcado completo de propiedades para el respaldo coherente (RF-84)."""
    # Consulta de las 10 tablas del MER
    proyectos = db.query(ProyectoHabitacional).filter(ProyectoHabitacional.id == conjunto_id).all()
    etapas = db.query(Etapa).filter(Etapa.proyecto_habitacional_id == conjunto_id).all()
    manzanas = db.query(Manzana).filter(Manzana.etapa_proyecto_habitacional_id == conjunto_id).all()
    bloques = db.query(BloqueTorre).filter(BloqueTorre.manzana_etapa_proyecto_habitacional_id == conjunto_id).all()
    pisos = db.query(PisoNivel).filter(PisoNivel.bloque_torre_manzana_etapa_proyecto_habitacional_id == conjunto_id).all()
    unidades = db.query(UnidadInmobiliaria).filter(UnidadInmobiliaria.manzana_etapa_proyecto_habitacional_id == conjunto_id).all()
    titularidades = db.query(Titularidad).filter(Titularidad.unidad_inmobiliaria_manzana_etapa_proyecto_habitacional_id == conjunto_id).all()
    anexos = db.query(Anexo).filter(Anexo.proyecto_habitacional_id == conjunto_id).all()
    areas_comunes = db.query(AreaComun).filter(AreaComun.proyecto_habitacional_id == conjunto_id).all()
    personas = db.query(Persona).all()

    # Tablas de resguardo histórico
    legacy_occupancies = []
    legacy_vehicles = []
    try:
        from sqlalchemy import text
        res_occ = db.execute(text("SELECT id, unit_id, estado_vivienda, inquilino_nombre, inquilino_identificacion, inquilino_telefono, inquilino_email, contrato_inicio, contrato_fin, monto_garantia, monto_alquiler, observaciones, vigente FROM legacy_occupancies")).mappings().all()
        legacy_occupancies = [dict(r) for r in res_occ]
        
        res_veh = db.execute(text("SELECT id, unit_id, placa, marca, modelo, color, tag_garita, es_residente_principal, activo FROM legacy_vehicles")).mappings().all()
        legacy_vehicles = [dict(r) for r in res_veh]
    except Exception:
        pass

    return {
        "conjunto_id": conjunto_id,
        "proyectos": [{"id": p.id, "nombre": p.nombre, "tipo_proyecto": p.tipo_proyecto, "tipo_desarrollo": p.tipo_desarrollo, "regimen_propiedad": p.regimen_propiedad} for p in proyectos],
        "etapas": [{"id": e.id, "codigo": e.codigo, "nombre": e.nombre, "proyecto_habitacional_id": e.proyecto_habitacional_id} for e in etapas],
        "manzanas": [{"id": m.id, "codigo": m.codigo, "etapa_id": m.etapa_id} for m in manzanas],
        "bloques": [{"id": b.id, "codigo": b.codigo, "manzana_id": b.manzana_id} for b in bloques],
        "pisos": [{"id": p.id, "numero_nivel": p.numero_nivel, "bloque_torre_id": p.bloque_torre_id} for p in pisos],
        "unidades": [{"id": u.id, "codigo": u.codigo, "tipo_unidad": u.tipo_unidad, "area_m2": float(u.area_m2), "alicuota_pct": float(u.alicuota_pct), "manzana_id": u.manzana_id, "piso_nivel_id": u.piso_nivel_id} for u in unidades],
        "personas": [{"id": pe.id, "identificacion": pe.identificacion, "nombres": pe.nombres, "correo": pe.correo} for pe in personas],
        "titularidades": [{"id": t.id, "porcentaje": float(t.porcentaje), "fecha_inicio": str(t.fecha_inicio), "fecha_fin": str(t.fecha_fin) if t.fecha_fin else None, "unidad_inmobiliaria_id": t.unidad_inmobiliaria_id, "persona_id": t.persona_id} for t in titulares],
        "anexos": [{"id": a.id, "codigo": a.codigo, "tipo": a.tipo, "proyecto_habitacional_id": a.proyecto_habitacional_id} for a in anexos],
        "areas_comunes": [{"id": ac.id, "nombre": ac.nombre, "tipo": ac.tipo, "proyecto_habitacional_id": ac.proyecto_habitacional_id} for ac in areas_comunes],
        "legacy_occupancies": legacy_occupancies,
        "legacy_vehicles": legacy_vehicles,
    }


@router.get("/areas-comunes", response_model=List[Any])
def list_areas_comunes(
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
):
    """Consulta instalaciones y áreas comunes del conjunto activo."""
    conjunto_id = get_conjunto_id_scope(current_user)
    areas = db.query(AreaComun).filter(AreaComun.proyecto_habitacional_id == conjunto_id).all()
    return [to_dict(ac) for ac in areas]
