import os
import unittest
import httpx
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
            c.execute(
                text(
                    "INSERT INTO proyecto_habitacional (id,nombre,tipo_proyecto,tipo_desarrollo,regimen_propiedad) "
                    "VALUES (101,'Uno','CONJUNTO','HORIZONTAL','PH'),(102,'Dos','CONJUNTO','HORIZONTAL','PH')"
                )
            )
        cls.session = sessionmaker(bind=cls.engine)
        cls.app = FastAPI()
        cls.app.include_router(router)

        def db_override():
            with cls.session() as session:
                yield session

        cls.app.dependency_overrides[get_db] = db_override
        cls.user = AuthenticatedUser(
            userId=uuid4(),
            username='admin',
            email='a@example.com',
            roles=['ADMIN'],
            activeConjunto=ActiveConjunto(id=101, nombre='Uno', codigo='UNO', rol='ADMIN'),
        )
        cls.app.dependency_overrides[get_current_user] = lambda: cls.user
        cls.client = TestClient(cls.app)

    def setUp(self):
        self.user.roles = ['ADMIN']
        self.user.activeConjunto.id = 101

    def test_sectores_y_viviendas_aislados_por_conjunto(self):
        self.user.activeConjunto.id = 108
        with self.engine.begin() as c:
            c.execute(
                text(
                    "INSERT INTO proyecto_habitacional (id,nombre,tipo_proyecto,tipo_desarrollo,regimen_propiedad) "
                    "VALUES (108,'Ocho','CONJUNTO','HORIZONTAL','PH'),(109,'Nueve','CONJUNTO','HORIZONTAL','PH')"
                )
            )
        etapa = self.client.post('/catastro/sectores', json={'tipo': 'ETAPA', 'nombre': 'Etapa uno'})
        self.assertEqual(etapa.status_code, 201, etapa.text)
        self.assertEqual(etapa.json()['codigo'], 'ETP-001')

        manzana = self.client.post(
            '/catastro/sectores',
            json={'tipo': 'MANZANA', 'nombre': 'Manzana uno', 'padre_id': etapa.json()['id']},
        )
        self.assertEqual(manzana.status_code, 201, manzana.text)
        self.assertEqual(manzana.json()['codigo'], 'MZN-001')

        # Jerarquía inválida y formato inválido
        self.assertEqual(
            self.client.post(
                '/catastro/sectores',
                json={'tipo': 'ETAPA', 'codigo': 'ETP-002', 'nombre': 'Inválido', 'padre_id': manzana.json()['id']},
            ).status_code,
            422,
        )
        self.assertEqual(
            self.client.post(
                '/catastro/sectores',
                json={'tipo': 'MANZANA', 'codigo': 'M1', 'nombre': 'Formato inválido', 'padre_id': etapa.json()['id']},
            ).status_code,
            422,
        )
        self.assertEqual(
            self.client.post(
                '/catastro/sectores',
                json={'tipo': 'MANZANA', 'codigo': 'MZN-001', 'nombre': 'Duplicado', 'padre_id': etapa.json()['id']},
            ).status_code,
            409,
        )

        casa = self.client.post(
            '/catastro/viviendas',
            json={'tipo': 'CASA', 'ubicacion': 'A', 'area_m2': 100, 'alicuota_pct': 50, 'sector_id': manzana.json()['id']},
        )
        self.assertEqual(casa.status_code, 201, casa.text)
        self.assertEqual(casa.json()['codigo'], 'CAS-001')
        self.assertEqual(casa.json()['sector_id'], manzana.json()['id'])

        previa = self.client.post(
            '/catastro/viviendas',
            json={'tipo': 'CASA', 'ubicacion': 'B', 'area_m2': 100, 'alicuota_pct': 50},
        ).json()
        self.assertEqual(previa['codigo'], 'CAS-002')

        self.user.activeConjunto.id = 109
        self.assertEqual(self.client.get('/catastro/sectores').json(), [])
        self.assertEqual(
            self.client.post(
                '/catastro/viviendas',
                json={'tipo': 'CASA', 'ubicacion': 'C', 'area_m2': 100, 'alicuota_pct': 100, 'sector_id': manzana.json()['id']},
            ).status_code,
            409,
        )
        self.user.activeConjunto.id = 108
        self.assertEqual(
            self.client.patch('/catastro/viviendas/' + previa['id'] + '/sector', json={'sector_id': manzana.json()['id']}).status_code,
            200,
        )
        self.assertEqual(
            self.client.patch('/catastro/viviendas/' + previa['id'] + '/sector', json={'sector_id': etapa.json()['id']}).status_code,
            409,
        )

    def test_exclusividad_manzana_pisos_y_registro_masivo(self):
        self.user.activeConjunto.id = 110
        with self.engine.begin() as c:
            c.execute(
                text(
                    "INSERT INTO proyecto_habitacional (id,nombre,tipo_proyecto,tipo_desarrollo,regimen_propiedad) "
                    "VALUES (110,'Diez','CONJUNTO','MIXTO','PH')"
                )
            )
        # Secuencial automático de Etapa y Manzanas
        etapa = self.client.post('/catastro/sectores', json={'tipo': 'ETAPA'}).json()
        self.assertEqual(etapa['codigo'], 'ETP-001')
        mzn_casas = self.client.post('/catastro/sectores', json={'tipo': 'MANZANA', 'padre_id': etapa['id']}).json()
        mzn_bloques = self.client.post('/catastro/sectores', json={'tipo': 'MANZANA', 'padre_id': etapa['id']}).json()
        self.assertEqual(mzn_casas['codigo'], 'MZN-001')
        self.assertEqual(mzn_bloques['codigo'], 'MZN-002')

        # Registro masivo de 5 casas en mzn_casas
        masivo = self.client.post(
            '/catastro/viviendas/masivo',
            json={'sector_id': mzn_casas['id'], 'cantidad': 5, 'area_m2': 120, 'alicuota_pct': 10},
        )
        self.assertEqual(masivo.status_code, 201, masivo.text)
        self.assertEqual(masivo.json()['creadas'], 5)
        self.assertEqual(masivo.json()['codigo_inicio'], 'CAS-001')
        self.assertEqual(masivo.json()['codigo_fin'], 'CAS-005')

        # RN-JER-02: No permite crear bloque en manzana con casas
        bloque_conflicto = self.client.post('/catastro/sectores', json={'tipo': 'BLOQUE', 'padre_id': mzn_casas['id']})
        self.assertEqual(bloque_conflicto.status_code, 409)

        # Rama vertical: Bloque -> múltiples Pisos (1:N) -> Departamentos
        bloque = self.client.post('/catastro/sectores', json={'tipo': 'BLOQUE', 'padre_id': mzn_bloques['id']})
        self.assertEqual(bloque.status_code, 201, bloque.text)
        self.assertEqual(bloque.json()['codigo'], 'BLQ-001')

        # RN-JER-02: No permite crear casa individual ni masiva en manzana con bloques
        self.assertEqual(
            self.client.post(
                '/catastro/viviendas',
                json={'tipo': 'CASA', 'area_m2': 100, 'alicuota_pct': 5, 'sector_id': mzn_bloques['id']},
            ).status_code,
            409,
        )
        self.assertEqual(
            self.client.post(
                '/catastro/viviendas/masivo',
                json={'sector_id': mzn_bloques['id'], 'cantidad': 2, 'area_m2': 100, 'alicuota_pct': 5},
            ).status_code,
            409,
        )

        # Un bloque puede tener muchos pisos
        piso1 = self.client.post('/catastro/sectores', json={'tipo': 'PISO', 'padre_id': bloque.json()['id']})
        piso2 = self.client.post('/catastro/sectores', json={'tipo': 'PISO', 'padre_id': bloque.json()['id']})
        self.assertEqual(piso1.status_code, 201, piso1.text)
        self.assertEqual(piso2.status_code, 201, piso2.text)
        self.assertEqual(piso1.json()['codigo'], 'PIS-001')
        self.assertEqual(piso1.json()['numero_nivel'], 1)
        self.assertEqual(piso2.json()['codigo'], 'PIS-002')
        self.assertEqual(piso2.json()['numero_nivel'], 2)

        dep1 = self.client.post(
            '/catastro/viviendas',
            json={'tipo': 'DEPARTAMENTO', 'area_m2': 85, 'alicuota_pct': 10, 'sector_id': piso1.json()['id']},
        )
        self.assertEqual(dep1.status_code, 201, dep1.text)
        self.assertEqual(dep1.json()['codigo'], 'DEP-001')

        # Alícuotas > 100 % rechazadas en masivo
        exceso = self.client.post(
            '/catastro/viviendas/masivo',
            json={'sector_id': mzn_casas['id'], 'cantidad': 5, 'area_m2': 100, 'alicuota_pct': 10},
        )
        self.assertEqual(exceso.status_code, 422)

    def test_unidades_personas_y_copropiedad(self):
        casa = {'codigo': 'CAS-001', 'tipo': 'CASA', 'ubicacion': 'Manzana A', 'area_m2': '100', 'alicuota_pct': '60'}
        response = self.client.post('/catastro/viviendas', json=casa)
        self.assertEqual(response.status_code, 201, response.text)
        casa_id = response.json()['id']
        self.assertEqual(self.client.get('/catastro/viviendas?solo_mios=true').json(), [])
        self.assertEqual(self.client.post('/catastro/viviendas', json=casa).status_code, 422)
        self.assertEqual(self.client.get('/catastro/alicuotas').json()['completa'], False)
        persona = {'identificacion': '1712345678', 'nombres': 'Ana', 'telefono': '0999999999', 'correo': 'ana@example.com'}
        first = self.client.post('/catastro/personas', json=persona)
        self.assertEqual(first.status_code, 201)
        self.assertEqual(self.client.post('/catastro/personas', json=persona).status_code, 409)
        first_id = first.json()['id']
        self.user.activeConjunto.id = 102
        second = self.client.post('/catastro/personas', json=persona)
        self.assertEqual(second.status_code, 201)
        self.assertEqual(self.client.get('/catastro/viviendas').json(), [])
        self.user.activeConjunto.id = 101
        cross = {
            'fecha_inicio': '2026-01-01',
            'titulares': [{'persona_id': second.json()['id'], 'porcentaje': 100, 'mandatario': False}],
        }
        self.assertEqual(self.client.post(f'/catastro/viviendas/{casa_id}/titularidades', json=cross).status_code, 409)
        valid = {
            'fecha_inicio': '2026-01-01',
            'titulares': [{'persona_id': first_id, 'porcentaje': 100, 'mandatario': False}],
        }
        self.assertEqual(self.client.post(f'/catastro/viviendas/{casa_id}/titularidades', json=valid).status_code, 201)
        self.assertEqual(self.client.post(f'/catastro/viviendas/{casa_id}/titularidades', json=valid).status_code, 409)
        self.user.roles = ['RESIDENTE']
        self.assertEqual(self.client.get('/catastro/viviendas').json(), [])
        self.assertEqual(self.client.get('/catastro/personas').status_code, 403)

    def test_ocupaciones_y_vehiculos_con_historial(self):
        self.user.roles = ['ADMIN']
        self.user.activeConjunto.id = 103
        with self.engine.begin() as c:
            c.execute(
                text(
                    "INSERT INTO proyecto_habitacional (id,nombre,tipo_proyecto,tipo_desarrollo,regimen_propiedad) "
                    "VALUES (103,'Tres','CONJUNTO','HORIZONTAL','PH')"
                )
            )
        casa = self.client.post(
            '/catastro/viviendas',
            json={'codigo': 'CAS-001', 'tipo': 'CASA', 'ubicacion': 'B', 'area_m2': 100, 'alicuota_pct': 100},
        ).json()
        persona = self.client.post(
            '/catastro/personas',
            json={'identificacion': '1777777777', 'nombres': 'Luis', 'telefono': '0999999998', 'correo': 'l@example.com'},
        ).json()
        arriendo = {
            'vivienda_id': casa['id'],
            'persona_id': persona['id'],
            'tipo': 'ARRENDATARIO',
            'contrato': 'Contrato',
            'responsable_expensas': 'ARRENDATARIO',
            'fecha_inicio': '2026-01-01',
        }
        self.app.state.finances_service_client = httpx.AsyncClient(
            transport=httpx.MockTransport(lambda request: httpx.Response(200, json={'saldo_pendiente': True})),
            base_url='http://finances',
        )
        self.assertEqual(
            self.client.post('/catastro/ocupaciones', json=arriendo, headers={'Authorization': 'Bearer valido'}).status_code,
            409,
        )
        self.assertEqual(self.client.get('/catastro/ocupaciones').json(), [])
        self.app.state.finances_service_client = httpx.AsyncClient(
            transport=httpx.MockTransport(lambda request: httpx.Response(200, json={'saldo_pendiente': False})),
            base_url='http://finances',
        )
        first = self.client.post('/catastro/ocupaciones', json=arriendo, headers={'Authorization': 'Bearer valido'})
        self.assertEqual(first.status_code, 201, first.text)
        self.assertEqual(
            self.client.post('/catastro/ocupaciones', json=arriendo, headers={'Authorization': 'Bearer valido'}).status_code,
            409,
        )
        vehiculo = {
            'vivienda_id': casa['id'],
            'persona_id': persona['id'],
            'placa': 'ABC1234',
            'marca': 'Marca',
            'color': 'Azul',
            'tipo': 'Auto',
            'fecha_inicio': '2026-01-01',
        }
        self.assertEqual(self.client.post('/catastro/vehiculos', json=vehiculo).status_code, 201)
        self.assertEqual(self.client.post('/catastro/vehiculos', json=vehiculo).status_code, 409)
        self.user.activeConjunto.id = 101
        self.assertEqual(
            self.client.post(
                '/catastro/ocupaciones/' + first.json()['id'] + '/finalizar',
                json={'fecha_fin': '2026-01-02', 'motivo': 'Fin de contrato'},
            ).status_code,
            404,
        )
        self.user.activeConjunto.id = 103
        response = self.client.post(
            '/catastro/ocupaciones/' + first.json()['id'] + '/finalizar',
            json={'fecha_fin': '2026-01-02', 'motivo': 'Fin de contrato'},
        )
        self.assertEqual(response.status_code, 200, response.text)
        historico_casa = self.client.get('/catastro/viviendas/' + casa['id'] + '/historial')
        self.assertEqual(historico_casa.status_code, 200)
        self.assertEqual(historico_casa.json()['ocupaciones'][0]['motivo_fin'], 'Fin de contrato')
        historico = self.client.get('/catastro/vehiculos').json()
        self.assertEqual(historico[0]['fecha_fin'], '2026-01-02')
        self.assertEqual(historico[0]['motivo_fin'], 'Fin de contrato')
        self.assertEqual(self.client.post('/catastro/vehiculos', json=vehiculo).status_code, 422)

    def test_vinculo_exige_cedula_y_pertenencia_activa(self):
        self.user.activeConjunto.id = 104
        with self.engine.begin() as c:
            c.execute(
                text(
                    "INSERT INTO proyecto_habitacional (id,nombre,tipo_proyecto,tipo_desarrollo,regimen_propiedad) "
                    "VALUES (104,'Cuatro','CONJUNTO','HORIZONTAL','PH')"
                )
            )
        casa = self.client.post(
            '/catastro/viviendas',
            json={'codigo': 'CAS-001', 'tipo': 'CASA', 'ubicacion': 'C', 'area_m2': 100, 'alicuota_pct': 100},
        ).json()
        persona = self.client.post(
            '/catastro/personas',
            json={'identificacion': '1711111111', 'nombres': 'Elena', 'telefono': '0999999999', 'correo': 'e@example.com'},
        ).json()
        residente_id = str(uuid4())
        registros = [{'id': residente_id, 'cedula': '1711111111', 'estado': True, 'asignacionEstado': False}]

        def responder(request):
            self.assertEqual(request.headers.get('authorization'), 'Bearer valido')
            return httpx.Response(200, json=registros)

        self.app.state.user_service_client = httpx.AsyncClient(
            transport=httpx.MockTransport(responder), base_url='http://users'
        )
        path = '/catastro/personas/' + persona['id'] + '/vinculo-usuario'
        self.assertEqual(
            self.client.post(path, json={'usuario_id': residente_id}, headers={'Authorization': 'Bearer valido'}).status_code,
            422,
        )
        registros[0]['asignacionEstado'] = True
        registros[0]['cedula'] = '1722222222'
        self.assertEqual(
            self.client.post(path, json={'usuario_id': residente_id}, headers={'Authorization': 'Bearer valido'}).status_code,
            422,
        )
        registros[0]['cedula'] = '1711111111'
        self.assertEqual(
            self.client.post(path, json={'usuario_id': residente_id}, headers={'Authorization': 'Bearer valido'}).status_code,
            200,
        )
        titulares = {
            'fecha_inicio': '2026-01-01',
            'titulares': [{'persona_id': persona['id'], 'porcentaje': 100, 'mandatario': False}],
        }
        self.assertEqual(self.client.post('/catastro/viviendas/' + casa['id'] + '/titularidades', json=titulares).status_code, 201)
        self.user.roles = ['RESIDENTE']
        self.user.userId = residente_id
        self.assertEqual(len(self.client.get('/catastro/viviendas').json()), 1)
        self.user.userId = uuid4()
        self.assertEqual(self.client.get('/catastro/viviendas').json(), [])

    def test_anexos_y_visitas(self):
        self.user.activeConjunto.id = 105
        with self.engine.begin() as c:
            c.execute(
                text(
                    "INSERT INTO proyecto_habitacional (id,nombre,tipo_proyecto,tipo_desarrollo,regimen_propiedad) "
                    "VALUES (105,'Cinco','CONJUNTO','HORIZONTAL','PH')"
                )
            )
        casa = self.client.post(
            '/catastro/viviendas',
            json={'codigo': 'CAS-001', 'tipo': 'CASA', 'ubicacion': 'D', 'area_m2': 100, 'alicuota_pct': 100},
        ).json()
        anexo = self.client.post('/catastro/anexos', json={'codigo': 'P1', 'tipo': 'PARQUEADERO'})
        self.assertEqual(anexo.status_code, 201, anexo.text)
        self.assertEqual(self.client.post('/catastro/anexos', json={'codigo': 'p1', 'tipo': 'PARQUEADERO'}).status_code, 409)
        payload = {'vivienda_id': casa['id'], 'anexo_id': anexo.json()['id'], 'fecha_inicio': '2026-01-01'}
        asignacion = self.client.post('/catastro/asignaciones-anexo', json=payload)
        self.assertEqual(asignacion.status_code, 201, asignacion.text)
        self.assertEqual(self.client.post('/catastro/asignaciones-anexo', json=payload).status_code, 409)
        self.user.activeConjunto.id = 101
        self.assertEqual(
            self.client.post(
                '/catastro/asignaciones-anexo/' + asignacion.json()['id'] + '/finalizar',
                json={'fecha_fin': '2026-01-02', 'motivo': 'Cambio de casa'},
            ).status_code,
            404,
        )
        self.user.activeConjunto.id = 105
        self.assertEqual(
            self.client.post(
                '/catastro/asignaciones-anexo/' + asignacion.json()['id'] + '/finalizar',
                json={'fecha_fin': '2026-01-02', 'motivo': 'Cambio de casa'},
            ).status_code,
            200,
        )
        visit = {'vivienda_id': casa['id'], 'placa': 'ABC123', 'inicio': '2026-01-01T00:00:00Z', 'fin': '2026-01-04T00:00:00Z'}
        first = self.client.post('/catastro/visitas', json=visit)
        self.assertEqual(first.status_code, 201, first.text)
        visit['placa'] = 'DEF456'
        self.assertEqual(self.client.post('/catastro/visitas', json=visit).status_code, 409)
        self.assertEqual(
            self.client.post('/catastro/visitas/' + first.json()['id'] + '/cancelar', json={'motivo': 'Visita cancelada'}).status_code,
            200,
        )
        self.assertEqual(self.client.post('/catastro/visitas', json=visit).status_code, 201)
        historia = self.client.get('/catastro/viviendas/' + casa['id'] + '/historial')
        self.assertEqual(historia.status_code, 200)
        self.assertEqual(historia.json()['anexos'][0]['motivo_fin'], 'Cambio de casa')
        self.assertEqual(len(historia.json()['visitas']), 2)
        self.user.activeConjunto.id = 101
        self.assertEqual(self.client.get('/catastro/viviendas/' + casa['id'] + '/historial').status_code, 404)

    def test_transferencia_y_baja_exigen_saldo_verificable(self):
        self.user.roles = ['ADMIN']
        self.user.activeConjunto.id = 106
        with self.engine.begin() as c:
            c.execute(
                text(
                    "INSERT INTO proyecto_habitacional (id,nombre,tipo_proyecto,tipo_desarrollo,regimen_propiedad) "
                    "VALUES (106,'Seis','CONJUNTO','HORIZONTAL','PH'),(107,'Siete','CONJUNTO','HORIZONTAL','PH')"
                )
            )
        casa = self.client.post(
            '/catastro/viviendas',
            json={'codigo': 'CAS-001', 'tipo': 'CASA', 'ubicacion': 'E', 'area_m2': 100, 'alicuota_pct': 100},
        ).json()
        p1 = self.client.post(
            '/catastro/personas',
            json={'identificacion': '1766666666', 'nombres': 'Titular Uno', 'telefono': '0999999991', 'correo': 'uno@example.com'},
        ).json()
        p2 = self.client.post(
            '/catastro/personas',
            json={'identificacion': '1766666667', 'nombres': 'Titular Dos', 'telefono': '0999999992', 'correo': 'dos@example.com'},
        ).json()
        self.assertEqual(
            self.client.post(
                '/catastro/viviendas/' + casa['id'] + '/titularidades',
                json={'fecha_inicio': '2026-01-01', 'titulares': [{'persona_id': p1['id'], 'porcentaje': 100, 'mandatario': False}]},
            ).status_code,
            201,
        )
        ocupacion = {'vivienda_id': casa['id'], 'persona_id': p1['id'], 'tipo': 'PROPIETARIO', 'fecha_inicio': '2026-01-01'}
        self.assertEqual(self.client.post('/catastro/ocupaciones', json=ocupacion).status_code, 201)
        vehiculo = {
            'vivienda_id': casa['id'],
            'persona_id': p1['id'],
            'placa': 'TRA1234',
            'marca': 'Marca',
            'color': 'Azul',
            'tipo': 'Auto',
            'fecha_inicio': '2026-01-01',
        }
        self.assertEqual(self.client.post('/catastro/vehiculos', json=vehiculo).status_code, 201)
        baja_persona = {'fecha_baja': '2026-01-03', 'motivo': 'Ya no reside'}
        self.assertEqual(
            self.client.post('/catastro/personas/' + p1['id'] + '/deshabilitar', json=baja_persona, headers={'Authorization': 'Bearer valido'}).status_code,
            409,
        )

        def saldo_pendiente(request):
            return httpx.Response(200, json={'saldo_pendiente': True})

        self.app.state.finances_service_client = httpx.AsyncClient(
            transport=httpx.MockTransport(saldo_pendiente), base_url='http://finances'
        )
        transferencia = {
            'fecha_inicio': '2026-01-02',
            'titulares': [{'persona_id': p2['id'], 'porcentaje': 100, 'mandatario': False}],
        }
        response = self.client.post(
            '/catastro/viviendas/' + casa['id'] + '/transferir',
            json=transferencia,
            headers={'Authorization': 'Bearer valido'},
        )
        self.assertEqual(response.status_code, 409, response.text)
        self.assertEqual(
            self.client.get('/catastro/viviendas/' + casa['id'] + '/historial').json()['titularidades'][0]['fecha_fin'],
            None,
        )
        self.assertIsNone(
            self.client.get('/catastro/viviendas/' + casa['id'] + '/historial').json()['vehiculos'][0]['fecha_fin']
        )

        def saldo_limpio(request):
            return httpx.Response(200, json={'saldo_pendiente': False})

        self.app.state.finances_service_client = httpx.AsyncClient(
            transport=httpx.MockTransport(saldo_limpio), base_url='http://finances'
        )
        self.assertEqual(
            self.client.post(
                '/catastro/viviendas/' + casa['id'] + '/transferir',
                json=transferencia,
                headers={'Authorization': 'Bearer valido'},
            ).status_code,
            201,
        )
        titulares = self.client.get('/catastro/viviendas/' + casa['id'] + '/historial').json()['titularidades']
        self.assertEqual(len(titulares), 2)
        self.assertEqual(sum(t['porcentaje'] for t in titulares if t['fecha_fin'] is None), 100)
        padron = self.client.get('/catastro/padron')
        self.assertEqual(padron.status_code, 200, padron.text)
        self.assertEqual(
            {(row['persona_id'], row['vigente']) for row in padron.json()},
            {(p1['id'], False), (p2['id'], True)},
        )
        vehiculo_cerrado = self.client.get('/catastro/viviendas/' + casa['id'] + '/historial').json()['vehiculos'][0]
        self.assertEqual(vehiculo_cerrado['fecha_fin'], '2026-01-02')
        self.assertEqual(vehiculo_cerrado['motivo_fin'], 'Transferencia de titularidad')
        self.app.state.finances_service_client = httpx.AsyncClient(
            transport=httpx.MockTransport(saldo_pendiente), base_url='http://finances'
        )
        self.assertEqual(
            self.client.post('/catastro/personas/' + p1['id'] + '/deshabilitar', json=baja_persona, headers={'Authorization': 'Bearer valido'}).status_code,
            409,
        )
        self.app.state.finances_service_client = httpx.AsyncClient(
            transport=httpx.MockTransport(saldo_limpio), base_url='http://finances'
        )
        baja_res = self.client.post(
            '/catastro/personas/' + p1['id'] + '/deshabilitar',
            json=baja_persona,
            headers={'Authorization': 'Bearer valido'},
        )
        self.assertEqual(baja_res.status_code, 200, baja_res.text)
        self.assertFalse(baja_res.json()['activa'])
        self.assertEqual(len(self.client.get('/catastro/viviendas/' + casa['id'] + '/historial').json()['titularidades']), 2)

        self.user.activeConjunto.id = 107
        self.assertEqual(self.client.get('/catastro/padron').json(), [])
        otra = self.client.post(
            '/catastro/viviendas',
            json={'codigo': 'CAS-001', 'tipo': 'CASA', 'ubicacion': 'F', 'area_m2': 100, 'alicuota_pct': 100},
        ).json()

        def finanzas_caidas(request):
            raise httpx.ConnectError('apagado')

        self.app.state.finances_service_client = httpx.AsyncClient(
            transport=httpx.MockTransport(finanzas_caidas), base_url='http://finances'
        )
        baja = {'fecha_baja': '2026-01-03', 'motivo': 'Baja solicitada'}
        response = self.client.post(
            '/catastro/viviendas/' + otra['id'] + '/deshabilitar',
            json=baja,
            headers={'Authorization': 'Bearer valido'},
        )
        self.assertEqual(response.status_code, 503, response.text)
        self.assertEqual(self.client.get('/catastro/viviendas').json()[0]['activa'], True)

        self.app.state.finances_service_client = httpx.AsyncClient(
            transport=httpx.MockTransport(saldo_limpio), base_url='http://finances'
        )
        response = self.client.post(
            '/catastro/viviendas/' + otra['id'] + '/deshabilitar',
            json=baja,
            headers={'Authorization': 'Bearer valido'},
        )
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.json()['activa'], False)


if __name__ == '__main__':
    unittest.main()
