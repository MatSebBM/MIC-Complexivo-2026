from app.crud.block import (
    create_block,
    delete_block,
    get_block,
    get_block_by_code,
    get_blocks,
    update_block,
)
from app.crud.occupancy import (
    create_occupancy,
    delete_occupancy,
    get_occupancies,
    get_occupancies_by_unit,
    get_occupancy,
    update_occupancy,
)
from app.crud.unit import (
    create_unit,
    delete_unit,
    get_unit,
    get_unit_by_catastro,
    get_units,
    update_unit,
)
from app.crud.vehicle import (
    create_vehicle,
    delete_vehicle,
    get_vehicle,
    get_vehicle_by_placa,
    get_vehicle_by_tag,
    get_vehicles,
    get_vehicles_by_unit,
    update_vehicle,
)

__all__ = [
    "create_block",
    "create_occupancy",
    "create_unit",
    "create_vehicle",
    "delete_block",
    "delete_occupancy",
    "delete_unit",
    "delete_vehicle",
    "get_block",
    "get_block_by_code",
    "get_blocks",
    "get_occupancies",
    "get_occupancies_by_unit",
    "get_occupancy",
    "get_unit",
    "get_unit_by_catastro",
    "get_units",
    "get_vehicle",
    "get_vehicle_by_placa",
    "get_vehicle_by_tag",
    "get_vehicles",
    "get_vehicles_by_unit",
    "update_block",
    "update_occupancy",
    "update_unit",
    "update_vehicle",
]

