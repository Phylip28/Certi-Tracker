from zoneinfo import ZoneInfo

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql+psycopg://certi:certi@db:5432/certi"
    # Zona horaria usada para agrupar sesiones por día, rachas y repasos.
    app_timezone: str = "America/Bogota"
    cors_origins: str = "http://localhost:5173"

    @property
    def tz(self) -> ZoneInfo:
        return ZoneInfo(self.app_timezone)


settings = Settings()
