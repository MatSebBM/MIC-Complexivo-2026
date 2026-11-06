from datetime import date
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.session import SessionLocal
from app.models.block import BlockSector
from app.models.occupancy import Occupancy
from app.models.unit import HousingUnit
from app.models.vehicle import Vehicle

BLOCKS_SEED = [
    {
        "codigo": "MZN-A",
        "nombre": "Manzana A - Sector Los Ceibos",
        "tipo": "MANZANA",
        "descripcion": "Lotes residenciales frente a parque principal",
        "estado": True,
    },
    {
        "codigo": "MZN-B",
        "nombre": "Manzana B - Sector El Valle",
        "tipo": "MANZANA",
        "descripcion": "Terrenos amplios y quintas vacacionales",
        "estado": True,
    },
    {
        "codigo": "TORRE-01",
        "nombre": "Torre Vista Hermosa",
        "tipo": "TORRE",
        "descripcion": "Edificio multifamiliar de suites y departamentos",
        "estado": True,
    },
]


def seed_database() -> None:
    print("🌱 Verificando siembra de datos inmobiliarios...")
    db: Session = SessionLocal()

    try:
        # 1. Crear o recuperar Manzanas/Torres
        blocks_map = {}
        for block_data in BLOCKS_SEED:
            stmt = select(BlockSector).where(BlockSector.codigo == block_data["codigo"])
            block = db.scalar(stmt)
            if not block:
                block = BlockSector(**block_data)
                db.add(block)
                db.flush()
                print(f"  + Manzana/Torre creada: {block.codigo} - {block.nombre}")
            blocks_map[block.codigo] = block

        db.commit()

        # 2. Crear Lotes y Unidades Habitacionales (RF-36)
        units_seed = [
            {
                "block_id": blocks_map["MZN-A"].id,
                "numero_unidad": "LOTE-A01",
                "codigo_catastral": "CAT-2026-A01",
                "tipo_lote": "TERRENO_VACIO",
                "area_m2": Decimal("250.00"),
                "alicuota_coeficiente": Decimal("0.0250"),
                "parqueaderos": 0,
                "bodegas": 0,
                "estado": True,
            },
            {
                "block_id": blocks_map["MZN-A"].id,
                "numero_unidad": "LOTE-A02",
                "codigo_catastral": "CAT-2026-A02",
                "tipo_lote": "CASA_CONSTRUIDA",
                "area_m2": Decimal("350.00"),
                "alicuota_coeficiente": Decimal("0.0350"),
                "parqueaderos": 2,
                "bodegas": 1,
                "estado": True,
            },
            {
                "block_id": blocks_map["MZN-B"].id,
                "numero_unidad": "LOTE-B01",
                "codigo_catastral": "CAT-2026-B01",
                "tipo_lote": "EN_CONSTRUCCION",
                "area_m2": Decimal("500.00"),
                "alicuota_coeficiente": Decimal("0.0500"),
                "parqueaderos": 2,
                "bodegas": 0,
                "estado": True,
            },
            {
                "block_id": blocks_map["TORRE-01"].id,
                "numero_unidad": "DPTO-101",
                "codigo_catastral": "CAT-2026-T101",
                "tipo_lote": "DEPARTAMENTO",
                "area_m2": Decimal("95.50"),
                "alicuota_coeficiente": Decimal("0.0125"),
                "parqueaderos": 1,
                "bodegas": 1,
                "estado": True,
            },
        ]

        units_map = {}
        for unit_data in units_seed:
            stmt = select(HousingUnit).where(
                HousingUnit.codigo_catastral == unit_data["codigo_catastral"]
            )
            unit = db.scalar(stmt)
            if not unit:
                unit = HousingUnit(**unit_data)
                db.add(unit)
                db.flush()
                print(f"  + Lote/Unidad creada: {unit.numero_unidad} ({unit.tipo_lote}, {unit.area_m2} m2)")
            units_map[unit.codigo_catastral] = unit

        db.commit()

        # 3. Control de Ocupación e Inquilinos (RF-37)
        occupancies_seed = [
            {
                "unit_id": units_map["CAT-2026-A02"].id,
                "estado_vivienda": "PROPIETARIO",
                "observaciones": "Habitado directamente por propietario titular",
                "vigente": True,
            },
            {
                "unit_id": units_map["CAT-2026-T101"].id,
                "estado_vivienda": "ARRENDATARIO",
                "inquilino_nombre": "Carlos Andrés Mendoza Silva",
                "inquilino_identificacion": "1102345673",
                "inquilino_telefono": "0991000004",
                "inquilino_email": "amendoza@example.com",
                "contrato_inicio": date(2026, 1, 1),
                "contrato_fin": date(2026, 12, 31),
                "monto_garantia": Decimal("700.00"),
                "monto_alquiler": Decimal("350.00"),
                "observaciones": "Contrato de arrendamiento anual",
                "vigente": True,
            },
            {
                "unit_id": units_map["CAT-2026-A01"].id,
                "estado_vivienda": "DESOCUPADO",
                "observaciones": "Terreno disponible sin construcciones",
                "vigente": True,
            },
        ]

        for occ_data in occupancies_seed:
            stmt = select(Occupancy).where(
                Occupancy.unit_id == occ_data["unit_id"],
                Occupancy.estado_vivienda == occ_data["estado_vivienda"],
            )
            occ = db.scalar(stmt)
            if not occ:
                occ = Occupancy(**occ_data)
                db.add(occ)
                print(f"  + Ocupación registrada: Unidad {occ_data['unit_id']} -> {occ.estado_vivienda}")

        # 4. Censo de Vehículos (RF-38)
        vehicles_seed = [
            {
                "unit_id": units_map["CAT-2026-A02"].id,
                "placa": "PBA-1234",
                "marca": "Toyota",
                "modelo": "Hilux",
                "color": "Blanco",
                "tag_garita": "TAG-GARITA-001",
                "es_residente_principal": True,
                "activo": True,
            },
            {
                "unit_id": units_map["CAT-2026-T101"].id,
                "placa": "GSB-8932",
                "marca": "Chevrolet",
                "modelo": "Sail",
                "color": "Gris",
                "tag_garita": "TAG-GARITA-002",
                "es_residente_principal": False,
                "activo": True,
            },
        ]

        for veh_data in vehicles_seed:
            stmt = select(Vehicle).where(Vehicle.placa == veh_data["placa"])
            veh = db.scalar(stmt)
            if not veh:
                veh = Vehicle(**veh_data)
                db.add(veh)
                print(f"  + Vehículo censado: {veh.placa} ({veh.marca} {veh.modelo}) - Tag: {veh.tag_garita}")

        db.commit()
        print("✅ Siembra de datos inmobiliarios finalizada exitosamente.")

    except Exception as e:
        db.rollback()
        print(f"⚠️ Error durante la siembra de datos: {e}")
    finally:
        db.close()
