from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from app.api.deps import get_db
from app.api.v1.endpoints.properties import get_conjunto_id_scope
from app.schemas.auth import AuthenticatedUser
from app.schemas.catastro import PersonaNueva, TitularidadesIniciales, ViviendaNueva
from app.security.dependencies import require_roles

router = APIRouter(prefix='/catastro', tags=['Viviendas y copropietarios'])
LECTURA = ('ADMIN', 'PRESIDENTE', 'SECRETARIO', 'TESORERO', 'RESIDENTE')


def _conflicto(db: Session):
    db.rollback()
    raise HTTPException(status_code=409, detail='Los datos entran en conflicto con registros existentes o pertenecen a otro conjunto')


@router.get('/viviendas')
def viviendas(db: Session = Depends(get_db), user: AuthenticatedUser = Depends(require_roles(*LECTURA))):
    proyecto = get_conjunto_id_scope(user)
    restringido = not bool(set(user.roles) & {'ADMIN', 'PRESIDENTE', 'SECRETARIO', 'TESORERO'})
    rows = db.execute(text('''SELECT v.* FROM vivienda_sprint1 v
      WHERE v.proyecto_id=:proyecto AND (:restringido = false OR EXISTS (
        SELECT 1 FROM persona_conjunto p
        LEFT JOIN titularidad_sprint1 t ON t.persona_id=p.id AND t.proyecto_id=p.proyecto_id AND t.fecha_fin IS NULL
        LEFT JOIN ocupacion_sprint1 o ON o.persona_id=p.id AND o.proyecto_id=p.proyecto_id AND o.fecha_fin IS NULL
        WHERE p.proyecto_id=v.proyecto_id AND p.usuario_id=:usuario AND p.activa
        AND (t.vivienda_id=v.id OR o.vivienda_id=v.id))) ORDER BY v.codigo'''),
        {'proyecto': proyecto, 'restringido': restringido, 'usuario': user.userId}).mappings().all()
    return [dict(row) for row in rows]


@router.post('/viviendas', status_code=status.HTTP_201_CREATED)
def crear_vivienda(payload: ViviendaNueva, db: Session = Depends(get_db), user: AuthenticatedUser = Depends(require_roles('ADMIN'))):
    proyecto = get_conjunto_id_scope(user)
    desarrollo = db.execute(text('SELECT tipo_desarrollo FROM proyecto_habitacional WHERE id=:id FOR UPDATE'), {'id': proyecto}).scalar_one_or_none()
    if not desarrollo:
        raise HTTPException(status_code=404, detail='Configure primero el conjunto')
    if (desarrollo, payload.tipo) not in [('HORIZONTAL', 'CASA'), ('VERTICAL', 'DEPARTAMENTO')]:
        raise HTTPException(status_code=422, detail='El tipo de vivienda no corresponde al desarrollo')
    total = db.execute(text('SELECT COALESCE(SUM(alicuota_pct),0) FROM vivienda_sprint1 WHERE proyecto_id=:id AND activa'), {'id': proyecto}).scalar_one()
    if total + payload.alicuota_pct > 100:
        raise HTTPException(status_code=422, detail='La suma de alícuotas no puede superar 100 %')
    try:
        row = db.execute(text('''INSERT INTO vivienda_sprint1 (proyecto_id,codigo,tipo,ubicacion,area_m2,alicuota_pct)
          VALUES (:proyecto,:codigo,:tipo,:ubicacion,:area_m2,:alicuota_pct) RETURNING *'''), {'proyecto':proyecto, **payload.model_dump()}).mappings().one()
        db.commit()
        return dict(row)
    except IntegrityError: _conflicto(db)


@router.get('/alicuotas')
def verificar_alicuotas(db: Session = Depends(get_db), user: AuthenticatedUser = Depends(require_roles('ADMIN', 'PRESIDENTE', 'TESORERO'))):
    total = db.execute(text('SELECT COALESCE(SUM(alicuota_pct),0) FROM vivienda_sprint1 WHERE proyecto_id=:id AND activa'), {'id':get_conjunto_id_scope(user)}).scalar_one()
    return {'total': total, 'completa': total == 100}


@router.get('/personas')
def personas(db: Session = Depends(get_db), user: AuthenticatedUser = Depends(require_roles('ADMIN','PRESIDENTE','SECRETARIO','TESORERO'))):
    rows = db.execute(text('SELECT * FROM persona_conjunto WHERE proyecto_id=:id ORDER BY nombres'), {'id':get_conjunto_id_scope(user)}).mappings().all()
    return [dict(row) for row in rows]


@router.post('/personas', status_code=status.HTTP_201_CREATED)
def crear_persona(payload: PersonaNueva, db: Session = Depends(get_db), user: AuthenticatedUser = Depends(require_roles('ADMIN','SECRETARIO'))):
    try:
        row = db.execute(text('''INSERT INTO persona_conjunto (proyecto_id,identificacion,nombres,telefono,correo)
          VALUES (:proyecto,:identificacion,:nombres,:telefono,:correo) RETURNING *'''),
          {'proyecto':get_conjunto_id_scope(user), **payload.model_dump()}).mappings().one()
        db.commit()
        return dict(row)
    except IntegrityError: _conflicto(db)


@router.post('/viviendas/{vivienda_id}/titularidades', status_code=status.HTTP_201_CREATED)
def crear_titularidades(vivienda_id: UUID, payload: TitularidadesIniciales, db: Session = Depends(get_db), user: AuthenticatedUser = Depends(require_roles('ADMIN'))):
    proyecto = get_conjunto_id_scope(user)
    vivienda = db.execute(text('SELECT id FROM vivienda_sprint1 WHERE id=:id AND proyecto_id=:proyecto AND activa FOR UPDATE'), {'id':vivienda_id,'proyecto':proyecto}).first()
    if not vivienda: raise HTTPException(status_code=404, detail='Vivienda no encontrada')
    if db.execute(text('SELECT 1 FROM titularidad_sprint1 WHERE vivienda_id=:id AND fecha_fin IS NULL'), {'id':vivienda_id}).first():
        raise HTTPException(status_code=409, detail='La vivienda ya tiene titularidad; use transferencia con verificación de saldo')
    try:
        for titular in payload.titulares:
            db.execute(text('''INSERT INTO titularidad_sprint1 (proyecto_id,vivienda_id,persona_id,porcentaje,mandatario,fecha_inicio)
              VALUES (:proyecto,:vivienda,:persona,:porcentaje,:mandatario,:fecha)'''),
              {'proyecto':proyecto,'vivienda':vivienda_id,'persona':titular.persona_id,'porcentaje':titular.porcentaje,'mandatario':titular.mandatario,'fecha':payload.fecha_inicio})
        db.commit()
    except IntegrityError: _conflicto(db)
    return {'vivienda_id': vivienda_id, 'titulares': len(payload.titulares)}
