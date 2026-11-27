import os
import unittest
import httpx
from uuid import uuid4
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker
from app.api.deps import get_db
from app.api.v1.endpoints.respaldo import router, QUERIES
from app.schemas.auth import AuthenticatedUser, ActiveConjunto
from app.security.dependencies import get_current_user

URL = os.environ.get('TEST_DATABASE_URL')

@unittest.skipUnless(URL, 'Requiere TEST_DATABASE_URL desechable')
class RespaldoPropiedadesTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.engine = create_engine(URL)
        cls.sessions = sessionmaker(bind=cls.engine)
        cls.app = FastAPI(); cls.app.include_router(router)
        cls.app.state.finances_service_client = httpx.AsyncClient(transport=httpx.MockTransport(
            lambda request: httpx.Response(200, json={'version':3, 'conjunto_id':201,
                'tablas':{'alicuota_obligations':[], 'payment_proofs':[], 'expenses':[], 'comprobante_secuencias':[]},
                'mantenimiento':{name:[] for name in ('amenities','daily_logs','incidents','incident_comments','reservations','work_orders')}})), base_url='http://finances')
        def db_override():
            with cls.sessions() as session: yield session
        cls.app.dependency_overrides[get_db] = db_override
        cls.user = AuthenticatedUser(userId=uuid4(), username='admin', email='a@example.com', roles=['ADMIN'], activeConjunto=ActiveConjunto(id=201,nombre='Uno',codigo='UNO',rol='ADMIN'))
        cls.app.dependency_overrides[get_current_user] = lambda: cls.user
        cls.client = TestClient(cls.app)
        with cls.engine.begin() as db:
            db.execute(text("INSERT INTO proyecto_habitacional (id,nombre,tipo_proyecto,tipo_desarrollo,regimen_propiedad) VALUES (201,'Uno','CONJUNTO','HORIZONTAL','PH'),(202,'Dos','CONJUNTO','HORIZONTAL','PH')"))
            db.execute(text("INSERT INTO vivienda_sprint1 (proyecto_id,codigo,tipo,ubicacion,area_m2,alicuota_pct) VALUES (201,'UNO','CASA','A',100,100),(202,'DOS','CASA','B',100,100)"))

    def test_exporta_solo_conjunto_y_rechaza_rol_no_autorizado(self):
        self.user.roles = ['ADMIN']; self.user.activeConjunto.id = 201
        response = self.client.post('/catastro/exportar-respaldo', headers={'Authorization':'Bearer valido'})
        self.assertEqual(response.status_code,200,response.text)
        dump = response.json(); self.assertEqual(set(dump['tablas']),set(QUERIES))
        self.assertEqual([v['codigo'] for v in dump['tablas']['vivienda_sprint1']],['UNO'])
        self.user.roles = ['RESIDENTE']
        self.assertEqual(self.client.post('/catastro/exportar-respaldo').status_code,403)

    def test_rechaza_heredados_sin_asignacion_y_libera_bloqueo(self):
        self.user.roles = ['ADMIN']; self.user.activeConjunto.id = 201
        with self.engine.begin() as db:
            db.execute(text("INSERT INTO blocks (codigo,nombre) VALUES ('LEGADO','Sin asignar')"))
        try:
            self.assertEqual(self.client.post('/catastro/exportar-respaldo').status_code,409)
            with self.engine.connect() as db:
                self.assertTrue(db.execute(text("SELECT pg_try_advisory_lock(hashtext('sgc_backup_write_gate'))")).scalar_one())
                db.execute(text("SELECT pg_advisory_unlock(hashtext('sgc_backup_write_gate'))"))
        finally:
            with self.engine.begin() as db: db.execute(text("DELETE FROM blocks WHERE codigo='LEGADO'"))

    def test_z_falla_finanzas_y_libera_bloqueo(self):
        self.user.roles = ['ADMIN']; self.user.activeConjunto.id = 201
        def unavailable(request):
            raise httpx.ConnectError('servicio fuera de línea')
        self.app.state.finances_service_client = httpx.AsyncClient(transport=httpx.MockTransport(unavailable), base_url='http://finances')
        response = self.client.post('/catastro/exportar-respaldo', headers={'Authorization':'Bearer valido'})
        self.assertEqual(response.status_code, 503)
        with self.engine.connect() as db:
            self.assertTrue(db.execute(text("SELECT pg_try_advisory_lock(hashtext('sgc_backup_write_gate'))")).scalar_one())
            db.execute(text("SELECT pg_advisory_unlock(hashtext('sgc_backup_write_gate'))"))

if __name__ == '__main__': unittest.main()
