"""Application core configuration."""
import os
import ssl
from functools import lru_cache
from pathlib import Path
from typing import Any, Dict, List

from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy.engine import URL, make_url


BASE_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    """Typed application settings loaded from environment / .env file."""

    model_config = SettingsConfigDict(
        env_file=str(BASE_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "Attendance Tracking"
    ORGANIZATION_NAME: str = "Calibo AI Academy"
    APP_ENV: str = "development"
    APP_TIMEZONE: str = "Asia/Kolkata"
    API_V1_PREFIX: str = "/api/v1"

    DATABASE_URL: str = ""
    DB_HOST: str = "localhost"
    DB_PORT: int = 3306
    DB_USER: str = "root"
    DB_PASSWORD: str = ""
    DB_NAME: str = "Attendance Tracking"
    DB_SSL_MODE: str = ""
    DB_SSL_CA: str = ""
    DB_POOL_SIZE: int = 5
    DB_MAX_OVERFLOW: int = 10
    DB_POOL_RECYCLE: int = 300
    DB_SERVERLESS: bool = False

    JWT_SECRET_KEY: str = "dev-only-change-before-production"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7
    REMEMBER_ME_REFRESH_DAYS: int = 30

    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173"
    FRONTEND_URL: str = "http://localhost:5173"
    BACKEND_PUBLIC_URL: str = "http://localhost:8000"

    UPLOAD_DIR: str = "uploads"
    DEV_EMAIL_DIR: str = "dev_emails"

    SMTP_HOST: str = ""
    SMTP_PORT: int = 587
    SMTP_USER: str = ""
    SMTP_PASSWORD: str = ""
    SMTP_FROM_EMAIL: str = "noreply@caliboaiacademy.local"
    SMTP_USE_TLS: bool = True

    GOOGLE_CLIENT_ID: str = ""
    GOOGLE_CLIENT_SECRET: str = ""
    MICROSOFT_CLIENT_ID: str = ""
    MICROSOFT_CLIENT_SECRET: str = ""
    MICROSOFT_TENANT_ID: str = "common"

    FIREBASE_PROJECT_ID: str = ""
    FIREBASE_CREDENTIALS_PATH: str = ""
    FIREBASE_CREDENTIALS_JSON: str = ""

    @property
    def is_serverless(self) -> bool:
        return self.DB_SERVERLESS or bool(os.getenv("VERCEL"))

    @property
    def cors_origins_list(self) -> List[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]

    @property
    def upload_path(self) -> Path:
        p = Path(self.UPLOAD_DIR)
        if p.is_absolute():
            return p
        return (Path("/tmp") / p) if os.getenv("VERCEL") else (BASE_DIR / p)

    @property
    def dev_email_path(self) -> Path:
        p = Path(self.DEV_EMAIL_DIR)
        if p.is_absolute():
            return p
        return (Path("/tmp") / p) if os.getenv("VERCEL") else (BASE_DIR / p)

    def sqlalchemy_database_url(self, include_database: bool = True) -> URL:
        """Build a safe SQLAlchemy URL from DATABASE_URL or local DB_* settings."""
        raw_url = (self.DATABASE_URL or "").strip()
        if raw_url:
            parsed = make_url(raw_url)
            driver = "mysql+pymysql" if parsed.drivername in {"mysql", "mysql+pymysql"} else parsed.drivername
            clean_query = {
                k: v for k, v in parsed.query.items()
                if k.lower() not in {"ssl-mode", "ssl_mode", "ssl-ca", "ssl_ca", "ssl"}
            }
            clean_query.setdefault("charset", "utf8mb4")
            return parsed.set(
                drivername=driver,
                database=parsed.database if include_database else None,
                query=clean_query,
            )

        return URL.create(
            drivername="mysql+pymysql",
            username=self.DB_USER,
            password=self.DB_PASSWORD,
            host=self.DB_HOST,
            port=self.DB_PORT,
            database=self.DB_NAME if include_database else None,
            query={"charset": "utf8mb4"},
        )

    def sqlalchemy_connect_args(self) -> Dict[str, Any]:
        """Return PyMySQL TLS/SSL connect_args with certificate and hostname verification."""
        raw_url = (self.DATABASE_URL or "").strip()
        parsed = make_url(raw_url) if raw_url else None
        host = (parsed.host if parsed else self.DB_HOST) or ""
        query_ssl_mode = ""
        if parsed:
            query_ssl_mode = str(
                parsed.query.get("ssl-mode") or parsed.query.get("ssl_mode") or ""
            ).strip()

        ssl_mode = (self.DB_SSL_MODE or query_ssl_mode).strip().upper()
        ca_setting = (self.DB_SSL_CA or "").strip()
        is_remote_host = host.lower() not in {"localhost", "127.0.0.1", "::1", ""}

        if ssl_mode == "DISABLED" and not is_remote_host:
            return {}

        if ca_setting or ssl_mode in {"REQUIRED", "VERIFY_CA", "VERIFY_IDENTITY"} or is_remote_host:
            if ca_setting:
                ca_path = Path(ca_setting)
                if not ca_path.is_absolute():
                    ca_path = BASE_DIR / ca_path
                if not ca_path.exists():
                    raise FileNotFoundError(f"Configured DB_SSL_CA file was not found: {ca_path}")
                ctx = ssl.create_default_context(cafile=str(ca_path))
            else:
                try:
                    import certifi
                    ctx = ssl.create_default_context(cafile=certifi.where())
                except ImportError:
                    ctx = ssl.create_default_context()

            ctx.check_hostname = True
            ctx.verify_mode = ssl.CERT_REQUIRED
            return {"ssl": ctx}

        return {}


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
