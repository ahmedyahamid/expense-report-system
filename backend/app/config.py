from pydantic_settings import BaseSettings
from functools import lru_cache
from typing import List


class Settings(BaseSettings):
    # Database
    database_url: str = "postgresql+asyncpg://expense_user:expense_pass@db:5432/expense_db"
    database_url_sync: str = "postgresql://expense_user:expense_pass@db:5432/expense_db"

    # Auth
    secret_key: str = "change-me-in-production-use-openssl-rand-hex-32"
    algorithm: str = "HS256"
    access_token_expire_minutes: int = 480  # 8 hours

    # CORS — comma-separated list of allowed origins, or "*" to allow all (suitable for internal servers)
    cors_origins: str = "*"

    # Email (SMTP)
    smtp_host: str = "smtp.gmail.com"
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_from: str = "noreply@company.com"
    smtp_tls: bool = True

    # App
    app_name: str = "Expense Report System"
    app_base_url: str = "http://localhost"
    base_currency: str = "USD"
    upload_dir: str = "/app/uploads"
    max_upload_size_mb: int = 10

    # Super Admin bootstrap (created on first startup if absent)
    super_admin_email: str = "admin@company.com"
    super_admin_password: str = "Admin@123"
    super_admin_name: str = "Super Administrator"

    def get_cors_origins(self) -> List[str]:
        if self.cors_origins.strip() == "*":
            return ["*"]
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    class Config:
        env_file = ".env"


@lru_cache
def get_settings() -> Settings:
    return Settings()
