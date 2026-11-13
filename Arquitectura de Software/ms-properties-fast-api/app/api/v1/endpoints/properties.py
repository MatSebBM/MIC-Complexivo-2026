from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from typing import List, Any
from app.db.session import get_db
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

router = APIRouter(prefix="/properties", tags=["Propiedades - MER Sprint 1"])

@router.get("/proyectos", response_model=List[Any])
def list_proyectos(
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
):
    """Consulta proyectos habitacionales (conjuntos) del MER."""
    return db.query(ProyectoHabitacional).all()


@router.get("/unidades-inmobiliarias", response_model=List[Any])
def list_unidades_inmobiliarias(
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
):
    """Consulta unidades inmobiliarias registradas según el MER de 10 tablas."""
    unidades = db.query(UnidadInmobiliaria).all()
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
        })
    return results


@router.get("/titularidades", response_model=List[Any])
def list_titularidades(
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
):
    """Consulta propietarios y porcentaje de titularidad según el MER."""
    titulares = db.query(Titularidad).all()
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
        })
    return results


@router.get("/anexos", response_model=List[Any])
def list_anexos(
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
):
    """Consulta parqueaderos y bodegas del conjunto."""
    return db.query(Anexo).all()


@router.get("/areas-comunes", response_model=List[Any])
def list_areas_comunes(
    db: Session = Depends(get_db),
    current_user: AuthenticatedUser = Depends(get_current_user),
):
    """Consulta instalaciones y áreas comunes del conjunto."""
    return db.query(AreaComun).all()
