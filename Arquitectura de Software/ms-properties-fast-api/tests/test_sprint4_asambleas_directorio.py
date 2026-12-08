"""Pruebas de integración Sprint 4 (HU-10 Asambleas y HU-11 Directorio) contra PostgreSQL aislado."""
from datetime import date, datetime, timedelta, timezone
import os
import unittest
from unittest.mock import AsyncMock
from uuid import uuid4

from fastapi.testclient import TestClient
from sqlalchemy import text

from app.api.deps import SessionLocal
from app.main import app
from app.schemas.auth import ActiveConjunto, AuthenticatedUser
from app.security.dependencies import get_current_user


def _mock_user(roles: list[str] | None = None, conjunto_id: int = 1) -> AuthenticatedUser:
    return AuthenticatedUser(
        userId=str(uuid4()),
        username="admin_test",
        email="admin@test.ec",
        roles=roles or ["ADMIN", "PRESIDENTE", "SECRETARIO"],
        activeConjunto=ActiveConjunto(id=conjunto_id, codigo="LOS-PINOS", nombre="Los Pinos", rol="ADMIN"),
    )


class _FakeFinancesResp:
    def __init__(self, status_code: int, payload: dict):
        self.status_code = status_code
        self._payload = payload

    def json(self):
        return self._payload


@unittest.skipUnless(os.environ.get("RUN_SPRINT4_PG_TESTS") == "1", "Requiere BD desechable PostgreSQL")
class Sprint4IntegrationTest(unittest.TestCase):
    def setUp(self):
        self.user = _mock_user()
        app.dependency_overrides[get_current_user] = lambda: self.user
        self.client = TestClient(app)
        self.client.__enter__()

        # Garantizar proyecto, configuracion, 2 viviendas y 2 personas
        with SessionLocal() as db:
            db.execute(
                text(
                    """INSERT INTO proyecto_habitacional(id, nombre, tipo_proyecto, tipo_desarrollo, regimen_propiedad, direccion, representante_legal, reglamento)
                       VALUES (1, 'Los Pinos', 'CONJUNTO', 'MIXTO', 'Propiedad horizontal', 'Dir', 'Rep', 'Reg')
                       ON CONFLICT (id) DO NOTHING"""
                )
            )
            db.execute(
                text(
                    """INSERT INTO configuracion_conjunto(proyecto_id, vigente_desde, datos, creado_por)
                       VALUES (1, '2026-01-01', CAST(:datos AS jsonb), :uid)
                       ON CONFLICT DO NOTHING"""
                ),
                {
                    "uid": self.user.userId,
                    "datos": '{"cobro":{"dia_limite":10,"tipo_mora":"PORCENTAJE","valor_mora":10,"fondo_reserva_pct":5},"asamblea":{"periodicidad_meses":12,"plazo_convocatoria_dias":7,"quorum_pct":50,"segunda_convocatoria_minutos":30,"voto":"ALICUOTA"},"cargos":[{"nombre":"Presidente","asignacion":"ELECCION","limite_gasto":5,"unidad_limite":"SALARIOS_BASICOS"},{"nombre":"Secretario","asignacion":"TURNO","limite_gasto":2,"unidad_limite":"SALARIOS_BASICOS"}],"numero_inicial_recibo":1,"numero_inicial_egreso":1,"numero_inicial_cheque":1}',
                },
            )
            self.v1 = str(uuid4())
            self.v2 = str(uuid4())
            self.p1 = str(uuid4())
            self.p2 = str(uuid4())
            db.execute(
                text("INSERT INTO vivienda_sprint1(id, proyecto_id, codigo, tipo, ubicacion, area_m2, alicuota_pct) VALUES (:id, 1, :c, 'CASA', 'MZN-001', 120, 50)"),
                [{"id": self.v1, "c": f"CAS-{uuid4().hex[:3].upper()}"}, {"id": self.v2, "c": f"CAS-{uuid4().hex[:3].upper()}"}],
            )
            db.execute(
                text("INSERT INTO persona_conjunto(id, proyecto_id, identificacion, nombres, telefono, correo) VALUES (:id, 1, :ide, :nom, '0991112222', :cor)"),
                [
                    {"id": self.p1, "ide": f"17{uuid4().int % 10**8:08d}", "nom": "Ana Propietaria", "cor": "ana@test.ec"},
                    {"id": self.p2, "ide": f"18{uuid4().int % 10**8:08d}", "nom": "Luis Moroso", "cor": "luis@test.ec"},
                ],
            )
            db.commit()

        # Simular elegibilidad financiera: v1 al día, v2 con deuda
        async def fake_get(url, **kwargs):
            if self.v2 in url:
                return _FakeFinancesResp(200, {"alDia": False, "puedeVotar": False, "puedeSerDirectorio": False, "saldoPendiente": 80.0})
            return _FakeFinancesResp(200, {"alDia": True, "puedeVotar": True, "puedeSerDirectorio": True, "saldoPendiente": 0.0})

        app.state.finances_service_client.get = AsyncMock(side_effect=fake_get)
        app.state.finances_service_client.post = AsyncMock(return_value=_FakeFinancesResp(201, {"id": 999}))

    def tearDown(self):
        self.client.__exit__(None, None, None)
        app.dependency_overrides.clear()

    def test_flujo_completo_asamblea_y_directorio(self):
        # 1. RF-64: Convocatoria fuera de plazo rechazada (ordinaria con solo 2 días)
        fecha_corta = (datetime.now(timezone.utc) + timedelta(days=2)).isoformat()
        r = self.client.post(
            "/api/v1/asambleas",
            json={"tipo": "ORDINARIA", "titulo": "Asamblea Fuera Plazo", "fecha_hora": fecha_corta, "lugar": "Sede", "orden_del_dia": ["Presupuesto"]},
        )
        self.assertEqual(r.status_code, 422)

        # 2. RF-64: Convocatoria válida (10 días)
        fecha_ok = (datetime.now(timezone.utc) + timedelta(days=10)).isoformat()
        r = self.client.post(
            "/api/v1/asambleas",
            json={"tipo": "ORDINARIA", "titulo": "Asamblea Ordinaria 2026", "fecha_hora": fecha_ok, "lugar": "Casa Club", "orden_del_dia": ["Presupuesto", "Elección"]},
        )
        self.assertEqual(r.status_code, 201)
        aid = r.json()["id"]

        # 3. RF-66: Representación única por persona
        rep_ok = self.client.post(
            f"/api/v1/asambleas/{aid}/representaciones",
            json={"vivienda_id": self.v1, "poderdante_nombre": "Ana", "representante_identificacion": "1711111111", "representante_nombre": "Pedro", "documento_ref": "Carta #1"},
        )
        self.assertEqual(rep_ok.status_code, 201)
        rep_dup = self.client.post(
            f"/api/v1/asambleas/{aid}/representaciones",
            json={"vivienda_id": self.v2, "poderdante_nombre": "Luis", "representante_identificacion": "1711111111", "representante_nombre": "Pedro", "documento_ref": "Carta #2"},
        )
        self.assertEqual(rep_dup.status_code, 409)

        # 4. RF-67: Asistencia + quórum + instalación
        a1 = self.client.post(f"/api/v1/asambleas/{aid}/asistencia", json={"vivienda_id": self.v1, "asistente_nombre": "Ana", "tipo_asistencia": "TITULAR"})
        self.assertEqual(a1.status_code, 200)
        a2 = self.client.post(f"/api/v1/asambleas/{aid}/asistencia", json={"vivienda_id": self.v2, "asistente_nombre": "Luis", "tipo_asistencia": "TITULAR"})
        self.assertEqual(a2.status_code, 200)
        inst = self.client.post(f"/api/v1/asambleas/{aid}/instalar", json={"convocatoria": "PRIMERA"})
        self.assertEqual(inst.status_code, 200)

        # 5. RF-68: Votación (v1 al día vota; v2 con deuda rechazado)
        vot = self.client.post(f"/api/v1/asambleas/{aid}/votaciones", json={"mocion": "Aprobar presupuesto 2027", "tipo_votacion": "NOMINAL"})
        self.assertEqual(vot.status_code, 201)
        vid = vot.json()["id"]
        voto_ok = self.client.post(f"/api/v1/asambleas/{aid}/votaciones/{vid}/votar", json={"vivienda_id": self.v1, "votante_nombre": "Ana", "opcion": "A_FAVOR"})
        self.assertEqual(voto_ok.status_code, 200)
        voto_moroso = self.client.post(f"/api/v1/asambleas/{aid}/votaciones/{vid}/votar", json={"vivienda_id": self.v2, "votante_nombre": "Luis", "opcion": "EN_CONTRA"})
        self.assertEqual(voto_moroso.status_code, 409)

        # 6. RF-69: Acta generada en PENDIENTE_APROBACION y firmas
        acta = self.client.post(f"/api/v1/asambleas/{aid}/acta", json={"resumen": "Se aprobó el presupuesto 2027 por mayoría."})
        self.assertEqual(acta.status_code, 201)
        self.assertEqual(acta.json()["estado"], "PENDIENTE_APROBACION")

        # 7. RF-65: Cancelar otra asamblea bloquea recordatorios
        r2 = self.client.post(
            "/api/v1/asambleas",
            json={"tipo": "EXTRAORDINARIA", "titulo": "Asamblea Cancelada", "fecha_hora": fecha_ok, "lugar": "Sede", "orden_del_dia": ["Tema"]},
        )
        aid2 = r2.json()["id"]
        self.client.post(f"/api/v1/asambleas/{aid2}/cancelar", json={"motivo": "Reprogramada por fuerza mayor"})
        rec = self.client.post(f"/api/v1/asambleas/{aid2}/recordatorio")
        self.assertEqual(rec.status_code, 409)

        # 8. RF-72 / RF-75: Directorio bloquea moroso y garantiza único Administrador vigente
        per = self.client.post(
            "/api/v1/directorio/periodos",
            json={"anio": 2026, "fecha_inicio": "2026-01-01", "fecha_fin": "2026-12-31", "acta_eleccion": "ACTA-2026-001"},
        )
        self.assertEqual(per.status_code, 201)
        per_id = per.json()["id"]
        m_ok = self.client.post(
            f"/api/v1/directorio/periodos/{per_id}/miembros",
            json={"persona_id": self.p1, "vivienda_id": self.v1, "cargo": "Presidente", "tipo_asignacion": "ELECCION", "fecha_inicio": "2026-01-01"},
        )
        self.assertEqual(m_ok.status_code, 201)
        m_moroso = self.client.post(
            f"/api/v1/directorio/periodos/{per_id}/miembros",
            json={"persona_id": self.p2, "vivienda_id": self.v2, "cargo": "Secretario", "tipo_asignacion": "TURNO", "fecha_inicio": "2026-01-01"},
        )
        self.assertEqual(m_moroso.status_code, 409)

        adm1 = self.client.post(
            "/api/v1/directorio/administradores",
            json={"persona_nombre": "Jordan Guamán", "identificacion": "1755998822", "correo": "j@test.ec", "telefono": "0991112233", "fecha_inicio": "2026-01-01"},
        )
        self.assertEqual(adm1.status_code, 201)
        adm_dup = self.client.post(
            "/api/v1/directorio/administradores",
            json={"persona_nombre": "Otro Admin", "identificacion": "1755998899", "correo": "o@test.ec", "telefono": "0991112244", "fecha_inicio": "2026-02-01"},
        )
        self.assertEqual(adm_dup.status_code, 409)


if __name__ == "__main__":
    unittest.main()
