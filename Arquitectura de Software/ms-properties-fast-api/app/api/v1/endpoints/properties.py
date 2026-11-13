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
    raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="No hay un conjunto activo autorizado")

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
    # Deshabilitado hasta que la exportación sea coherente y filtre todos los datos.
    raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                        detail="La exportación de respaldos aún no está disponible")


@router.get("/areas-comunes", response_model=List[Any])
def list_areas_comunes(
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
):
    """Consulta instalaciones y áreas comunes del conjunto activo."""
    conjunto_id = get_conjunto_id_scope(current_user)
    areas = db.query(AreaComun).filter(AreaComun.proyecto_habitacional_id == conjunto_id).all()
    return [to_dict(ac) for ac in areas]
