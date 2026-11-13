import os
import unittest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
import app.middleware.backup_write_gate as gate

URL = os.environ.get('TEST_DATABASE_URL')

@unittest.skipUnless(URL, 'Requiere TEST_DATABASE_URL desechable')
class BackupGateTests(unittest.TestCase):
    def test_bloqueo_rechaza_escritura_y_luego_se_libera(self):
        engine = create_engine(URL)
        original = gate.engine
        gate.engine = engine
        app = FastAPI()
        gate.install_write_gate(app)
        @app.get('/consulta')
        def consulta(): return {'ok': True}
        @app.post('/mutar')
        def mutar(): return {'ok': True}
        client = TestClient(app)
        try:
            with engine.connect() as conn:
                conn.execute(text("SELECT pg_advisory_lock(hashtext('sgc_backup_write_gate'))"))
                try:
                    self.assertEqual(client.post('/mutar').status_code, 503)
                    self.assertEqual(client.get('/consulta').status_code, 200)
                finally:
                    conn.execute(text("SELECT pg_advisory_unlock(hashtext('sgc_backup_write_gate'))"))
            self.assertEqual(client.post('/mutar').status_code, 200)
            with engine.connect() as conn:
                acquired = conn.execute(text("SELECT pg_try_advisory_lock(hashtext('sgc_backup_write_gate'))")).scalar_one()
                self.assertTrue(acquired)
                conn.execute(text("SELECT pg_advisory_unlock(hashtext('sgc_backup_write_gate'))"))
        finally:
            gate.engine = original
            engine.dispose()
