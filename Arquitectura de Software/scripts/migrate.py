"""Ejecuta migraciones SQL de un servicio en orden, con registro y checksum.

Uso: DATABASE_URL=postgresql://... python migrate.py ruta/migrations
Requiere psycopg 3. La URL se lee del entorno y nunca se imprime.
"""
import hashlib
import os
import sys
from pathlib import Path

import psycopg


def main() -> None:
    if len(sys.argv) != 2 or not os.environ.get("DATABASE_URL"):
        raise SystemExit("Uso: definir DATABASE_URL y ejecutar migrate.py <directorio>")
    directory = Path(sys.argv[1]).resolve(strict=True)
    files = sorted(directory.glob("[0-9][0-9][0-9]_*.sql"))
    if not files:
        raise SystemExit("No se encontraron migraciones SQL")
    with psycopg.connect(os.environ["DATABASE_URL"]) as connection:
        with connection.transaction():
            connection.execute("SELECT pg_advisory_xact_lock(hashtext('sgc_schema_migrations'))")
            connection.execute("""CREATE TABLE IF NOT EXISTS schema_migrations (
                nombre TEXT PRIMARY KEY, sha256 CHAR(64) NOT NULL,
                aplicada_en TIMESTAMPTZ NOT NULL DEFAULT now()
            )""")
            for path in files:
                content = path.read_bytes()
                checksum = hashlib.sha256(content).hexdigest()
                previous = connection.execute(
                    "SELECT sha256 FROM schema_migrations WHERE nombre = %s", (path.name,)
                ).fetchone()
                if previous:
                    if previous[0] != checksum:
                        raise RuntimeError(f"La migración aplicada {path.name} fue modificada")
                    print(f"Omitida: {path.name}")
                    continue
                connection.execute(content.decode("utf-8"), prepare=False)
                connection.execute(
                    "INSERT INTO schema_migrations (nombre, sha256) VALUES (%s, %s)",
                    (path.name, checksum),
                )
                print(f"Aplicada: {path.name}")


if __name__ == "__main__":
    main()
