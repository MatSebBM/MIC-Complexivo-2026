import os
import unittest
from uuid import uuid4
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker
from app.api.deps import get_db
from app.api.v1.endpoints.catastro import router
from app.schemas.auth import AuthenticatedUser, ActiveConjunto
from app.security.dependencies import get_current_user

URL = os.environ.get('TEST_DATABASE_URL')

@unittest.skipUnless(URL, 'Requiere TEST_DATABASE_URL desechable')
class CatastroTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.engine = create_engine(URL)
        with cls.engine.begin() as c:
            c.execute(text("INSERT INTO proyecto_habitacional (id,nombre,tipo_proyecto,tipo_desarrollo,regimen_propiedad) VALUES (101,'Uno','CONJUNTO','HORIZONTAL','PH'),(102,'Dos','CONJUNTO','HORIZONTAL','PH')"))
        cls.session = sessionmaker(bind=cls.engine)
        cls.app = FastAPI(); cls.app.include_router(router)
        def db_override():
            with cls.session() as session: yield session
        cls.app.dependency_overrides[get_db] = db_override
        cls.user = AuthenticatedUser(userId=uuid4(), username='admin', email='a@example.com', roles=['ADMIN'], activeConjunto=ActiveConjunto(id=101,nombre='Uno',codigo='UNO',rol='ADMIN'))
        cls.app.dependency_overrides[get_current_user] = lambda: cls.user
        cls.client = TestClient(cls.app)

    def test_unidades_personas_y_copropiedad(self):
        casa = {'codigo':'A1','tipo':'CASA','ubicacion':'Manzana A','area_m2':'100','alicuota_pct':'60'}
        response = self.client.post('/catastro/viviendas',json=casa); self.assertEqual(response.status_code,201, response.text)
        casa_id = response.json()['id']
        self.assertEqual(self.client.post('/catastro/viviendas',json=casa).status_code,422)
        self.assertEqual(self.client.get('/catastro/alicuotas').json()['completa'],False)
        persona = {'identificacion':'1712345678','nombres':'Ana','telefono':'0999999999','correo':'ana@example.com'}
        first = self.client.post('/catastro/personas',json=persona); self.assertEqual(first.status_code,201)
        self.assertEqual(self.client.post('/catastro/personas',json=persona).status_code,409)
        first_id = first.json()['id']
        self.user.activeConjunto.id = 102
        second = self.client.post('/catastro/personas',json=persona); self.assertEqual(second.status_code,201)
        self.assertEqual(self.client.get('/catastro/viviendas').json(),[])
        self.user.activeConjunto.id = 101
        cross = {'fecha_inicio':'2026-01-01','titulares':[{'persona_id':second.json()['id'],'porcentaje':100,'mandatario':False}]}
        self.assertEqual(self.client.post(f'/catastro/viviendas/{casa_id}/titularidades',json=cross).status_code,409)
        valid = {'fecha_inicio':'2026-01-01','titulares':[{'persona_id':first_id,'porcentaje':100,'mandatario':False}]}
        self.assertEqual(self.client.post(f'/catastro/viviendas/{casa_id}/titularidades',json=valid).status_code,201)
        self.assertEqual(self.client.post(f'/catastro/viviendas/{casa_id}/titularidades',json=valid).status_code,409)
        self.user.roles = ['RESIDENTE']
        self.assertEqual(self.client.get('/catastro/viviendas').json(),[])
        self.assertEqual(self.client.get('/catastro/personas').status_code,403)

if __name__ == '__main__': unittest.main()
