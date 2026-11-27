"""Datos sintéticos, explícitos y repetibles para una instalación local de Los Pinos.

Exige --confirmar-demo y URLs separadas en SGC_DEMO_USERS_URL,
SGC_DEMO_PROPERTIES_URL y SGC_DEMO_FINANCES_URL. No modifica ni relaciona
obligaciones heredadas sin conjunto. No ejecutar en una instalación real.
"""
import argparse
import os
from datetime import date
from uuid import NAMESPACE_URL, uuid5

import psycopg
from psycopg.types.json import Jsonb


def demo_id(name):
    return uuid5(NAMESPACE_URL, 'sgc-demo-los-pinos/' + name)


def connection(name):
    value = os.environ.get(name)
    if not value:
        raise SystemExit(f'Falta definir {name}')
    return psycopg.connect(value)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--confirmar-demo', action='store_true')
    args = parser.parse_args()
    if not args.confirmar_demo:
        raise SystemExit('Esta carga es solo para demostración local; indique --confirmar-demo')
    with connection('SGC_DEMO_USERS_URL') as users:
        actor = users.execute("SELECT u.id FROM users u JOIN user_conjunto_roles x ON x.user_id=u.id JOIN roles r ON r.id=x.role_id JOIN conjuntos c ON c.id=x.conjunto_id WHERE c.id=1 AND c.codigo='LOS-PINOS' AND u.email='jordanoguaman09@gmail.com' AND x.estado AND r.rol='ADMIN'").fetchone()
        resident = users.execute("SELECT u.id FROM users u JOIN user_conjunto_roles x ON x.user_id=u.id JOIN roles r ON r.id=x.role_id JOIN conjuntos c ON c.id=x.conjunto_id WHERE c.id=1 AND c.codigo='LOS-PINOS' AND u.email='lcastro@example.com' AND x.estado AND r.rol IN ('RESIDENTE','CLIENTE')").fetchone()
        if not actor or not resident:
            raise SystemExit('No se encontraron el administrador y el residente de prueba de Los Pinos')
    today = date.today()
    month = today.replace(day=1)
    homes = [('A-01', 'A', 'lcastro@example.com'), ('A-02', 'A', 'demo-a02@example.com'), ('B-01', 'B', 'demo-b01@example.com'), ('B-02', 'B', 'demo-b02@example.com')]
    with connection('SGC_DEMO_PROPERTIES_URL') as db:
        project = db.execute('SELECT nombre,tipo_proyecto,tipo_desarrollo FROM proyecto_habitacional WHERE id=1 FOR UPDATE').fetchone()
        if not project or project[0] != 'Conjunto Residencial Los Pinos' or project[1] not in ('MIXTO','CONJUNTO') or project[2] not in ('ETAPAS','HORIZONTAL'):
            raise SystemExit('El proyecto no coincide con Los Pinos horizontal; no se modificaron datos')
        occupied = db.execute("SELECT COUNT(*) FROM vivienda_sprint1 WHERE proyecto_id=1 AND id <> ALL(%s)", ([demo_id('casa-'+code) for code, _, _ in homes],)).fetchone()[0]
        if occupied:
            raise SystemExit('Hay viviendas no demostrativas; la siembra se detuvo para evitar mezclar datos')
        db.execute("UPDATE proyecto_habitacional SET tipo_proyecto='CONJUNTO', tipo_desarrollo='HORIZONTAL', direccion=COALESCE(NULLIF(direccion,''),'DEMO: dirección por confirmar'), representante_legal=COALESCE(NULLIF(representante_legal,''),'DEMO: administración'), reglamento=COALESCE(NULLIF(reglamento,''),'DEMO: sustituir por el reglamento vigente') WHERE id=1")
        params = {'cobro': {'dia_limite': 10, 'tipo_mora': 'PORCENTAJE', 'valor_mora': 30, 'fondo_reserva_pct': 0}, 'asamblea': {'periodicidad_meses': 12, 'plazo_convocatoria_dias': 7, 'quorum_pct': 50, 'segunda_convocatoria_minutos': 30, 'voto': 'PERSONA'}, 'cargos': [{'nombre': 'Administrador', 'asignacion': 'ELECCION', 'limite_gasto': 1000, 'unidad_limite': 'SALARIOS_BASICOS'}, {'nombre': 'Presidente', 'asignacion': 'ELECCION', 'limite_gasto': 2000, 'unidad_limite': 'SALARIOS_BASICOS'}], 'numero_inicial_recibo': 1, 'numero_inicial_egreso': 1, 'numero_inicial_cheque': 1}
        db.execute('INSERT INTO configuracion_conjunto(proyecto_id,vigente_desde,datos,creado_por) SELECT 1,%s,%s,%s WHERE NOT EXISTS (SELECT 1 FROM configuracion_conjunto WHERE proyecto_id=1)', (month, Jsonb(params), actor[0]))
        stage = demo_id('etapa')
        db.execute("INSERT INTO sector_sprint1(id,proyecto_id,tipo,codigo,nombre) VALUES (%s,1,'ETAPA','DEMO-E1','DEMO · Etapa 1') ON CONFLICT DO NOTHING", (stage,))
        for code in ('A', 'B'):
            db.execute("INSERT INTO sector_sprint1(id,proyecto_id,tipo,codigo,nombre,padre_id) VALUES (%s,1,'MANZANA',%s,%s,%s) ON CONFLICT DO NOTHING", (demo_id('manzana-'+code), 'DEMO-MZ-'+code, 'DEMO · Manzana '+code, stage))
        for index, (code, block, email) in enumerate(homes, start=1):
            home_id, person_id = demo_id('casa-'+code), demo_id('persona-'+code)
            db.execute("INSERT INTO vivienda_sprint1(id,proyecto_id,codigo,tipo,ubicacion,area_m2,alicuota_pct,sector_id) VALUES (%s,1,%s,'CASA',%s,120,25,%s) ON CONFLICT DO NOTHING", (home_id, 'DEMO-'+code, 'DEMO · Manzana '+block, demo_id('manzana-'+block)))
            db.execute('INSERT INTO persona_conjunto(id,proyecto_id,identificacion,nombres,telefono,correo,usuario_id) VALUES (%s,1,%s,%s,%s,%s,%s) ON CONFLICT DO NOTHING', (person_id, 'DEMO-'+code, 'DEMO · Residente '+code, '0000000000', email, resident[0] if index == 1 else None))
            db.execute("INSERT INTO titularidad_sprint1(id,proyecto_id,vivienda_id,persona_id,porcentaje,fecha_inicio) VALUES (%s,1,%s,%s,100,%s) ON CONFLICT DO NOTHING", (demo_id('titular-'+code), home_id, person_id, month))
    with connection('SGC_DEMO_FINANCES_URL') as db:
        rubro = db.execute("INSERT INTO rubros(conjunto_id,codigo,nombre,tipo,base_reglamentaria) VALUES (1,'DEMO-EXP','DEMO · Expensas','INGRESO','Datos de demostración') ON CONFLICT (conjunto_id,codigo) DO UPDATE SET codigo=EXCLUDED.codigo RETURNING id").fetchone()[0]
        db.execute("INSERT INTO rubros(conjunto_id,codigo,nombre,tipo,base_reglamentaria) VALUES (1,'DEMO-GASTO','DEMO · Mantenimiento','EGRESO','Datos de demostración') ON CONFLICT (conjunto_id,codigo) DO NOTHING")
        for index, (code, _, _) in enumerate(homes, start=1):
            home_id = demo_id('casa-'+code)
            existing = db.execute("SELECT id FROM alicuota_obligations WHERE conjunto_id=1 AND vivienda_id=%s AND period=%s AND type='ORDINARIA'", (home_id, month.strftime('%Y-%m'))).fetchone()
            if existing:
                continue
            status = 'PAGADO' if index == 1 else 'PENDIENTE'
            entry = db.execute("INSERT INTO alicuota_obligations(unit_id,conjunto_id,vivienda_id,unit_code,resident_name,period,type,issue_date,due_date,base_amount,late_fee,total_amount,status,created_at,rubro_id) VALUES (0,1,%s,%s,%s,%s,'ORDINARIA',%s,%s,50,0,50,%s,CURRENT_TIMESTAMP,%s) RETURNING id", (home_id, 'DEMO-'+code, 'DEMO · Residente '+code, month.strftime('%Y-%m'), month, month.replace(day=10), status, rubro)).fetchone()[0]
            if index == 1:
                db.execute("INSERT INTO payment_proofs(alicuota_id,amount,reference_number,bank_name,payment_date,status,payment_method,concepto,official_receipt_number,reviewed_by,reviewed_at,created_at) VALUES (%s,50,'DEMO-PAGO-A01','DEMO',%s,'APROBADO','EFECTIVO','Pago de demostración','DEMO-REC-001','DEMO',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)", (entry, month))
        print('Datos de demostración creados o verificados para Los Pinos; no se alteraron obligaciones heredadas.')


if __name__ == '__main__':
    main()
