"""Integración contra una base PostgreSQL desechable con migraciones aplicadas."""
import os
import unittest
from datetime import date
from uuid import uuid4
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker
from app.api.deps import get_db
from app.api.v1.endpoints.configuracion import router, _next_month
from app.schemas.auth import AuthenticatedUser, ActiveConjunto
from app.security.dependencies import get_current_user

URL = os.environ.get('TEST_DATABASE_URL')


@unittest.skipUnless(URL, 'Requiere TEST_DATABASE_URL de una base desechable')
class ConfiguracionTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.engine = create_engine(URL)
        with cls.engine.begin() as connection:
            connection.execute(text('DELETE FROM configuracion_conjunto WHERE proyecto_id IN (1, 2)'))
            connection.execute(text('DELETE FROM proyecto_habitacional WHERE id IN (1, 2)'))
        cls.session = sessionmaker(bind=cls.engine)
        cls.app = FastAPI()
        cls.app.include_router(router)
        def db_override():
            with cls.session() as session:
                yield session
        cls.app.dependency_overrides[get_db] = db_override
        cls.user = AuthenticatedUser(userId=uuid4(), username='admin', email='a@example.com', roles=['ADMIN'], activeConjunto=ActiveConjunto(id=1, nombre='Uno', codigo='UNO', rol='ADMIN'))
        cls.app.dependency_overrides[get_current_user] = lambda: cls.user
        cls.client = TestClient(cls.app)

    def test_aislamiento_versiones_y_roles(self):
        proyecto = {'nombre':'Uno', 'direccion':'Calle 1', 'representante_legal':'Ana', 'reglamento':'Reglas', 'tipo_proyecto':'CONJUNTO', 'tipo_desarrollo':'HORIZONTAL', 'regimen_propiedad':'Propiedad horizontal'}
        self.assertEqual(self.client.put('/configuracion/proyecto', json=proyecto).status_code, 200)
        fecha_asamblea = _next_month(date.today()).isoformat()
        parametros = {'cobro': {'dia_limite':10,'tipo_mora':'PORCENTAJE','valor_mora':30,'fondo_reserva_pct':5}, 'asamblea': {'fecha_asamblea':fecha_asamblea,'plazo_convocatoria_dias':7,'quorum_pct':50,'segunda_convocatoria_minutos':30,'voto':'PERSONA'}, 'cargos':[{'nombre':'Presidente','asignacion':'ELECCION','limite_gasto':2,'unidad_limite':'SALARIOS_BASICOS'}], 'numero_inicial_recibo':1,'numero_inicial_egreso':1,'numero_inicial_cheque':1}
        body = {'vigente_desde':_next_month(date.today()).isoformat(), 'parametros':parametros}
        self.assertEqual(self.client.post('/configuracion/parametros', json=body).status_code, 201)
        self.assertEqual(self.client.get('/configuracion').json()['versiones'][0]['datos']['asamblea']['fecha_asamblea'], fecha_asamblea)
        self.assertEqual(self.client.post('/configuracion/parametros', json=body).status_code, 409)
        body['vigente_desde'] = date.today().replace(day=1).isoformat()
        self.assertEqual(self.client.post('/configuracion/parametros', json=body).status_code, 422)
        self.assertEqual(len(self.client.get('/configuracion').json()['versiones']), 1)
        self.user.activeConjunto.id = 2
        self.assertEqual(self.client.get('/configuracion').status_code, 404)
        self.user.roles = ['RESIDENTE']
        self.assertEqual(self.client.put('/configuracion/proyecto', json=proyecto).status_code, 403)

if __name__ == '__main__': unittest.main()
