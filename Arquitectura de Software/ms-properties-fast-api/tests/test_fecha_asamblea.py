from datetime import datetime, timedelta, timezone
import unittest
from unittest.mock import patch

from pydantic import ValidationError

from app.schemas.conjunto import Asamblea


class FechaAsambleaTests(unittest.TestCase):
    def test_rango_inclusivo_y_dia_bisiesto(self):
        datos = {
            'plazo_convocatoria_dias': 7,
            'quorum_pct': 50,
            'segunda_convocatoria_minutos': 30,
            'voto': 'PERSONA',
        }
        with patch('app.schemas.conjunto.datetime') as clock:
            clock.now.return_value = datetime(2024, 2, 29, tzinfo=timezone(timedelta(hours=-5)))
            for fecha in ('2024-02-29', '2026-02-28'):
                with self.subTest(fecha=fecha):
                    asamblea = Asamblea(fecha_asamblea=fecha, **datos)
                    self.assertEqual(asamblea.model_dump(mode='json')['fecha_asamblea'], fecha)
            for fecha in ('2024-02-28', '2026-03-01', '2024-02-30'):
                with self.subTest(fecha=fecha), self.assertRaises(ValidationError):
                    Asamblea(fecha_asamblea=fecha, **datos)
            with self.assertRaises(ValidationError):
                Asamblea(**datos)
