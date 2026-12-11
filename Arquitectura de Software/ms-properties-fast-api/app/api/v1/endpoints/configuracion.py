from datetime import date
import httpx
from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api.deps import get_db
from app.schemas.auth import AuthenticatedUser
from app.schemas.conjunto import DatosProyecto, VersionParametros
from app.security.dependencies import require_roles
from app.api.v1.endpoints.properties import get_conjunto_id_scope

router = APIRouter(prefix='/configuracion', tags=['Configuración del conjunto'])


def _next_month(today: date) -> date:
    return date(today.year + (today.month == 12), 1 if today.month == 12 else today.month + 1, 1)


@router.get('')
def consultar(db: Session = Depends(get_db), user: AuthenticatedUser = Depends(require_roles('ADMIN', 'PRESIDENTE', 'SECRETARIO', 'TESORERO'))):
    proyecto_id = get_conjunto_id_scope(user)
    proyecto = db.execute(text('SELECT id, nombre, direccion, representante_legal, reglamento, tipo_proyecto, tipo_desarrollo, regimen_propiedad FROM proyecto_habitacional WHERE id = :id'), {'id': proyecto_id}).mappings().first()
    if not proyecto:
        raise HTTPException(status_code=404, detail='El conjunto aún no está configurado')
    versiones = db.execute(text('SELECT id, vigente_desde, datos, creado_por, creado_en FROM configuracion_conjunto WHERE proyecto_id = :id ORDER BY vigente_desde DESC'), {'id': proyecto_id}).mappings().all()
    return {'proyecto': dict(proyecto), 'versiones': [dict(v) for v in versiones]}


@router.put('/proyecto')
async def guardar_proyecto(
    payload: DatosProyecto,
    request: Request,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(require_roles('ADMIN')),
):
    proyecto_id = get_conjunto_id_scope(user)
    params = payload.model_dump() | {'id': proyecto_id}
    db.execute(text('''INSERT INTO proyecto_habitacional
       (id, nombre, direccion, representante_legal, reglamento, tipo_proyecto, tipo_desarrollo, regimen_propiedad)
       VALUES (:id, :nombre, :direccion, :representante_legal, :reglamento, :tipo_proyecto, :tipo_desarrollo, :regimen_propiedad)
       ON CONFLICT (id) DO UPDATE SET nombre=EXCLUDED.nombre, direccion=EXCLUDED.direccion,
       representante_legal=EXCLUDED.representante_legal, reglamento=EXCLUDED.reglamento,
       tipo_proyecto=EXCLUDED.tipo_proyecto, tipo_desarrollo=EXCLUDED.tipo_desarrollo, regimen_propiedad=EXCLUDED.regimen_propiedad'''), params)
    db.commit()
    authorization = request.headers.get('authorization', '')
    user_client = getattr(request.app.state, 'user_service_client', None)
    if user_client is not None and authorization.lower().startswith('bearer '):
        try:
            await user_client.patch(
                '/api/v1/auth/active-conjunto',
                json={'nombre': payload.nombre, 'direccion': payload.direccion},
                headers={'Authorization': authorization},
            )
        except httpx.RequestError:
            pass
    return {'id': proyecto_id, **payload.model_dump()}


@router.post('/parametros', status_code=status.HTTP_201_CREATED)
def registrar_parametros(payload: VersionParametros, db: Session = Depends(get_db), user: AuthenticatedUser = Depends(require_roles('ADMIN'))):
    proyecto_id = get_conjunto_id_scope(user)
    if not db.execute(text('SELECT 1 FROM proyecto_habitacional WHERE id=:id'), {'id': proyecto_id}).first():
        raise HTTPException(status_code=404, detail='Configure primero el conjunto')
    has_previous = db.execute(text('SELECT 1 FROM configuracion_conjunto WHERE proyecto_id=:id LIMIT 1'), {'id': proyecto_id}).first()
    first_allowed = _next_month(date.today()) if has_previous else date.today().replace(day=1)
    if payload.vigente_desde.day != 1 or payload.vigente_desde < first_allowed:
        raise HTTPException(status_code=422, detail='La vigencia inicial no puede ser retroactiva; los cambios comienzan en un mes futuro')
    existing = db.execute(text('SELECT 1 FROM configuracion_conjunto WHERE proyecto_id=:id AND vigente_desde=:fecha'), {'id': proyecto_id, 'fecha': payload.vigente_desde}).first()
    if existing:
        raise HTTPException(status_code=409, detail='Ya existe una versión con esa fecha')
    db.execute(text('INSERT INTO configuracion_conjunto (proyecto_id, vigente_desde, datos, creado_por) VALUES (:id, :fecha, CAST(:datos AS jsonb), :actor)'), {
        'id': proyecto_id, 'fecha': payload.vigente_desde,
        'datos': payload.parametros.model_dump_json(), 'actor': user.userId,
    })
    db.commit()
    return {'vigente_desde': payload.vigente_desde, 'parametros': payload.parametros}


@router.get('/asamblea')
def parametros_asamblea(fecha: date | None = None, db: Session = Depends(get_db), user: AuthenticatedUser = Depends(require_roles('ADMIN', 'PRESIDENTE', 'SECRETARIO', 'TESORERO'))):
    """Contrato consumible por Asambleas: devuelve la versión vigente para la fecha del evento."""
    proyecto_id = get_conjunto_id_scope(user)
    fecha_evento = fecha or date.today()
    version = db.execute(text('''SELECT vigente_desde, datos, creado_por, creado_en
        FROM configuracion_conjunto
        WHERE proyecto_id=:id AND vigente_desde <= :fecha
        ORDER BY vigente_desde DESC LIMIT 1'''), {'id': proyecto_id, 'fecha': fecha_evento}).mappings().first()
    if not version:
        raise HTTPException(status_code=404, detail='No existe una configuración vigente para la fecha indicada')
    datos = dict(version['datos'])
    return {'conjunto_id': proyecto_id, 'fecha': fecha_evento, 'vigente_desde': version['vigente_desde'], 'asamblea': datos.get('asamblea', {})}
