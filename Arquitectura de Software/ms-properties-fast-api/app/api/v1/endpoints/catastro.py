import re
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
from app.schemas.catastro import (
    AnexoNuevo,
    AsignacionAnexoNueva,
    AsignacionSector,
    BajaVivienda,
    Cancelacion,
    ETIQUETAS_ENTIDAD,
    Finalizacion,
    OcupacionNueva,
    PREFIJOS_CODIGO,
    PersonaActualizada,
    PersonaNueva,
    SectorNuevo,
    TipoEntidadCodigo,
    TitularidadesIniciales,
    TransferenciaTitularidad,
    VehiculoNuevo,
    VinculoUsuario,
    VisitaNueva,
    ViviendaNueva,
    ViviendasMasivasNueva,
)
from app.security.dependencies import require_roles

router = APIRouter(prefix='/catastro', tags=['Viviendas y copropietarios'])
LECTURA = ('ADMIN', 'PRESIDENTE', 'SECRETARIO', 'TESORERO', 'RESIDENTE', 'CLIENTE')


def _conflicto(db: Session):
    db.rollback()
    raise HTTPException(
        status_code=409,
        detail='Los datos entran en conflicto con registros existentes o pertenecen a otro conjunto',
    )


def _siguiente_secuencial(
    db: Session,
    proyecto: int,
    tipo: str,
    padre_id: UUID | None = None,
) -> dict:
    prefijo = PREFIJOS_CODIGO[tipo]
    patron = re.compile(rf'^{prefijo}-(\d+)$')

    if tipo in ('ETAPA', 'MANZANA', 'BLOQUE', 'PISO'):
        codigos = db.execute(
            text('SELECT codigo FROM sector_sprint1 WHERE proyecto_id=:proyecto AND tipo=:tipo'),
            {'proyecto': proyecto, 'tipo': tipo},
        ).scalars().all()
    else:
        codigos = db.execute(
            text('SELECT codigo FROM vivienda_sprint1 WHERE proyecto_id=:proyecto AND tipo=:tipo'),
            {'proyecto': proyecto, 'tipo': tipo},
        ).scalars().all()

    mayor = 0
    for codigo in codigos:
        coincidencia = patron.fullmatch((codigo or '').strip().upper())
        if coincidencia:
            mayor = max(mayor, int(coincidencia.group(1)))

    siguiente = mayor + 1
    if siguiente > 999:
        raise HTTPException(
            status_code=422,
            detail=f'Se alcanzó el límite secuencial (999) para el prefijo {prefijo}',
        )

    numero_nivel_sugerido = None
    if tipo == 'PISO':
        if padre_id is not None:
            mayor_nivel = db.execute(
                text(
                    'SELECT COALESCE(MAX(numero_nivel), 0) FROM sector_sprint1 '
                    "WHERE proyecto_id=:proyecto AND tipo='PISO' AND padre_id=:padre"
                ),
                {'proyecto': proyecto, 'padre': padre_id},
            ).scalar_one()
            numero_nivel_sugerido = int(mayor_nivel) + 1
        else:
            numero_nivel_sugerido = 1

    etiqueta = ETIQUETAS_ENTIDAD[tipo]
    nombre_sugerido = (
        f'{etiqueta} {numero_nivel_sugerido}'
        if tipo == 'PISO' and numero_nivel_sugerido is not None
        else f'{etiqueta} {siguiente}'
    )

    return {
        'tipo': tipo,
        'prefijo': prefijo,
        'numero': siguiente,
        'codigo': f'{prefijo}-{siguiente:03d}',
        'nombre_sugerido': nombre_sugerido,
        'numero_nivel_sugerido': numero_nivel_sugerido,
    }


def _ruta_sector(db: Session, proyecto: int, sector_id: UUID) -> str:
    partes: list[str] = []
    actual_id: UUID | None = sector_id
    visitados: set[UUID] = set()
    while actual_id and actual_id not in visitados:
        visitados.add(actual_id)
        fila = db.execute(
            text('SELECT codigo, nombre, padre_id FROM sector_sprint1 WHERE id=:id AND proyecto_id=:proyecto'),
            {'id': actual_id, 'proyecto': proyecto},
        ).mappings().first()
        if not fila:
            break
        partes.append(f"{fila['codigo']} ({fila['nombre']})")
        actual_id = fila['padre_id']
    return ' / '.join(reversed(partes))


def _manzana_tiene_bloques(db: Session, proyecto: int, manzana_id: UUID) -> bool:
    return bool(
        db.execute(
            text(
                "SELECT 1 FROM sector_sprint1 WHERE proyecto_id=:proyecto AND tipo='BLOQUE' AND padre_id=:manzana LIMIT 1"
            ),
            {'proyecto': proyecto, 'manzana': manzana_id},
        ).first()
    )


def _manzana_tiene_casas(db: Session, proyecto: int, manzana_id: UUID) -> bool:
    return bool(
        db.execute(
            text(
                "SELECT 1 FROM vivienda_sprint1 WHERE proyecto_id=:proyecto AND tipo='CASA' AND sector_id=:manzana AND activa LIMIT 1"
            ),
            {'proyecto': proyecto, 'manzana': manzana_id},
        ).first()
    )


@router.get('/siguiente-codigo')
def siguiente_codigo(
    tipo: TipoEntidadCodigo,
    padre_id: UUID | None = None,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(require_roles(*LECTURA)),
):
    """Calcula el siguiente código secuencial según la regla de negocio PREFIJO-000."""
    return _siguiente_secuencial(db, get_conjunto_id_scope(user), tipo, padre_id)


@router.get('/sectores')
def sectores(db: Session = Depends(get_db), user: AuthenticatedUser = Depends(require_roles(*LECTURA))):
    rows = db.execute(
        text(
            "SELECT * FROM sector_sprint1 WHERE proyecto_id=:proyecto "
            "ORDER BY CASE tipo WHEN 'ETAPA' THEN 1 WHEN 'MANZANA' THEN 2 WHEN 'BLOQUE' THEN 3 WHEN 'PISO' THEN 4 ELSE 5 END, "
            'COALESCE(numero_nivel, 0), codigo'
        ),
        {'proyecto': get_conjunto_id_scope(user)},
    ).mappings().all()
    return [dict(row) for row in rows]


@router.post('/sectores', status_code=status.HTTP_201_CREATED)
def crear_sector(
    payload: SectorNuevo,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(require_roles('ADMIN')),
):
    proyecto = get_conjunto_id_scope(user)
    if not db.execute(text('SELECT 1 FROM proyecto_habitacional WHERE id=:id FOR UPDATE'), {'id': proyecto}).first():
        raise HTTPException(status_code=404, detail='Configure primero el conjunto')

    # RN-JER-01: Jerarquía estricta Etapa -> Manzana -> Bloque -> Piso
    if payload.tipo == 'ETAPA':
        if payload.padre_id is not None:
            raise HTTPException(status_code=422, detail='Una etapa no puede tener sector superior')
    else:
        if payload.padre_id is None:
            padre_requerido = {'MANZANA': 'una etapa', 'BLOQUE': 'una manzana', 'PISO': 'un bloque'}[payload.tipo]
            raise HTTPException(
                status_code=422,
                detail=f'Para registrar un(a) {payload.tipo.lower()} debe seleccionar {padre_requerido}',
            )
        padre = db.execute(
            text('SELECT tipo FROM sector_sprint1 WHERE id=:id AND proyecto_id=:proyecto'),
            {'id': payload.padre_id, 'proyecto': proyecto},
        ).scalar_one_or_none()
        if not padre:
            raise HTTPException(status_code=404, detail='Sector superior no encontrado')
        jerarquia_valida = {
            ('ETAPA', 'MANZANA'),
            ('MANZANA', 'BLOQUE'),
            ('BLOQUE', 'PISO'),
        }
        if (padre, payload.tipo) not in jerarquia_valida:
            raise HTTPException(
                status_code=422,
                detail='La jerarquía de sectores debe seguir Etapa -> Manzana -> Bloque -> Piso',
            )
        # RN-JER-02: Exclusividad en Manzana (bloques XOR casas)
        if payload.tipo == 'BLOQUE' and _manzana_tiene_casas(db, proyecto, payload.padre_id):
            raise HTTPException(
                status_code=409,
                detail='La manzana ya tiene casas registradas; una manzana puede tener bloques o casas, pero no ambos',
            )

    sugerido = _siguiente_secuencial(db, proyecto, payload.tipo, payload.padre_id)
    codigo = payload.codigo or sugerido['codigo']
    numero_nivel = payload.numero_nivel
    if payload.tipo == 'PISO' and numero_nivel is None:
        numero_nivel = sugerido['numero_nivel_sugerido']
    elif payload.tipo != 'PISO':
        numero_nivel = None
    nombre = payload.nombre or (
        f'Piso {numero_nivel}' if payload.tipo == 'PISO' and numero_nivel is not None else sugerido['nombre_sugerido']
    )

    try:
        row = db.execute(
            text(
                '''INSERT INTO sector_sprint1 (proyecto_id, tipo, codigo, nombre, padre_id, descripcion, numero_nivel)
                   VALUES (:proyecto, :tipo, :codigo, :nombre, :padre_id, :descripcion, :numero_nivel)
                   RETURNING *'''
            ),
            {
                'proyecto': proyecto,
                'tipo': payload.tipo,
                'codigo': codigo,
                'nombre': nombre,
                'padre_id': payload.padre_id,
                'descripcion': payload.descripcion,
                'numero_nivel': numero_nivel,
            },
        ).mappings().one()
        db.commit()
        return dict(row)
    except IntegrityError:
        _conflicto(db)


@router.get('/viviendas')
def viviendas(
    solo_mios: bool = False,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(require_roles(*LECTURA)),
):
    proyecto = get_conjunto_id_scope(user)
    restringido = solo_mios or not bool(set(user.roles) & {'ADMIN', 'PRESIDENTE', 'SECRETARIO', 'TESORERO'})
    rows = db.execute(
        text(
            '''SELECT v.*,
                      (SELECT p.nombres
                       FROM titularidad_sprint1 t
                       JOIN persona_conjunto p ON p.id=t.persona_id AND p.proyecto_id=t.proyecto_id
                       WHERE t.vivienda_id=v.id AND t.proyecto_id=v.proyecto_id AND t.fecha_fin IS NULL
                       ORDER BY t.mandatario DESC, t.fecha_inicio DESC
                       LIMIT 1) AS propietario_actual,
                      (SELECT p.nombres
                       FROM ocupacion_sprint1 o
                       JOIN persona_conjunto p ON p.id=o.persona_id AND p.proyecto_id=o.proyecto_id
                       WHERE o.vivienda_id=v.id AND o.proyecto_id=v.proyecto_id AND o.fecha_fin IS NULL
                       ORDER BY CASE WHEN o.tipo='ARRENDATARIO' THEN 0 ELSE 1 END, o.fecha_inicio DESC
                       LIMIT 1) AS ocupante_actual,
                      (SELECT o.tipo
                       FROM ocupacion_sprint1 o
                       WHERE o.vivienda_id=v.id AND o.proyecto_id=v.proyecto_id AND o.fecha_fin IS NULL
                       ORDER BY CASE WHEN o.tipo='ARRENDATARIO' THEN 0 ELSE 1 END, o.fecha_inicio DESC
                       LIMIT 1) AS ocupacion_tipo
               FROM vivienda_sprint1 v
               WHERE v.proyecto_id=:proyecto AND (:restringido = false OR EXISTS (
                 SELECT 1 FROM persona_conjunto p
                 LEFT JOIN titularidad_sprint1 t ON t.persona_id=p.id AND t.proyecto_id=p.proyecto_id AND t.fecha_fin IS NULL
                 LEFT JOIN ocupacion_sprint1 o ON o.persona_id=p.id AND o.proyecto_id=p.proyecto_id AND o.fecha_fin IS NULL
                 WHERE p.proyecto_id=v.proyecto_id AND p.usuario_id=:usuario AND p.activa
                 AND (t.vivienda_id=v.id OR o.vivienda_id=v.id))) ORDER BY v.codigo'''
        ),
        {'proyecto': proyecto, 'restringido': restringido, 'usuario': user.userId},
    ).mappings().all()
    return [dict(row) for row in rows]


def _validar_sector_para_vivienda(
    db: Session,
    proyecto: int,
    tipo_vivienda: str,
    sector_id: UUID,
) -> str:
    sector_tipo = db.execute(
        text('SELECT tipo FROM sector_sprint1 WHERE id=:id AND proyecto_id=:proyecto'),
        {'id': sector_id, 'proyecto': proyecto},
    ).scalar_one_or_none()
    if not sector_tipo:
        raise HTTPException(status_code=409, detail='El sector seleccionado no existe en el conjunto activo')
    if tipo_vivienda == 'CASA':
        if sector_tipo != 'MANZANA':
            raise HTTPException(status_code=422, detail='Una casa debe asignarse a una manzana')
        if _manzana_tiene_bloques(db, proyecto, sector_id):
            raise HTTPException(
                status_code=409,
                detail='La manzana ya contiene bloques; una manzana puede tener bloques o casas, pero no ambos',
            )
    elif tipo_vivienda == 'DEPARTAMENTO':
        if sector_tipo != 'PISO':
            raise HTTPException(status_code=422, detail='Un departamento debe asignarse a un piso de un bloque')
    return sector_tipo


@router.post('/viviendas', status_code=status.HTTP_201_CREATED)
def crear_vivienda(
    payload: ViviendaNueva,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(require_roles('ADMIN')),
):
    proyecto = get_conjunto_id_scope(user)
    desarrollo = db.execute(
        text('SELECT tipo_desarrollo FROM proyecto_habitacional WHERE id=:id FOR UPDATE'),
        {'id': proyecto},
    ).scalar_one_or_none()
    if not desarrollo:
        raise HTTPException(status_code=404, detail='Configure primero el conjunto')

    sector_tipo = None
    if payload.sector_id is not None:
        sector_tipo = _validar_sector_para_vivienda(db, proyecto, payload.tipo, payload.sector_id)

    permitido = (
        desarrollo == 'MIXTO'
        or (desarrollo == 'HORIZONTAL' and payload.tipo == 'CASA')
        or (desarrollo == 'VERTICAL' and payload.tipo == 'DEPARTAMENTO')
        or (payload.tipo == 'DEPARTAMENTO' and sector_tipo == 'PISO')
    )
    if not permitido:
        raise HTTPException(status_code=422, detail='El tipo de vivienda no corresponde al desarrollo')

    total = db.execute(
        text('SELECT COALESCE(SUM(alicuota_pct),0) FROM vivienda_sprint1 WHERE proyecto_id=:id AND activa'),
        {'id': proyecto},
    ).scalar_one()
    if total + payload.alicuota_pct > 100:
        raise HTTPException(status_code=422, detail='La suma de alícuotas no puede superar 100 %')

    sugerido = _siguiente_secuencial(db, proyecto, payload.tipo)
    codigo = payload.codigo or sugerido['codigo']
    ubicacion = payload.ubicacion
    if not ubicacion:
        if payload.sector_id:
            ubicacion = _ruta_sector(db, proyecto, payload.sector_id) or codigo
        else:
            ubicacion = codigo

    try:
        row = db.execute(
            text(
                '''INSERT INTO vivienda_sprint1 (proyecto_id, codigo, tipo, ubicacion, area_m2, alicuota_pct, sector_id)
                   VALUES (:proyecto, :codigo, :tipo, :ubicacion, :area_m2, :alicuota_pct, :sector_id)
                   RETURNING *'''
            ),
            {
                'proyecto': proyecto,
                'codigo': codigo,
                'tipo': payload.tipo,
                'ubicacion': ubicacion,
                'area_m2': payload.area_m2,
                'alicuota_pct': payload.alicuota_pct,
                'sector_id': payload.sector_id,
            },
        ).mappings().one()
        db.commit()
        return dict(row)
    except IntegrityError:
        _conflicto(db)


@router.post('/viviendas/masivo', status_code=status.HTTP_201_CREATED)
def crear_viviendas_masivo(
    payload: ViviendasMasivasNueva,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(require_roles('ADMIN')),
):
    """RN-MAS-01: Registro masivo atómico de casas secuenciales CAS-000 en una manzana sin bloques."""
    proyecto = get_conjunto_id_scope(user)
    desarrollo = db.execute(
        text('SELECT tipo_desarrollo FROM proyecto_habitacional WHERE id=:id FOR UPDATE'),
        {'id': proyecto},
    ).scalar_one_or_none()
    if not desarrollo:
        raise HTTPException(status_code=404, detail='Configure primero el conjunto')
    if desarrollo not in ('HORIZONTAL', 'MIXTO'):
        raise HTTPException(
            status_code=422,
            detail='El registro masivo de casas solo aplica a desarrollos horizontales o mixtos',
        )

    _validar_sector_para_vivienda(db, proyecto, 'CASA', payload.sector_id)

    total = db.execute(
        text('SELECT COALESCE(SUM(alicuota_pct),0) FROM vivienda_sprint1 WHERE proyecto_id=:id AND activa'),
        {'id': proyecto},
    ).scalar_one()
    incremento = payload.alicuota_pct * payload.cantidad
    if total + incremento > 100:
        raise HTTPException(
            status_code=422,
            detail=f'La suma de alícuotas ({total + incremento:.4f} %) no puede superar 100 %',
        )

    siguiente = _siguiente_secuencial(db, proyecto, 'CASA')
    numero_inicial = int(siguiente['numero'])
    if numero_inicial + payload.cantidad - 1 > 999:
        raise HTTPException(
            status_code=422,
            detail='La cantidad solicitada excede el límite secuencial CAS-999',
        )

    ubicacion_sector = payload.ubicacion_base or _ruta_sector(db, proyecto, payload.sector_id) or 'Manzana'
    creadas: list[dict] = []
    try:
        for offset in range(payload.cantidad):
            num = numero_inicial + offset
            codigo = f'CAS-{num:03d}'
            ubicacion = f'{ubicacion_sector} · Casa {num}'
            row = db.execute(
                text(
                    '''INSERT INTO vivienda_sprint1 (proyecto_id, codigo, tipo, ubicacion, area_m2, alicuota_pct, sector_id)
                       VALUES (:proyecto, :codigo, 'CASA', :ubicacion, :area_m2, :alicuota_pct, :sector_id)
                       RETURNING *'''
                ),
                {
                    'proyecto': proyecto,
                    'codigo': codigo,
                    'ubicacion': ubicacion[:200],
                    'area_m2': payload.area_m2,
                    'alicuota_pct': payload.alicuota_pct,
                    'sector_id': payload.sector_id,
                },
            ).mappings().one()
            creadas.append(dict(row))
        db.commit()
        return {
            'creadas': len(creadas),
            'codigo_inicio': creadas[0]['codigo'],
            'codigo_fin': creadas[-1]['codigo'],
            'viviendas': creadas,
        }
    except IntegrityError:
        _conflicto(db)


@router.patch('/viviendas/{vivienda_id}/sector')
def asignar_sector(
    vivienda_id: UUID,
    payload: AsignacionSector,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(require_roles('ADMIN')),
):
    proyecto = get_conjunto_id_scope(user)
    vivienda = db.execute(
        text('SELECT sector_id, tipo FROM vivienda_sprint1 WHERE id=:id AND proyecto_id=:proyecto AND activa FOR UPDATE'),
        {'id': vivienda_id, 'proyecto': proyecto},
    ).first()
    if not vivienda:
        raise HTTPException(status_code=404, detail='Vivienda activa no encontrada')
    if vivienda.sector_id is not None:
        raise HTTPException(status_code=409, detail='La vivienda ya tiene sector asignado')
    if not db.execute(
        text('SELECT 1 FROM sector_sprint1 WHERE id=:id AND proyecto_id=:proyecto'),
        {'id': payload.sector_id, 'proyecto': proyecto},
    ).first():
        raise HTTPException(status_code=404, detail='Sector no encontrado en el conjunto')
    _validar_sector_para_vivienda(db, proyecto, vivienda.tipo, payload.sector_id)
    row = db.execute(
        text('UPDATE vivienda_sprint1 SET sector_id=:sector WHERE id=:id AND proyecto_id=:proyecto RETURNING *'),
        {'sector': payload.sector_id, 'id': vivienda_id, 'proyecto': proyecto},
    ).mappings().one()
    db.commit()
    return dict(row)


@router.get('/alicuotas')
def verificar_alicuotas(
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(require_roles('ADMIN', 'PRESIDENTE', 'TESORERO')),
):
    total = db.execute(
        text('SELECT COALESCE(SUM(alicuota_pct),0) FROM vivienda_sprint1 WHERE proyecto_id=:id AND activa'),
        {'id': get_conjunto_id_scope(user)},
    ).scalar_one()
    return {'total': total, 'completa': total == 100}


@router.get('/personas')
def personas(
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(require_roles('ADMIN', 'PRESIDENTE', 'SECRETARIO', 'TESORERO')),
):
    rows = db.execute(
        text('SELECT * FROM persona_conjunto WHERE proyecto_id=:id ORDER BY nombres'),
        {'id': get_conjunto_id_scope(user)},
    ).mappings().all()
    return [dict(row) for row in rows]


@router.get('/padron')
def padron(
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(require_roles('ADMIN', 'PRESIDENTE', 'SECRETARIO', 'TESORERO')),
):
    """Padrón por vivienda: titulares y arrendatarios, vigentes e históricos."""
    rows = db.execute(
        text(
            '''SELECT p.id AS persona_id, p.nombres, p.identificacion, v.id AS vivienda_id,
               v.codigo AS vivienda_codigo, v.ubicacion, 'COPROPIETARIO' AS tipo,
               t.fecha_inicio, t.fecha_fin, (t.fecha_fin IS NULL) AS vigente
               FROM titularidad_sprint1 t JOIN persona_conjunto p ON p.id=t.persona_id AND p.proyecto_id=t.proyecto_id
               JOIN vivienda_sprint1 v ON v.id=t.vivienda_id AND v.proyecto_id=t.proyecto_id
               WHERE t.proyecto_id=:proyecto
               UNION ALL
               SELECT p.id, p.nombres, p.identificacion, v.id, v.codigo, v.ubicacion, 'ARRENDATARIO',
               o.fecha_inicio, o.fecha_fin, (o.fecha_fin IS NULL)
               FROM ocupacion_sprint1 o JOIN persona_conjunto p ON p.id=o.persona_id AND p.proyecto_id=o.proyecto_id
               JOIN vivienda_sprint1 v ON v.id=o.vivienda_id AND v.proyecto_id=o.proyecto_id
               WHERE o.proyecto_id=:proyecto AND o.tipo='ARRENDATARIO'
               ORDER BY ubicacion, vivienda_codigo, nombres, fecha_inicio DESC'''
        ),
        {'proyecto': get_conjunto_id_scope(user)},
    ).mappings().all()
    return [dict(row) for row in rows]


@router.post('/personas', status_code=status.HTTP_201_CREATED)
def crear_persona(
    payload: PersonaNueva,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(require_roles('ADMIN', 'SECRETARIO')),
):
    try:
        row = db.execute(
            text(
                '''INSERT INTO persona_conjunto (proyecto_id,identificacion,nombres,telefono,correo)
                   VALUES (:proyecto,:identificacion,:nombres,:telefono,:correo) RETURNING *'''
            ),
            {'proyecto': get_conjunto_id_scope(user), **payload.model_dump()},
        ).mappings().one()
        db.commit()
        return dict(row)
    except IntegrityError:
        _conflicto(db)


@router.post('/viviendas/{vivienda_id}/titularidades', status_code=status.HTTP_201_CREATED)
def crear_titularidades(
    vivienda_id: UUID,
    payload: TitularidadesIniciales,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(require_roles('ADMIN')),
):
    proyecto = get_conjunto_id_scope(user)
    vivienda = db.execute(
        text('SELECT id FROM vivienda_sprint1 WHERE id=:id AND proyecto_id=:proyecto AND activa FOR UPDATE'),
        {'id': vivienda_id, 'proyecto': proyecto},
    ).first()
    if not vivienda:
        raise HTTPException(status_code=404, detail='Vivienda no encontrada')
    if db.execute(
        text('SELECT 1 FROM titularidad_sprint1 WHERE vivienda_id=:id AND fecha_fin IS NULL'),
        {'id': vivienda_id},
    ).first():
        raise HTTPException(
            status_code=409,
            detail='La vivienda ya tiene titularidad; use transferencia con verificación de saldo',
        )
    for titular in sorted(payload.titulares, key=lambda t: str(t.persona_id)):
        if not db.execute(
            text('SELECT 1 FROM persona_conjunto WHERE id=:persona AND proyecto_id=:proyecto AND activa FOR UPDATE'),
            {'persona': titular.persona_id, 'proyecto': proyecto},
        ).first():
            raise HTTPException(status_code=409, detail='Una persona no está activa en el conjunto')
    try:
        for titular in payload.titulares:
            db.execute(
                text(
                    '''INSERT INTO titularidad_sprint1 (proyecto_id,vivienda_id,persona_id,porcentaje,mandatario,fecha_inicio)
                       VALUES (:proyecto,:vivienda,:persona,:porcentaje,:mandatario,:fecha)'''
                ),
                {
                    'proyecto': proyecto,
                    'vivienda': vivienda_id,
                    'persona': titular.persona_id,
                    'porcentaje': titular.porcentaje,
                    'mandatario': titular.mandatario,
                    'fecha': payload.fecha_inicio,
                },
            )
        db.commit()
    except IntegrityError:
        _conflicto(db)
    return {'vivienda_id': vivienda_id, 'titulares': len(payload.titulares)}


@router.post('/viviendas/{vivienda_id}/transferir', status_code=status.HTTP_201_CREATED)
async def transferir_titularidad(
    vivienda_id: UUID,
    payload: TransferenciaTitularidad,
    request: Request,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(require_roles('ADMIN')),
):
    """Cierra la titularidad vigente y registra el nuevo historial atómicamente."""
    proyecto = get_conjunto_id_scope(user)
    vivienda = db.execute(
        text('SELECT id FROM vivienda_sprint1 WHERE id=:id AND proyecto_id=:proyecto AND activa FOR UPDATE'),
        {'id': vivienda_id, 'proyecto': proyecto},
    ).first()
    if not vivienda:
        raise HTTPException(status_code=404, detail='Vivienda activa no encontrada')
    actual = db.execute(
        text(
            'SELECT max(fecha_inicio) AS inicio FROM titularidad_sprint1 '
            'WHERE vivienda_id=:id AND proyecto_id=:proyecto AND fecha_fin IS NULL'
        ),
        {'id': vivienda_id, 'proyecto': proyecto},
    ).mappings().first()
    if not actual or actual['inicio'] is None:
        raise HTTPException(status_code=409, detail='La vivienda no tiene titularidad vigente para transferir')
    if payload.fecha_inicio < actual['inicio']:
        raise HTTPException(status_code=422, detail='La fecha de transferencia no puede preceder a la titularidad vigente')
    for titular in sorted(payload.titulares, key=lambda t: str(t.persona_id)):
        if not db.execute(
            text('SELECT 1 FROM persona_conjunto WHERE id=:persona AND proyecto_id=:proyecto AND activa FOR UPDATE'),
            {'persona': titular.persona_id, 'proyecto': proyecto},
        ).first():
            raise HTTPException(status_code=404, detail='Una de las personas no pertenece al conjunto activo')
    await exigir_saldo_disponible(
        request.app.state.finances_service_client,
        str(vivienda_id),
        request.headers.get('authorization'),
    )
    params = {
        'vivienda': vivienda_id,
        'proyecto': proyecto,
        'fin': payload.fecha_inicio,
        'motivo': 'Transferencia de titularidad',
        'actor': user.userId,
    }
    try:
        db.execute(
            text(
                '''UPDATE vehiculo_sprint1 v SET fecha_fin=:fin,motivo_fin=:motivo,finalizado_por=:actor
                   WHERE v.vivienda_id=:vivienda AND v.proyecto_id=:proyecto AND v.fecha_fin IS NULL
                   AND EXISTS (SELECT 1 FROM ocupacion_sprint1 o WHERE o.vivienda_id=v.vivienda_id
                     AND o.proyecto_id=v.proyecto_id AND o.persona_id=v.persona_id
                     AND o.tipo='PROPIETARIO' AND o.fecha_fin IS NULL)'''
            ),
            params,
        )
        db.execute(
            text(
                '''UPDATE titularidad_sprint1 SET fecha_fin=:fin,motivo_fin=:motivo,finalizado_por=:actor
                   WHERE vivienda_id=:vivienda AND proyecto_id=:proyecto AND fecha_fin IS NULL'''
            ),
            params,
        )
        db.execute(
            text(
                '''UPDATE ocupacion_sprint1 SET fecha_fin=:fin,motivo_fin=:motivo,finalizado_por=:actor
                   WHERE vivienda_id=:vivienda AND proyecto_id=:proyecto AND tipo='PROPIETARIO' AND fecha_fin IS NULL'''
            ),
            params,
        )
        for titular in payload.titulares:
            db.execute(
                text(
                    '''INSERT INTO titularidad_sprint1 (proyecto_id,vivienda_id,persona_id,porcentaje,mandatario,fecha_inicio)
                       VALUES (:proyecto,:vivienda,:persona,:porcentaje,:mandatario,:fecha)'''
                ),
                {
                    'proyecto': proyecto,
                    'vivienda': vivienda_id,
                    'persona': titular.persona_id,
                    'porcentaje': titular.porcentaje,
                    'mandatario': titular.mandatario,
                    'fecha': payload.fecha_inicio,
                },
            )
        db.commit()
        return {'vivienda_id': vivienda_id, 'titulares': len(payload.titulares), 'fecha_inicio': payload.fecha_inicio}
    except IntegrityError:
        _conflicto(db)


@router.post('/viviendas/{vivienda_id}/deshabilitar')
async def deshabilitar_vivienda(
    vivienda_id: UUID,
    payload: BajaVivienda,
    request: Request,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(require_roles('ADMIN')),
):
    proyecto = get_conjunto_id_scope(user)
    vivienda = db.execute(
        text('SELECT id FROM vivienda_sprint1 WHERE id=:id AND proyecto_id=:proyecto AND activa FOR UPDATE'),
        {'id': vivienda_id, 'proyecto': proyecto},
    ).first()
    if not vivienda:
        raise HTTPException(status_code=404, detail='Vivienda activa no encontrada')
    ocupada = db.execute(
        text(
            '''SELECT 1 FROM ocupacion_sprint1 WHERE vivienda_id=:id AND proyecto_id=:proyecto AND fecha_fin IS NULL
               UNION ALL SELECT 1 FROM titularidad_sprint1 WHERE vivienda_id=:id AND proyecto_id=:proyecto AND fecha_fin IS NULL LIMIT 1'''
        ),
        {'id': vivienda_id, 'proyecto': proyecto},
    ).first()
    if ocupada:
        raise HTTPException(status_code=409, detail='Cierre primero las titularidades y ocupaciones vigentes')
    await exigir_saldo_disponible(
        request.app.state.finances_service_client,
        str(vivienda_id),
        request.headers.get('authorization'),
    )
    row = db.execute(
        text(
            '''UPDATE vivienda_sprint1 SET activa=false,fecha_baja=:fecha,motivo_baja=:motivo,baja_por=:actor
               WHERE id=:id AND proyecto_id=:proyecto RETURNING id,activa,fecha_baja,motivo_baja,baja_por'''
        ),
        {
            'id': vivienda_id,
            'proyecto': proyecto,
            'fecha': payload.fecha_baja,
            'motivo': payload.motivo.strip(),
            'actor': user.userId,
        },
    ).mappings().one()
    db.commit()
    return dict(row)


@router.get('/ocupaciones')
def listar_ocupaciones(
    solo_mios: bool = False,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(require_roles(*LECTURA)),
):
    proyecto = get_conjunto_id_scope(user)
    restringido = solo_mios or not bool(set(user.roles) & {'ADMIN', 'PRESIDENTE', 'SECRETARIO', 'TESORERO'})
    rows = db.execute(
        text(
            '''SELECT o.*, p.nombres, v.codigo AS vivienda_codigo
               FROM ocupacion_sprint1 o JOIN persona_conjunto p ON p.id=o.persona_id AND p.proyecto_id=o.proyecto_id
               JOIN vivienda_sprint1 v ON v.id=o.vivienda_id AND v.proyecto_id=o.proyecto_id
               WHERE o.proyecto_id=:proyecto AND (:restringido=false OR p.usuario_id=:usuario)
               ORDER BY o.fecha_inicio DESC'''
        ),
        {'proyecto': proyecto, 'restringido': restringido, 'usuario': user.userId},
    ).mappings().all()
    return [dict(row) for row in rows]


@router.post('/ocupaciones', status_code=status.HTTP_201_CREATED)
async def crear_ocupacion(
    payload: OcupacionNueva,
    request: Request,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(require_roles('ADMIN', 'SECRETARIO')),
):
    proyecto = get_conjunto_id_scope(user)
    vivienda = db.execute(
        text('SELECT id FROM vivienda_sprint1 WHERE id=:id AND proyecto_id=:proyecto AND activa FOR UPDATE'),
        {'id': payload.vivienda_id, 'proyecto': proyecto},
    ).first()
    persona = db.execute(
        text('SELECT id FROM persona_conjunto WHERE id=:id AND proyecto_id=:proyecto AND activa FOR UPDATE'),
        {'id': payload.persona_id, 'proyecto': proyecto},
    ).first()
    if not vivienda or not persona:
        raise HTTPException(status_code=404, detail='Vivienda o persona no encontrada')
    if payload.tipo == 'ARRENDATARIO':
        await exigir_saldo_disponible(
            request.app.state.finances_service_client,
            str(payload.vivienda_id),
            request.headers.get('authorization'),
        )
    if payload.tipo == 'PROPIETARIO' and not db.execute(
        text(
            '''SELECT 1 FROM titularidad_sprint1
               WHERE vivienda_id=:vivienda AND persona_id=:persona AND proyecto_id=:proyecto AND fecha_fin IS NULL'''
        ),
        {'vivienda': payload.vivienda_id, 'persona': payload.persona_id, 'proyecto': proyecto},
    ).first():
        raise HTTPException(status_code=422, detail='El ocupante debe ser titular vigente')
    try:
        row = db.execute(
            text(
                '''INSERT INTO ocupacion_sprint1
                   (proyecto_id,vivienda_id,persona_id,tipo,contrato,responsable_expensas,fecha_inicio)
                   VALUES (:proyecto,:vivienda_id,:persona_id,:tipo,:contrato,:responsable_expensas,:fecha_inicio) RETURNING *'''
            ),
            {'proyecto': proyecto, **payload.model_dump()},
        ).mappings().one()
        db.commit()
        return dict(row)
    except IntegrityError:
        _conflicto(db)


@router.post('/ocupaciones/{ocupacion_id}/finalizar')
def finalizar_ocupacion(
    ocupacion_id: UUID,
    payload: Finalizacion,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(require_roles('ADMIN', 'SECRETARIO')),
):
    proyecto = get_conjunto_id_scope(user)
    ocupacion = db.execute(
        text(
            'SELECT * FROM ocupacion_sprint1 WHERE id=:id AND proyecto_id=:proyecto AND fecha_fin IS NULL FOR UPDATE'
        ),
        {'id': ocupacion_id, 'proyecto': proyecto},
    ).mappings().first()
    if not ocupacion:
        raise HTTPException(status_code=404, detail='Ocupación activa no encontrada')
    if payload.fecha_fin < ocupacion['fecha_inicio']:
        raise HTTPException(status_code=422, detail='La fecha fin es anterior al inicio')
    params = {
        'fin': payload.fecha_fin,
        'motivo': payload.motivo.strip(),
        'actor': user.userId,
        'proyecto': proyecto,
        'vivienda': ocupacion['vivienda_id'],
        'persona': ocupacion['persona_id'],
        'id': ocupacion_id,
    }
    try:
        db.execute(
            text(
                '''UPDATE vehiculo_sprint1 SET fecha_fin=:fin,motivo_fin=:motivo,finalizado_por=:actor
                   WHERE proyecto_id=:proyecto AND vivienda_id=:vivienda AND persona_id=:persona AND fecha_fin IS NULL'''
            ),
            params,
        )
        db.execute(
            text(
                '''UPDATE ocupacion_sprint1 SET fecha_fin=:fin,motivo_fin=:motivo,finalizado_por=:actor
                   WHERE id=:id AND proyecto_id=:proyecto'''
            ),
            params,
        )
        db.commit()
        return {'id': ocupacion_id, 'fecha_fin': payload.fecha_fin}
    except IntegrityError:
        _conflicto(db)


@router.get('/vehiculos')
def listar_vehiculos(
    solo_mios: bool = False,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(require_roles(*LECTURA)),
):
    proyecto = get_conjunto_id_scope(user)
    restringido = solo_mios or not bool(set(user.roles) & {'ADMIN', 'PRESIDENTE', 'SECRETARIO', 'TESORERO'})
    rows = db.execute(
        text(
            '''SELECT v.*, p.nombres, h.codigo AS vivienda_codigo FROM vehiculo_sprint1 v
               JOIN persona_conjunto p ON p.id=v.persona_id AND p.proyecto_id=v.proyecto_id
               JOIN vivienda_sprint1 h ON h.id=v.vivienda_id AND h.proyecto_id=v.proyecto_id
               WHERE v.proyecto_id=:proyecto AND (:restringido=false OR p.usuario_id=:usuario)
               ORDER BY v.fecha_inicio DESC'''
        ),
        {'proyecto': proyecto, 'restringido': restringido, 'usuario': user.userId},
    ).mappings().all()
    return [dict(row) for row in rows]


@router.post('/vehiculos', status_code=status.HTTP_201_CREATED)
def crear_vehiculo(
    payload: VehiculoNuevo,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(require_roles('ADMIN', 'SECRETARIO')),
):
    proyecto = get_conjunto_id_scope(user)
    ocupacion = db.execute(
        text(
            '''SELECT id FROM ocupacion_sprint1 WHERE proyecto_id=:proyecto AND vivienda_id=:vivienda
               AND persona_id=:persona AND fecha_fin IS NULL AND fecha_inicio<=:fecha FOR UPDATE'''
        ),
        {
            'proyecto': proyecto,
            'vivienda': payload.vivienda_id,
            'persona': payload.persona_id,
            'fecha': payload.fecha_inicio,
        },
    ).first()
    if not ocupacion:
        raise HTTPException(
            status_code=422,
            detail='El vehículo debe pertenecer a un ocupante vigente de la vivienda',
        )
    try:
        datos = payload.model_dump()
        datos['placa'] = payload.placa.upper()
        row = db.execute(
            text(
                '''INSERT INTO vehiculo_sprint1 (proyecto_id,vivienda_id,persona_id,placa,marca,color,tipo,fecha_inicio)
                   VALUES (:proyecto,:vivienda_id,:persona_id,:placa,:marca,:color,:tipo,:fecha_inicio) RETURNING *'''
            ),
            {'proyecto': proyecto, **datos},
        ).mappings().one()
        db.commit()
        return dict(row)
    except IntegrityError:
        _conflicto(db)


@router.post('/vehiculos/{vehiculo_id}/finalizar')
def finalizar_vehiculo(
    vehiculo_id: UUID,
    payload: Finalizacion,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(require_roles('ADMIN', 'SECRETARIO')),
):
    proyecto = get_conjunto_id_scope(user)
    vehicle = db.execute(
        text(
            'SELECT fecha_inicio FROM vehiculo_sprint1 WHERE id=:id AND proyecto_id=:proyecto AND fecha_fin IS NULL FOR UPDATE'
        ),
        {'id': vehiculo_id, 'proyecto': proyecto},
    ).first()
    if not vehicle:
        raise HTTPException(status_code=404, detail='Vehículo activo no encontrado')
    if payload.fecha_fin < vehicle.fecha_inicio:
        raise HTTPException(status_code=422, detail='La fecha fin es anterior al inicio')
    db.execute(
        text(
            'UPDATE vehiculo_sprint1 SET fecha_fin=:fin,motivo_fin=:motivo,finalizado_por=:actor '
            'WHERE id=:id AND proyecto_id=:proyecto'
        ),
        {
            'id': vehiculo_id,
            'proyecto': proyecto,
            'fin': payload.fecha_fin,
            'motivo': payload.motivo.strip(),
            'actor': user.userId,
        },
    )
    db.commit()
    return {'id': vehiculo_id, 'fecha_fin': payload.fecha_fin}


@router.post('/personas/{persona_id}/vinculo-usuario')
async def vincular_usuario(
    persona_id: UUID,
    payload: VinculoUsuario,
    request: Request,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(require_roles('ADMIN')),
):
    proyecto = get_conjunto_id_scope(user)
    persona = db.execute(
        text(
            'SELECT id, identificacion, usuario_id FROM persona_conjunto '
            'WHERE id=:id AND proyecto_id=:proyecto AND activa FOR UPDATE'
        ),
        {'id': persona_id, 'proyecto': proyecto},
    ).mappings().first()
    if not persona:
        raise HTTPException(status_code=404, detail='Persona no encontrada')
    if persona['usuario_id'] is not None and persona['usuario_id'] != payload.usuario_id:
        raise HTTPException(status_code=409, detail='La persona ya está vinculada a otra cuenta')
    auth = request.headers.get('authorization', '')
    if not auth.lower().startswith('bearer '):
        raise HTTPException(status_code=401, detail='Se requiere autenticación')
    try:
        response = await request.app.state.user_service_client.get(
            f'/api/v1/users/conjunto/{proyecto}',
            headers={'Authorization': auth},
        )
    except httpx.RequestError:
        raise HTTPException(status_code=503, detail='No se pudo validar la cuenta en el servicio de usuarios')
    if response.status_code != 200:
        raise HTTPException(status_code=503, detail='No se pudo validar la cuenta en el servicio de usuarios')
    try:
        entries = response.json()
        matched = any(
            str(entry.get('id')) == str(payload.usuario_id)
            and entry.get('cedula') == persona['identificacion']
            and entry.get('estado') is True
            and entry.get('asignacionEstado') is True
            for entry in entries
        )
    except (TypeError, ValueError, AttributeError):
        raise HTTPException(status_code=502, detail='Respuesta inválida del servicio de usuarios')
    if not matched:
        raise HTTPException(
            status_code=422,
            detail='La cuenta no tiene pertenencia activa o no coincide su identificación',
        )
    try:
        db.execute(
            text('UPDATE persona_conjunto SET usuario_id=:usuario WHERE id=:id AND proyecto_id=:proyecto'),
            {'usuario': payload.usuario_id, 'id': persona_id, 'proyecto': proyecto},
        )
        db.commit()
    except IntegrityError:
        _conflicto(db)
    return {'persona_id': persona_id, 'usuario_id': payload.usuario_id}


@router.get('/anexos')
def listar_anexos(
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(require_roles('ADMIN', 'PRESIDENTE', 'SECRETARIO', 'TESORERO')),
):
    rows = db.execute(
        text(
            '''SELECT a.id,a.codigo,a.tipo,a.proyecto_habitacional_id,
               aa.id AS asignacion_id,aa.vivienda_id,aa.fecha_inicio
               FROM anexo a LEFT JOIN asignacion_anexo_sprint1 aa ON aa.anexo_id=a.id
               AND aa.proyecto_id=a.proyecto_habitacional_id AND aa.fecha_fin IS NULL
               WHERE a.proyecto_habitacional_id=:proyecto ORDER BY a.codigo'''
        ),
        {'proyecto': get_conjunto_id_scope(user)},
    ).mappings().all()
    return [dict(row) for row in rows]


@router.post('/anexos', status_code=status.HTTP_201_CREATED)
def crear_anexo(
    payload: AnexoNuevo,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(require_roles('ADMIN')),
):
    proyecto = get_conjunto_id_scope(user)
    project = db.execute(text('SELECT 1 FROM proyecto_habitacional WHERE id=:id FOR UPDATE'), {'id': proyecto}).first()
    if not project:
        raise HTTPException(status_code=404, detail='Conjunto no configurado')
    prefijo = 'PARQ' if payload.tipo == 'PARQUEADERO' else 'BOD'
    codigo = (payload.codigo or '').strip().upper()
    if not codigo:
        ultimo = db.execute(
            text(
                '''SELECT COALESCE(MAX(CAST(substring(upper(codigo) FROM :patron) AS INTEGER)), 0)
                   FROM anexo
                   WHERE proyecto_habitacional_id=:proyecto AND upper(codigo) ~ :patron_full'''
            ),
            {
                'proyecto': proyecto,
                'patron': f'^{prefijo}-([0-9]+)$',
                'patron_full': f'^{prefijo}-[0-9]+$',
            },
        ).scalar_one()
        codigo = f'{prefijo}-{int(ultimo) + 1:03d}'
    if db.execute(
        text('SELECT 1 FROM anexo WHERE proyecto_habitacional_id=:proyecto AND upper(codigo)=:codigo'),
        {'proyecto': proyecto, 'codigo': codigo},
    ).first():
        raise HTTPException(status_code=409, detail='El código ya está registrado en el conjunto')
    row = db.execute(
        text('INSERT INTO anexo (codigo,tipo,proyecto_habitacional_id) VALUES (:codigo,:tipo,:proyecto) RETURNING *'),
        {'codigo': codigo, 'tipo': payload.tipo, 'proyecto': proyecto},
    ).mappings().one()
    db.commit()
    return dict(row)


@router.post('/asignaciones-anexo', status_code=status.HTTP_201_CREATED)
def asignar_anexo(
    payload: AsignacionAnexoNueva,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(require_roles('ADMIN')),
):
    proyecto = get_conjunto_id_scope(user)
    vivienda = db.execute(
        text('SELECT 1 FROM vivienda_sprint1 WHERE id=:vivienda AND proyecto_id=:proyecto AND activa FOR UPDATE'),
        {'vivienda': payload.vivienda_id, 'proyecto': proyecto},
    ).first()
    if not vivienda:
        raise HTTPException(status_code=404, detail='Vivienda no encontrada')
    try:
        row = db.execute(
            text(
                '''INSERT INTO asignacion_anexo_sprint1 (proyecto_id,vivienda_id,anexo_id,fecha_inicio)
                   VALUES (:proyecto,:vivienda_id,:anexo_id,:fecha_inicio) RETURNING *'''
            ),
            {'proyecto': proyecto, **payload.model_dump()},
        ).mappings().one()
        db.commit()
        return dict(row)
    except IntegrityError:
        _conflicto(db)


@router.post('/asignaciones-anexo/{asignacion_id}/finalizar')
def finalizar_anexo(
    asignacion_id: UUID,
    payload: Finalizacion,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(require_roles('ADMIN')),
):
    proyecto = get_conjunto_id_scope(user)
    asignacion = db.execute(
        text(
            '''SELECT fecha_inicio FROM asignacion_anexo_sprint1
               WHERE id=:id AND proyecto_id=:proyecto AND fecha_fin IS NULL FOR UPDATE'''
        ),
        {'id': asignacion_id, 'proyecto': proyecto},
    ).first()
    if not asignacion:
        raise HTTPException(status_code=404, detail='Asignación activa no encontrada')
    if payload.fecha_fin < asignacion.fecha_inicio:
        raise HTTPException(status_code=422, detail='La fecha fin es anterior al inicio')
    db.execute(
        text(
            '''UPDATE asignacion_anexo_sprint1 SET fecha_fin=:fin,motivo_fin=:motivo,finalizado_por=:actor
               WHERE id=:id AND proyecto_id=:proyecto'''
        ),
        {
            'id': asignacion_id,
            'proyecto': proyecto,
            'fin': payload.fecha_fin,
            'motivo': payload.motivo.strip(),
            'actor': user.userId,
        },
    )
    db.commit()
    return {'id': asignacion_id, 'fecha_fin': payload.fecha_fin}


@router.get('/visitas')
def listar_visitas(
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(require_roles('ADMIN', 'PRESIDENTE', 'SECRETARIO')),
):
    rows = db.execute(
        text('SELECT * FROM autorizacion_visita_sprint1 WHERE proyecto_id=:proyecto ORDER BY inicio DESC'),
        {'proyecto': get_conjunto_id_scope(user)},
    ).mappings().all()
    return [dict(row) for row in rows]


@router.post('/visitas', status_code=status.HTTP_201_CREATED)
def autorizar_visita(
    payload: VisitaNueva,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(require_roles('ADMIN')),
):
    proyecto = get_conjunto_id_scope(user)
    if not db.execute(
        text('SELECT 1 FROM vivienda_sprint1 WHERE id=:id AND proyecto_id=:proyecto AND activa'),
        {'id': payload.vivienda_id, 'proyecto': proyecto},
    ).first():
        raise HTTPException(status_code=404, detail='Vivienda no encontrada')
    try:
        datos = payload.model_dump()
        datos['placa'] = payload.placa.upper()
        row = db.execute(
            text(
                '''INSERT INTO autorizacion_visita_sprint1 (proyecto_id,vivienda_id,placa,inicio,fin,autorizado_por)
                   VALUES (:proyecto,:vivienda_id,:placa,:inicio,:fin,:actor) RETURNING *'''
            ),
            {'proyecto': proyecto, 'actor': user.userId, **datos},
        ).mappings().one()
        db.commit()
        return dict(row)
    except IntegrityError:
        _conflicto(db)


@router.post('/visitas/{visita_id}/cancelar')
def cancelar_visita(
    visita_id: UUID,
    payload: Cancelacion,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(require_roles('ADMIN')),
):
    row = db.execute(
        text(
            '''UPDATE autorizacion_visita_sprint1 SET cancelada_en=now(),motivo_cancelacion=:motivo,cancelado_por=:actor
               WHERE id=:id AND proyecto_id=:proyecto AND cancelada_en IS NULL RETURNING id'''
        ),
        {
            'id': visita_id,
            'proyecto': get_conjunto_id_scope(user),
            'motivo': payload.motivo.strip(),
            'actor': user.userId,
        },
    ).first()
    if not row:
        raise HTTPException(status_code=404, detail='Autorización no encontrada o cancelada')
    db.commit()
    return {'id': visita_id, 'cancelada': True}


@router.patch('/personas/{persona_id}')
def actualizar_persona(
    persona_id: UUID,
    payload: PersonaActualizada,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(require_roles('ADMIN', 'SECRETARIO')),
):
    row = db.execute(
        text(
            '''UPDATE persona_conjunto SET nombres=:nombres,telefono=:telefono,correo=:correo
               WHERE id=:id AND proyecto_id=:proyecto AND activa RETURNING *'''
        ),
        {'id': persona_id, 'proyecto': get_conjunto_id_scope(user), **payload.model_dump()},
    ).mappings().first()
    if not row:
        raise HTTPException(status_code=404, detail='Persona activa no encontrada')
    db.commit()
    return dict(row)


@router.post('/personas/{persona_id}/deshabilitar')
async def deshabilitar_persona(
    persona_id: UUID,
    payload: BajaVivienda,
    request: Request,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(require_roles('ADMIN')),
):
    """Baja lógica de una persona sin vínculos vigentes y sin deuda verificable."""
    proyecto = get_conjunto_id_scope(user)
    persona = db.execute(
        text('SELECT id FROM persona_conjunto WHERE id=:id AND proyecto_id=:proyecto AND activa FOR UPDATE'),
        {'id': persona_id, 'proyecto': proyecto},
    ).first()
    if not persona:
        raise HTTPException(status_code=404, detail='Persona activa no encontrada')
    params = {'persona': persona_id, 'proyecto': proyecto}
    vinculo = db.execute(
        text(
            '''SELECT 1 FROM titularidad_sprint1 WHERE persona_id=:persona AND proyecto_id=:proyecto AND fecha_fin IS NULL
               UNION ALL SELECT 1 FROM ocupacion_sprint1 WHERE persona_id=:persona AND proyecto_id=:proyecto AND fecha_fin IS NULL LIMIT 1'''
        ),
        params,
    ).first()
    if vinculo:
        raise HTTPException(status_code=409, detail='La persona todavía tiene titularidades u ocupaciones vigentes')
    fechas = db.execute(
        text(
            '''SELECT max(fin) FROM (
               SELECT fecha_fin AS fin FROM titularidad_sprint1 WHERE persona_id=:persona AND proyecto_id=:proyecto
               UNION ALL SELECT fecha_fin FROM ocupacion_sprint1 WHERE persona_id=:persona AND proyecto_id=:proyecto) historial'''
        ),
        params,
    ).scalar_one_or_none()
    if fechas and payload.fecha_baja < fechas:
        raise HTTPException(status_code=422, detail='La baja no puede preceder al último vínculo')
    viviendas_ids = db.execute(
        text(
            '''SELECT v.id FROM vivienda_sprint1 v WHERE v.proyecto_id=:proyecto AND
               (EXISTS (SELECT 1 FROM titularidad_sprint1 t WHERE t.vivienda_id=v.id AND t.proyecto_id=v.proyecto_id AND t.persona_id=:persona)
               OR EXISTS (SELECT 1 FROM ocupacion_sprint1 o WHERE o.vivienda_id=v.id AND o.proyecto_id=v.proyecto_id AND o.persona_id=:persona))
               ORDER BY v.id FOR UPDATE'''
        ),
        params,
    ).scalars().all()
    for vivienda in viviendas_ids:
        await exigir_saldo_disponible(
            request.app.state.finances_service_client,
            str(vivienda),
            request.headers.get('authorization'),
        )
    row = db.execute(
        text(
            '''UPDATE persona_conjunto SET activa=false,fecha_baja=:fecha,motivo_baja=:motivo,baja_por=:actor
               WHERE id=:persona AND proyecto_id=:proyecto RETURNING id,activa,fecha_baja,motivo_baja,baja_por'''
        ),
        params | {'fecha': payload.fecha_baja, 'motivo': payload.motivo.strip(), 'actor': user.userId},
    ).mappings().one()
    db.commit()
    return dict(row)


@router.get('/viviendas/{vivienda_id}/historial')
def historial_vivienda(
    vivienda_id: UUID,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(require_roles('ADMIN', 'PRESIDENTE', 'SECRETARIO', 'TESORERO')),
):
    proyecto = get_conjunto_id_scope(user)
    vivienda = db.execute(
        text('SELECT * FROM vivienda_sprint1 WHERE id=:id AND proyecto_id=:proyecto'),
        {'id': vivienda_id, 'proyecto': proyecto},
    ).mappings().first()
    if not vivienda:
        raise HTTPException(status_code=404, detail='Vivienda no encontrada')
    params = {'id': vivienda_id, 'proyecto': proyecto}
    titulares = db.execute(
        text(
            '''SELECT t.*,p.nombres,p.identificacion FROM titularidad_sprint1 t
               JOIN persona_conjunto p ON p.id=t.persona_id AND p.proyecto_id=t.proyecto_id
               WHERE t.vivienda_id=:id AND t.proyecto_id=:proyecto ORDER BY t.fecha_inicio DESC'''
        ),
        params,
    ).mappings().all()
    ocupaciones = db.execute(
        text(
            '''SELECT o.*,p.nombres,p.identificacion FROM ocupacion_sprint1 o
               JOIN persona_conjunto p ON p.id=o.persona_id AND p.proyecto_id=o.proyecto_id
               WHERE o.vivienda_id=:id AND o.proyecto_id=:proyecto ORDER BY o.fecha_inicio DESC'''
        ),
        params,
    ).mappings().all()
    vehiculos = db.execute(
        text('SELECT * FROM vehiculo_sprint1 WHERE vivienda_id=:id AND proyecto_id=:proyecto ORDER BY fecha_inicio DESC'),
        params,
    ).mappings().all()
    anexos = db.execute(
        text(
            '''SELECT aa.*,a.codigo,a.tipo FROM asignacion_anexo_sprint1 aa JOIN anexo a ON a.id=aa.anexo_id
               AND a.proyecto_habitacional_id=aa.proyecto_id WHERE aa.vivienda_id=:id AND aa.proyecto_id=:proyecto ORDER BY aa.fecha_inicio DESC'''
        ),
        params,
    ).mappings().all()
    visitas = db.execute(
        text('SELECT * FROM autorizacion_visita_sprint1 WHERE vivienda_id=:id AND proyecto_id=:proyecto ORDER BY inicio DESC'),
        params,
    ).mappings().all()
    return {
        'vivienda': dict(vivienda),
        'titularidades': [dict(row) for row in titulares],
        'ocupaciones': [dict(row) for row in ocupaciones],
        'vehiculos': [dict(row) for row in vehiculos],
        'anexos': [dict(row) for row in anexos],
        'visitas': [dict(row) for row in visitas],
    }
