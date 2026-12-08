"""Exportación interna de propiedades con pausa y ámbito explícito."""
from fastapi import APIRouter, Depends, HTTPException, Request, status
import httpx
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.api.deps import get_db
from app.api.v1.endpoints.properties import get_conjunto_id_scope
from app.schemas.auth import AuthenticatedUser
from app.security.dependencies import require_roles

router = APIRouter(prefix='/catastro', tags=['Respaldo'])
FINANCE_TABLES = (
    'alicuota_obligations', 'payment_proofs', 'expenses', 'comprobante_secuencias',
    'presupuestos_anuales', 'rubros', 'presupuesto_lineas', 'cierres_mensuales',
    'cuotas_extraordinarias', 'ingresos', 'payment_allocations', 'acuerdos_pago',
    'acuerdo_cuotas', 'restricciones_mora', 'fondo_reserva_movimientos', 'anticipos',
)

# Consultas estáticas: las relaciones heredadas siguen sus claves compuestas.
QUERIES = {
    'proyecto_habitacional': 'SELECT to_jsonb(t) FROM proyecto_habitacional t WHERE t.id=:proyecto',
    'configuracion_conjunto': 'SELECT to_jsonb(t) FROM configuracion_conjunto t WHERE t.proyecto_id=:proyecto',
    'etapa': 'SELECT to_jsonb(t) FROM etapa t WHERE t.proyecto_habitacional_id=:proyecto',
    'manzana': 'SELECT to_jsonb(t) FROM manzana t WHERE t.etapa_proyecto_habitacional_id=:proyecto',
    'bloque_torre': 'SELECT to_jsonb(t) FROM bloque_torre t WHERE t.manzana_etapa_proyecto_habitacional_id=:proyecto',
    'piso_nivel': 'SELECT to_jsonb(t) FROM piso_nivel t WHERE t.bloque_torre_manzana_etapa_proyecto_habitacional_id=:proyecto',
    'unidad_inmobiliaria': 'SELECT to_jsonb(t) FROM unidad_inmobiliaria t WHERE t.manzana_etapa_proyecto_habitacional_id=:proyecto',
    'titularidad': 'SELECT to_jsonb(t) FROM titularidad t WHERE t.unidad_inmobiliaria_manzana_etapa_proyecto_habitacional_id=:proyecto',
    'persona': '''SELECT to_jsonb(p) FROM persona p WHERE EXISTS (SELECT 1 FROM titularidad t
       WHERE t.persona_id=p.id AND t.unidad_inmobiliaria_manzana_etapa_proyecto_habitacional_id=:proyecto)''',
    'anexo': 'SELECT to_jsonb(t) FROM anexo t WHERE t.proyecto_habitacional_id=:proyecto',
    'area_comun': 'SELECT to_jsonb(t) FROM area_comun t WHERE t.proyecto_habitacional_id=:proyecto',
    'sector_sprint1': 'SELECT to_jsonb(t) FROM sector_sprint1 t WHERE t.proyecto_id=:proyecto',
    **{name: f'SELECT to_jsonb(t) FROM {name} t WHERE t.proyecto_id=:proyecto' for name in (
        'vivienda_sprint1', 'persona_conjunto', 'titularidad_sprint1', 'ocupacion_sprint1',
        'asignacion_anexo_sprint1', 'vehiculo_sprint1', 'autorizacion_visita_sprint1',
        'asamblea', 'asamblea_representacion', 'asamblea_asistencia', 'asamblea_votacion',
        'asamblea_resolucion', 'asamblea_acta', 'asamblea_notificacion',
        'directorio_periodo', 'directorio_miembro', 'directorio_sesion', 'administrador_conjunto')},
}


@router.post('/exportar-respaldo')
async def exportar_respaldo(request: Request, db: Session = Depends(get_db), user: AuthenticatedUser = Depends(require_roles('ADMIN'))):
    proyecto = get_conjunto_id_scope(user)
    try:
        # El bloqueo exclusivo espera escrituras en curso; el middleware rechaza las nuevas.
        db.execute(text("SET LOCAL lock_timeout = '10s'"))
        db.execute(text("SET LOCAL TIME ZONE 'UTC'"))
        db.execute(text("SELECT pg_advisory_xact_lock(hashtext('sgc_backup_write_gate'))"))
        for table in ('blocks', 'housing_units', 'occupancies', 'vehicles', 'legacy_occupancies', 'legacy_vehicles'):
            # Identificadores de una lista cerrada, no derivados de la petición.
            if db.execute(text(f'SELECT EXISTS (SELECT 1 FROM {table} LIMIT 1)')).scalar_one():
                raise HTTPException(status_code=409, detail='Hay datos heredados sin conjunto asignado; revise el mapeo antes de respaldar')
        sin_proyecto = db.execute(text('''SELECT EXISTS (SELECT 1 FROM persona p
          WHERE NOT EXISTS (SELECT 1 FROM titularidad t WHERE t.persona_id=p.id))''')).scalar_one()
        if sin_proyecto:
            raise HTTPException(status_code=409, detail='Hay personas heredadas sin conjunto identificable')
        datos = {name: list(db.execute(text(query), {'proyecto':proyecto}).scalars().all())
                 for name, query in QUERIES.items()}
        if len(datos['proyecto_habitacional']) != 1:
            raise HTTPException(status_code=404, detail='Conjunto no configurado en propiedades')
        authorization = request.headers.get('authorization', '')
        if not authorization.lower().startswith('bearer '):
            raise HTTPException(status_code=401, detail='Se requiere autenticación')
        try:
            response = await request.app.state.finances_service_client.post(
                '/api/v1/interno/exportar-respaldo', headers={'Authorization': authorization}, timeout=40.0)
        except httpx.RequestError:
            raise HTTPException(status_code=503, detail='No se pudo obtener el respaldo financiero')
        if response.status_code == 409:
            raise HTTPException(status_code=409, detail='Hay datos financieros sin conjunto asignado')
        if response.status_code != 200:
            raise HTTPException(status_code=503, detail='No se pudo obtener el respaldo financiero')
        try:
            finances = response.json()
            if (finances.get('version') != 5 or finances.get('conjunto_id') != proyecto
                    or not isinstance(finances.get('tablas'), dict)
                    or any(not isinstance(finances['tablas'].get(name), list) for name in FINANCE_TABLES)
                    or not isinstance(finances.get('mantenimiento'), dict)
                    or any(not isinstance(finances['mantenimiento'].get(name), list)
                           for name in ('amenities', 'daily_logs', 'incidents', 'incident_comments', 'reservations', 'work_orders'))):
                raise ValueError('Exportación financiera incompleta')
        except (ValueError, TypeError, AttributeError):
            raise HTTPException(status_code=503, detail='Respuesta financiera inválida')
        return {'version':6, 'proyecto_id':proyecto, 'tablas':datos, 'finanzas':finances['tablas'], 'mantenimiento':finances['mantenimiento']}
    except HTTPException:
        raise
    except SQLAlchemyError:
        raise HTTPException(status_code=503, detail='No se pudo obtener la copia coherente de propiedades')
    finally:
        # También libera el bloqueo ante desconexiones o errores.
        db.rollback()
