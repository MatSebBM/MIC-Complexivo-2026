from typing import Optional
from uuid import UUID
from pydantic import (
    BaseModel,
    Field,
    field_validator,
)

class ActiveConjunto(BaseModel):
    id: int
    nombre: str
    codigo: str
    rol: str

class AuthenticatedUser(BaseModel):
    userId: UUID
    username: str
    email: str
    roles: list[str] = Field(default_factory=list)
    activeConjunto: Optional[ActiveConjunto] = None

    @field_validator("roles")
    @classmethod
    def normalize_roles(cls, values: list[str]) -> list[str]:
        return sorted({role.strip().upper() for role in values if role.strip()})
