from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, Request, status
import httpx
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from app.api.deps import get_db
from app.api.v1.endpoints.properties import get_conjunto_id_scope
from app.schemas.auth import AuthenticatedUser
from app.clients.finances_service import exigir_saldo_disponible
from app.schemas.catastro import AnexoNuevo, AsignacionAnexoNueva, BajaVivienda, Cancelacion, Finalizacion, OcupacionNueva, PersonaActualizada, PersonaNueva, TitularidadesIniciales, TransferenciaTitularidad, VehiculoNuevo, ViviendaNueva, VinculoUsuario, VisitaNueva
from app.security.dependencies import require_roles

router = APIRouter(prefix='/catastro', tags=['Viviendas y copropietarios'])
LECTURA = ('ADMIN', 'PRESIDENTE', 'SECRETARIO', 'TESORERO', 'RESIDENTE')


def _conflicto(db: Session):
    db.rollback()
    raise HTTPException(status_code=409, detail='Los datos entran en conflicto con registros existentes o pertenecen a otro conjunto')


@router.get('/viviendas')
def viviendas(solo_mios: bool = False, db: Session = Depends(get_db), user: AuthenticatedUser = Depends(require_roles(*LECTURA))):
    proyecto = get_conjunto_id_scope(user)
    restringido = solo_mios or not bool(set(user.roles) & {'ADMIN', 'PRESIDENTE', 'SECRETARIO', 'TESORERO'})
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


@router.post('/viviendas/{vivienda_id}/transferir', status_code=status.HTTP_201_CREATED)
async def transferir_titularidad(vivienda_id: UUID, payload: TransferenciaTitularidad, request: Request,
                                 db: Session = Depends(get_db), user: AuthenticatedUser = Depends(require_roles('ADMIN'))):
    """Cierra la titularidad vigente y registra el nuevo historial atómicamente."""
    proyecto = get_conjunto_id_scope(user)
    vivienda = db.execute(text('SELECT id FROM vivienda_sprint1 WHERE id=:id AND proyecto_id=:proyecto AND activa FOR UPDATE'),
                          {'id': vivienda_id, 'proyecto': proyecto}).first()
    if not vivienda:
        raise HTTPException(status_code=404, detail='Vivienda activa no encontrada')
    actual = db.execute(text('SELECT max(fecha_inicio) AS inicio FROM titularidad_sprint1 WHERE vivienda_id=:id AND proyecto_id=:proyecto AND fecha_fin IS NULL'),
                        {'id': vivienda_id, 'proyecto': proyecto}).mappings().first()
    if not actual or actual['inicio'] is None:
        raise HTTPException(status_code=409, detail='La vivienda no tiene titularidad vigente para transferir')
    if payload.fecha_inicio < actual['inicio']:
        raise HTTPException(status_code=422, detail='La fecha de transferencia no puede preceder a la titularidad vigente')
    for titular in payload.titulares:
        if not db.execute(text('SELECT 1 FROM persona_conjunto WHERE id=:persona AND proyecto_id=:proyecto AND activa'),
                          {'persona': titular.persona_id, 'proyecto': proyecto}).first():
            raise HTTPException(status_code=404, detail='Una de las personas no pertenece al conjunto activo')
    await exigir_saldo_disponible(request.app.state.finances_service_client, str(vivienda_id), request.headers.get('authorization'))
    params = {'vivienda': vivienda_id, 'proyecto': proyecto, 'fin': payload.fecha_inicio,
              'motivo': 'Transferencia de titularidad', 'actor': user.userId}
    try:
        db.execute(text('''UPDATE titularidad_sprint1 SET fecha_fin=:fin,motivo_fin=:motivo,finalizado_por=:actor
          WHERE vivienda_id=:vivienda AND proyecto_id=:proyecto AND fecha_fin IS NULL'''), params)
        db.execute(text('''UPDATE ocupacion_sprint1 SET fecha_fin=:fin,motivo_fin=:motivo,finalizado_por=:actor
          WHERE vivienda_id=:vivienda AND proyecto_id=:proyecto AND tipo='PROPIETARIO' AND fecha_fin IS NULL'''), params)
        for titular in payload.titulares:
            db.execute(text('''INSERT INTO titularidad_sprint1 (proyecto_id,vivienda_id,persona_id,porcentaje,mandatario,fecha_inicio)
              VALUES (:proyecto,:vivienda,:persona,:porcentaje,:mandatario,:fecha)'''),
              {'proyecto': proyecto, 'vivienda': vivienda_id, 'persona': titular.persona_id,
               'porcentaje': titular.porcentaje, 'mandatario': titular.mandatario, 'fecha': payload.fecha_inicio})
        db.commit()
        return {'vivienda_id': vivienda_id, 'titulares': len(payload.titulares), 'fecha_inicio': payload.fecha_inicio}
    except IntegrityError:
        _conflicto(db)


@router.post('/viviendas/{vivienda_id}/deshabilitar')
async def deshabilitar_vivienda(vivienda_id: UUID, payload: BajaVivienda, request: Request,
                                db: Session = Depends(get_db), user: AuthenticatedUser = Depends(require_roles('ADMIN'))):
    proyecto = get_conjunto_id_scope(user)
    vivienda = db.execute(text('SELECT id FROM vivienda_sprint1 WHERE id=:id AND proyecto_id=:proyecto AND activa FOR UPDATE'),
                          {'id': vivienda_id, 'proyecto': proyecto}).first()
    if not vivienda:
        raise HTTPException(status_code=404, detail='Vivienda activa no encontrada')
    ocupada = db.execute(text('''SELECT 1 FROM ocupacion_sprint1 WHERE vivienda_id=:id AND proyecto_id=:proyecto AND fecha_fin IS NULL
      UNION ALL SELECT 1 FROM titularidad_sprint1 WHERE vivienda_id=:id AND proyecto_id=:proyecto AND fecha_fin IS NULL LIMIT 1'''),
      {'id': vivienda_id, 'proyecto': proyecto}).first()
    if ocupada:
        raise HTTPException(status_code=409, detail='Cierre primero las titularidades y ocupaciones vigentes')
    await exigir_saldo_disponible(request.app.state.finances_service_client, str(vivienda_id), request.headers.get('authorization'))
    row = db.execute(text('''UPDATE vivienda_sprint1 SET activa=false,fecha_baja=:fecha,motivo_baja=:motivo,baja_por=:actor
      WHERE id=:id AND proyecto_id=:proyecto RETURNING id,activa,fecha_baja,motivo_baja,baja_por'''),
      {'id': vivienda_id, 'proyecto': proyecto, 'fecha': payload.fecha_baja, 'motivo': payload.motivo.strip(), 'actor': user.userId}).mappings().one()
    db.commit()
    return dict(row)


@router.get('/ocupaciones')
def listar_ocupaciones(solo_mios: bool = False, db: Session = Depends(get_db), user: AuthenticatedUser = Depends(require_roles(*LECTURA))):
    proyecto = get_conjunto_id_scope(user)
    restringido = solo_mios or not bool(set(user.roles) & {'ADMIN', 'PRESIDENTE', 'SECRETARIO', 'TESORERO'})
    rows = db.execute(text('''SELECT o.*, p.nombres, v.codigo AS vivienda_codigo
      FROM ocupacion_sprint1 o JOIN persona_conjunto p ON p.id=o.persona_id AND p.proyecto_id=o.proyecto_id
      JOIN vivienda_sprint1 v ON v.id=o.vivienda_id AND v.proyecto_id=o.proyecto_id
      WHERE o.proyecto_id=:proyecto AND (:restringido=false OR p.usuario_id=:usuario)
      ORDER BY o.fecha_inicio DESC'''), {'proyecto':proyecto, 'restringido':restringido, 'usuario':user.userId}).mappings().all()
    return [dict(row) for row in rows]


@router.post('/ocupaciones', status_code=status.HTTP_201_CREATED)
def crear_ocupacion(payload: OcupacionNueva, db: Session = Depends(get_db), user: AuthenticatedUser = Depends(require_roles('ADMIN','SECRETARIO'))):
    proyecto = get_conjunto_id_scope(user)
    vivienda = db.execute(text('SELECT id FROM vivienda_sprint1 WHERE id=:id AND proyecto_id=:proyecto AND activa FOR UPDATE'), {'id':payload.vivienda_id, 'proyecto':proyecto}).first()
    persona = db.execute(text('SELECT id FROM persona_conjunto WHERE id=:id AND proyecto_id=:proyecto AND activa'), {'id':payload.persona_id, 'proyecto':proyecto}).first()
    if not vivienda or not persona: raise HTTPException(status_code=404, detail='Vivienda o persona no encontrada')
    if payload.tipo == 'PROPIETARIO' and not db.execute(text('''SELECT 1 FROM titularidad_sprint1
      WHERE vivienda_id=:vivienda AND persona_id=:persona AND proyecto_id=:proyecto AND fecha_fin IS NULL'''),
      {'vivienda':payload.vivienda_id,'persona':payload.persona_id,'proyecto':proyecto}).first():
        raise HTTPException(status_code=422, detail='El ocupante debe ser titular vigente')
    try:
        row = db.execute(text('''INSERT INTO ocupacion_sprint1
          (proyecto_id,vivienda_id,persona_id,tipo,contrato,responsable_expensas,fecha_inicio)
          VALUES (:proyecto,:vivienda_id,:persona_id,:tipo,:contrato,:responsable_expensas,:fecha_inicio) RETURNING *'''),
          {'proyecto':proyecto, **payload.model_dump()}).mappings().one()
        db.commit(); return dict(row)
    except IntegrityError: _conflicto(db)


@router.post('/ocupaciones/{ocupacion_id}/finalizar')
def finalizar_ocupacion(ocupacion_id: UUID, payload: Finalizacion, db: Session = Depends(get_db), user: AuthenticatedUser = Depends(require_roles('ADMIN','SECRETARIO'))):
    proyecto = get_conjunto_id_scope(user)
    ocupacion = db.execute(text('SELECT * FROM ocupacion_sprint1 WHERE id=:id AND proyecto_id=:proyecto AND fecha_fin IS NULL FOR UPDATE'), {'id':ocupacion_id, 'proyecto':proyecto}).mappings().first()
    if not ocupacion: raise HTTPException(status_code=404, detail='Ocupación activa no encontrada')
    if payload.fecha_fin < ocupacion['fecha_inicio']: raise HTTPException(status_code=422, detail='La fecha fin es anterior al inicio')
    params = {'fin':payload.fecha_fin, 'motivo':payload.motivo.strip(), 'actor':user.userId, 'proyecto':proyecto,
              'vivienda':ocupacion['vivienda_id'], 'persona':ocupacion['persona_id'], 'id':ocupacion_id}
    try:
        db.execute(text('''UPDATE vehiculo_sprint1 SET fecha_fin=:fin,motivo_fin=:motivo,finalizado_por=:actor
          WHERE proyecto_id=:proyecto AND vivienda_id=:vivienda AND persona_id=:persona AND fecha_fin IS NULL'''),params)
        db.execute(text('''UPDATE ocupacion_sprint1 SET fecha_fin=:fin,motivo_fin=:motivo,finalizado_por=:actor
          WHERE id=:id AND proyecto_id=:proyecto'''),params)
        db.commit(); return {'id':ocupacion_id, 'fecha_fin':payload.fecha_fin}
    except IntegrityError: _conflicto(db)


@router.get('/vehiculos')
def listar_vehiculos(solo_mios: bool = False, db: Session = Depends(get_db), user: AuthenticatedUser = Depends(require_roles(*LECTURA))):
    proyecto = get_conjunto_id_scope(user)
    restringido = solo_mios or not bool(set(user.roles) & {'ADMIN','PRESIDENTE','SECRETARIO','TESORERO'})
    rows = db.execute(text('''SELECT v.*, p.nombres, h.codigo AS vivienda_codigo FROM vehiculo_sprint1 v
      JOIN persona_conjunto p ON p.id=v.persona_id AND p.proyecto_id=v.proyecto_id
      JOIN vivienda_sprint1 h ON h.id=v.vivienda_id AND h.proyecto_id=v.proyecto_id
      WHERE v.proyecto_id=:proyecto AND (:restringido=false OR p.usuario_id=:usuario)
      ORDER BY v.fecha_inicio DESC'''), {'proyecto':proyecto,'restringido':restringido,'usuario':user.userId}).mappings().all()
    return [dict(row) for row in rows]


@router.post('/vehiculos', status_code=status.HTTP_201_CREATED)
def crear_vehiculo(payload: VehiculoNuevo, db: Session = Depends(get_db), user: AuthenticatedUser = Depends(require_roles('ADMIN','SECRETARIO'))):
    proyecto = get_conjunto_id_scope(user)
    ocupacion = db.execute(text('''SELECT id FROM ocupacion_sprint1 WHERE proyecto_id=:proyecto AND vivienda_id=:vivienda
      AND persona_id=:persona AND fecha_fin IS NULL AND fecha_inicio<=:fecha FOR UPDATE'''),
      {'proyecto':proyecto,'vivienda':payload.vivienda_id,'persona':payload.persona_id,'fecha':payload.fecha_inicio}).first()
    if not ocupacion: raise HTTPException(status_code=422, detail='El vehículo debe pertenecer a un ocupante vigente de la vivienda')
    try:
        datos = payload.model_dump(); datos['placa'] = payload.placa.upper()
        row = db.execute(text('''INSERT INTO vehiculo_sprint1 (proyecto_id,vivienda_id,persona_id,placa,marca,color,tipo,fecha_inicio)
          VALUES (:proyecto,:vivienda_id,:persona_id,:placa,:marca,:color,:tipo,:fecha_inicio) RETURNING *'''),
          {'proyecto':proyecto,**datos}).mappings().one()
        db.commit(); return dict(row)
    except IntegrityError: _conflicto(db)


@router.post('/vehiculos/{vehiculo_id}/finalizar')
def finalizar_vehiculo(vehiculo_id: UUID, payload: Finalizacion, db: Session = Depends(get_db), user: AuthenticatedUser = Depends(require_roles('ADMIN','SECRETARIO'))):
    proyecto = get_conjunto_id_scope(user)
    vehicle = db.execute(text('SELECT fecha_inicio FROM vehiculo_sprint1 WHERE id=:id AND proyecto_id=:proyecto AND fecha_fin IS NULL FOR UPDATE'), {'id':vehiculo_id,'proyecto':proyecto}).first()
    if not vehicle: raise HTTPException(status_code=404, detail='Vehículo activo no encontrado')
    if payload.fecha_fin < vehicle.fecha_inicio: raise HTTPException(status_code=422, detail='La fecha fin es anterior al inicio')
    db.execute(text('UPDATE vehiculo_sprint1 SET fecha_fin=:fin,motivo_fin=:motivo,finalizado_por=:actor WHERE id=:id AND proyecto_id=:proyecto'),
      {'id':vehiculo_id,'proyecto':proyecto,'fin':payload.fecha_fin,'motivo':payload.motivo.strip(),'actor':user.userId})
    db.commit(); return {'id':vehiculo_id,'fecha_fin':payload.fecha_fin}


@router.post('/personas/{persona_id}/vinculo-usuario')
async def vincular_usuario(persona_id: UUID, payload: VinculoUsuario, request: Request,
                           db: Session = Depends(get_db), user: AuthenticatedUser = Depends(require_roles('ADMIN'))):
    proyecto = get_conjunto_id_scope(user)
    persona = db.execute(text('SELECT id, identificacion, usuario_id FROM persona_conjunto WHERE id=:id AND proyecto_id=:proyecto AND activa FOR UPDATE'),
                         {'id':persona_id, 'proyecto':proyecto}).mappings().first()
    if not persona: raise HTTPException(status_code=404, detail='Persona no encontrada')
    if persona['usuario_id'] is not None and persona['usuario_id'] != payload.usuario_id:
        raise HTTPException(status_code=409, detail='La persona ya está vinculada a otra cuenta')
    auth = request.headers.get('authorization', '')
    if not auth.lower().startswith('bearer '): raise HTTPException(status_code=401, detail='Se requiere autenticación')
    try:
        response = await request.app.state.user_service_client.get(
            f'/api/v1/users/conjunto/{proyecto}', headers={'Authorization':auth})
    except httpx.RequestError:
        raise HTTPException(status_code=503, detail='No se pudo validar la cuenta en el servicio de usuarios')
    if response.status_code != 200:
        raise HTTPException(status_code=503, detail='No se pudo validar la cuenta en el servicio de usuarios')
    try:
        entries = response.json()
        matched = any(str(entry.get('id')) == str(payload.usuario_id)
            and entry.get('cedula') == persona['identificacion']
            and entry.get('estado') is True and entry.get('asignacionEstado') is True
            for entry in entries)
    except (TypeError, ValueError, AttributeError):
        raise HTTPException(status_code=502, detail='Respuesta inválida del servicio de usuarios')
    if not matched:
        raise HTTPException(status_code=422, detail='La cuenta no tiene pertenencia activa o no coincide su identificación')
    try:
        db.execute(text('UPDATE persona_conjunto SET usuario_id=:usuario WHERE id=:id AND proyecto_id=:proyecto'),
                   {'usuario':payload.usuario_id, 'id':persona_id, 'proyecto':proyecto})
        db.commit()
    except IntegrityError: _conflicto(db)
    return {'persona_id':persona_id, 'usuario_id':payload.usuario_id}


@router.get('/anexos')
def listar_anexos(db: Session = Depends(get_db), user: AuthenticatedUser = Depends(require_roles('ADMIN','PRESIDENTE','SECRETARIO','TESORERO'))):
    rows = db.execute(text('''SELECT a.id,a.codigo,a.tipo,a.proyecto_habitacional_id,
      aa.id AS asignacion_id,aa.vivienda_id,aa.fecha_inicio
      FROM anexo a LEFT JOIN asignacion_anexo_sprint1 aa ON aa.anexo_id=a.id
      AND aa.proyecto_id=a.proyecto_habitacional_id AND aa.fecha_fin IS NULL
      WHERE a.proyecto_habitacional_id=:proyecto ORDER BY a.codigo'''),
      {'proyecto':get_conjunto_id_scope(user)}).mappings().all()
    return [dict(row) for row in rows]


@router.post('/anexos', status_code=status.HTTP_201_CREATED)
def crear_anexo(payload: AnexoNuevo, db: Session = Depends(get_db), user: AuthenticatedUser = Depends(require_roles('ADMIN'))):
    proyecto = get_conjunto_id_scope(user)
    project = db.execute(text('SELECT 1 FROM proyecto_habitacional WHERE id=:id FOR UPDATE'), {'id':proyecto}).first()
    if not project: raise HTTPException(status_code=404, detail='Conjunto no configurado')
    codigo = payload.codigo.strip().upper()
    if not codigo: raise HTTPException(status_code=422, detail='El código no puede estar vacío')
    if db.execute(text('SELECT 1 FROM anexo WHERE proyecto_habitacional_id=:proyecto AND upper(codigo)=:codigo'), {'proyecto':proyecto,'codigo':codigo}).first():
        raise HTTPException(status_code=409, detail='El código ya está registrado en el conjunto')
    row = db.execute(text('INSERT INTO anexo (codigo,tipo,proyecto_habitacional_id) VALUES (:codigo,:tipo,:proyecto) RETURNING *'),
                     {'codigo':codigo,'tipo':payload.tipo,'proyecto':proyecto}).mappings().one()
    db.commit(); return dict(row)


@router.post('/asignaciones-anexo', status_code=status.HTTP_201_CREATED)
def asignar_anexo(payload: AsignacionAnexoNueva, db: Session = Depends(get_db), user: AuthenticatedUser = Depends(require_roles('ADMIN'))):
    proyecto = get_conjunto_id_scope(user)
    vivienda = db.execute(text('SELECT 1 FROM vivienda_sprint1 WHERE id=:vivienda AND proyecto_id=:proyecto AND activa FOR UPDATE'),
                          {'vivienda':payload.vivienda_id,'proyecto':proyecto}).first()
    if not vivienda: raise HTTPException(status_code=404, detail='Vivienda no encontrada')
    try:
        row = db.execute(text('''INSERT INTO asignacion_anexo_sprint1 (proyecto_id,vivienda_id,anexo_id,fecha_inicio)
          VALUES (:proyecto,:vivienda_id,:anexo_id,:fecha_inicio) RETURNING *'''),
          {'proyecto':proyecto,**payload.model_dump()}).mappings().one()
        db.commit(); return dict(row)
    except IntegrityError: _conflicto(db)


@router.post('/asignaciones-anexo/{asignacion_id}/finalizar')
def finalizar_anexo(asignacion_id: UUID, payload: Finalizacion, db: Session = Depends(get_db), user: AuthenticatedUser = Depends(require_roles('ADMIN'))):
    proyecto = get_conjunto_id_scope(user)
    asignacion = db.execute(text('''SELECT fecha_inicio FROM asignacion_anexo_sprint1
      WHERE id=:id AND proyecto_id=:proyecto AND fecha_fin IS NULL FOR UPDATE'''), {'id':asignacion_id,'proyecto':proyecto}).first()
    if not asignacion: raise HTTPException(status_code=404, detail='Asignación activa no encontrada')
    if payload.fecha_fin < asignacion.fecha_inicio: raise HTTPException(status_code=422, detail='La fecha fin es anterior al inicio')
    db.execute(text('''UPDATE asignacion_anexo_sprint1 SET fecha_fin=:fin,motivo_fin=:motivo,finalizado_por=:actor
      WHERE id=:id AND proyecto_id=:proyecto'''), {'id':asignacion_id,'proyecto':proyecto,'fin':payload.fecha_fin,'motivo':payload.motivo.strip(),'actor':user.userId})
    db.commit(); return {'id':asignacion_id,'fecha_fin':payload.fecha_fin}


@router.get('/visitas')
def listar_visitas(db: Session = Depends(get_db), user: AuthenticatedUser = Depends(require_roles('ADMIN','PRESIDENTE','SECRETARIO'))):
    rows = db.execute(text('SELECT * FROM autorizacion_visita_sprint1 WHERE proyecto_id=:proyecto ORDER BY inicio DESC'),
                      {'proyecto':get_conjunto_id_scope(user)}).mappings().all()
    return [dict(row) for row in rows]


@router.post('/visitas', status_code=status.HTTP_201_CREATED)
def autorizar_visita(payload: VisitaNueva, db: Session = Depends(get_db), user: AuthenticatedUser = Depends(require_roles('ADMIN'))):
    proyecto = get_conjunto_id_scope(user)
    if not db.execute(text('SELECT 1 FROM vivienda_sprint1 WHERE id=:id AND proyecto_id=:proyecto AND activa'),
                      {'id':payload.vivienda_id,'proyecto':proyecto}).first():
        raise HTTPException(status_code=404, detail='Vivienda no encontrada')
    try:
        datos = payload.model_dump(); datos['placa'] = payload.placa.upper()
        row = db.execute(text('''INSERT INTO autorizacion_visita_sprint1 (proyecto_id,vivienda_id,placa,inicio,fin,autorizado_por)
          VALUES (:proyecto,:vivienda_id,:placa,:inicio,:fin,:actor) RETURNING *'''),
          {'proyecto':proyecto,'actor':user.userId,**datos}).mappings().one()
        db.commit(); return dict(row)
    except IntegrityError: _conflicto(db)


@router.post('/visitas/{visita_id}/cancelar')
def cancelar_visita(visita_id: UUID, payload: Cancelacion, db: Session = Depends(get_db), user: AuthenticatedUser = Depends(require_roles('ADMIN'))):
    row = db.execute(text('''UPDATE autorizacion_visita_sprint1 SET cancelada_en=now(),motivo_cancelacion=:motivo,cancelado_por=:actor
      WHERE id=:id AND proyecto_id=:proyecto AND cancelada_en IS NULL RETURNING id'''),
      {'id':visita_id,'proyecto':get_conjunto_id_scope(user),'motivo':payload.motivo.strip(),'actor':user.userId}).first()
    if not row: raise HTTPException(status_code=404, detail='Autorización no encontrada o cancelada')
    db.commit(); return {'id':visita_id,'cancelada':True}


@router.patch('/personas/{persona_id}')
def actualizar_persona(persona_id: UUID, payload: PersonaActualizada, db: Session = Depends(get_db), user: AuthenticatedUser = Depends(require_roles('ADMIN','SECRETARIO'))):
    row = db.execute(text('''UPDATE persona_conjunto SET nombres=:nombres,telefono=:telefono,correo=:correo
      WHERE id=:id AND proyecto_id=:proyecto AND activa RETURNING *'''),
      {'id':persona_id,'proyecto':get_conjunto_id_scope(user),**payload.model_dump()}).mappings().first()
    if not row: raise HTTPException(status_code=404, detail='Persona activa no encontrada')
    db.commit(); return dict(row)


@router.get('/viviendas/{vivienda_id}/historial')
def historial_vivienda(vivienda_id: UUID, db: Session = Depends(get_db), user: AuthenticatedUser = Depends(require_roles('ADMIN','PRESIDENTE','SECRETARIO','TESORERO'))):
    proyecto = get_conjunto_id_scope(user)
    vivienda = db.execute(text('SELECT * FROM vivienda_sprint1 WHERE id=:id AND proyecto_id=:proyecto'), {'id':vivienda_id,'proyecto':proyecto}).mappings().first()
    if not vivienda: raise HTTPException(status_code=404, detail='Vivienda no encontrada')
    params = {'id':vivienda_id,'proyecto':proyecto}
    titulares = db.execute(text('''SELECT t.*,p.nombres,p.identificacion FROM titularidad_sprint1 t
      JOIN persona_conjunto p ON p.id=t.persona_id AND p.proyecto_id=t.proyecto_id
      WHERE t.vivienda_id=:id AND t.proyecto_id=:proyecto ORDER BY t.fecha_inicio DESC'''),params).mappings().all()
    ocupaciones = db.execute(text('''SELECT o.*,p.nombres,p.identificacion FROM ocupacion_sprint1 o
      JOIN persona_conjunto p ON p.id=o.persona_id AND p.proyecto_id=o.proyecto_id
      WHERE o.vivienda_id=:id AND o.proyecto_id=:proyecto ORDER BY o.fecha_inicio DESC'''),params).mappings().all()
    vehiculos = db.execute(text('SELECT * FROM vehiculo_sprint1 WHERE vivienda_id=:id AND proyecto_id=:proyecto ORDER BY fecha_inicio DESC'),params).mappings().all()
    anexos = db.execute(text('''SELECT aa.*,a.codigo,a.tipo FROM asignacion_anexo_sprint1 aa JOIN anexo a ON a.id=aa.anexo_id
      AND a.proyecto_habitacional_id=aa.proyecto_id WHERE aa.vivienda_id=:id AND aa.proyecto_id=:proyecto ORDER BY aa.fecha_inicio DESC'''),params).mappings().all()
    visitas = db.execute(text('SELECT * FROM autorizacion_visita_sprint1 WHERE vivienda_id=:id AND proyecto_id=:proyecto ORDER BY inicio DESC'),params).mappings().all()
    return {'vivienda':dict(vivienda), 'titularidades':[dict(row) for row in titulares], 'ocupaciones':[dict(row) for row in ocupaciones],
            'vehiculos':[dict(row) for row in vehiculos], 'anexos':[dict(row) for row in anexos], 'visitas':[dict(row) for row in visitas]}
