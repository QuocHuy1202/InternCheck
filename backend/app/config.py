from pathlib import Path
from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    APP_NAME: str = "Hệ thống Điểm danh Thực tập sinh"
    SECRET_KEY: str = "dev-secret-key-change-in-production-2026"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24  # 24 hours

    BASE_DIR: Path = Path(__file__).resolve().parent.parent
    MONGODB_URI: str = "mongodb://localhost:27017"
    MONGODB_DB: str = "diemdanh"
    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173"
    UPLOAD_DIR: Path = Path(__file__).resolve().parent.parent / "uploads"

    DEFAULT_ALLOWED_IPS: list[str] = ["127.0.0.1", "::1", "192.168.0.0/16", "10.0.0.0/8"]
    STANDARD_DAILY_HOURS: float = 8.0

    class Config:
        env_file = ".env"


settings = Settings()
settings.UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
