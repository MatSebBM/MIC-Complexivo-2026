from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    APP_NAME: str = "properties-service"
    APP_VERSION: str = "1.0.0"
    API_V1_STR: str = "/api/v1"

    ENABLE_SEED: bool = False

    # ==========================================
    # PostgreSQL
    # ==========================================
    DB_HOST: str = "127.0.0.1"
    DB_PORT: int = 5434
    DB_NAME: str = "properties_db"
    DB_USER: str = "property_user"
    DB_PASSWORD: str = "Property_DB_2026.Change.This.Password"

    # ==========================================
    # User Service
    # ==========================================
    USER_SERVICE_URL: str = "http://127.0.0.1:3001"
    USER_SERVICE_AUTH_ME_PATH: str = "/api/v1/auth/me"
    USER_SERVICE_TIMEOUT_SECONDS: float = 3.0

    # Contrato interno de saldos para transferencias y bajas de viviendas.
    # El servicio financiero debe responder {"saldo_pendiente": bool}.
    FINANCES_SERVICE_URL: str = "http://finances-service:8082"
    FINANCES_SERVICE_TIMEOUT_SECONDS: float = 3.0

    model_config = SettingsConfigDict(
        env_file=".env",
        case_sensitive=True,
        extra="ignore",
    )

    @property
    def DATABASE_URL(self) -> str:
        return (
            f"postgresql+psycopg://"
            f"{self.DB_USER}:"
            f"{self.DB_PASSWORD}"
            f"@{self.DB_HOST}:"
            f"{self.DB_PORT}/"
            f"{self.DB_NAME}"
        )


settings = Settings()
