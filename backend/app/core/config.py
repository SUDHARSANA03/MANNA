from pathlib import Path
from typing import List
from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(Path(__file__).resolve().parents[2] / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "MANNA"
    COMPANY_NAME: str = "MANNA"
    APP_SUBTITLE: str = "Gold Processing & Record Management System"

    DATABASE_URL: str = "postgresql+psycopg://mana_user:mana_password@localhost:5432/mana_db"

    @field_validator("DATABASE_URL", mode="before")
    @classmethod
    def normalize_database_url(cls, value: str) -> str:
        url = str(value).strip()
        if url.startswith("postgres://"):
            return "postgresql+psycopg://" + url[len("postgres://"):]
        if url.startswith("postgresql://"):
            return "postgresql+psycopg://" + url[len("postgresql://"):]
        return url

    SECRET_KEY: str = "mana-dev-secret-change-in-production-7f9a3e2c1b4d8f0a"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 720
    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173"

    INITIAL_ADMIN_USERNAME: str = "admin"
    INITIAL_ADMIN_PASSWORD: str = "Manna@2026"
    INITIAL_ADMIN_NAME: str = "MANNA Admin"

    BACKUP_DIR: str = "./backups"

    @property
    def cors_origins_list(self) -> List[str]:
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]

    @property
    def backup_path(self) -> Path:
        p = Path(self.BACKUP_DIR)
        if not p.is_absolute():
            p = Path(__file__).resolve().parents[2] / p
        p.mkdir(parents=True, exist_ok=True)
        return p


settings = Settings()

