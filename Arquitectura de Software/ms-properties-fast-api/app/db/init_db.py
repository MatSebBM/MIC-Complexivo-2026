from app.db.base_class import Base
from app.db.session import engine
from app.models import (
    BlockSector,
    HousingUnit,
    Occupancy,
    Vehicle,
)


def init_db() -> None:
    Base.metadata.create_all(
        bind=engine,
    )
