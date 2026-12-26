from pathlib import Path

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=BACKEND_DIR / ".env", extra="ignore")

    database_url: str = f"sqlite:///{BACKEND_DIR / 'nova.db'}"
    media_dir: Path = BACKEND_DIR / "media"
    site_url: str = "http://localhost:3000"

    openai_api_key: str = ""
    openai_text_model: str = "gpt-6.1-terra"
    openai_support_model: str = "gpt-6-luna"
    openai_image_model: str = "gpt-image-2.6-sunburst"
    openai_image_quality: str = "medium"

    monthly_ai_credits: int = 300
    support_replies_per_day: int = 200

    @field_validator("database_url")
    @classmethod
    def use_psycopg(cls, url: str) -> str:
        for prefix in ("postgres://", "postgresql://"):
            if url.startswith(prefix):
                return "postgresql+psycopg://" + url.removeprefix(prefix)
        return url

    @property
    def cookie_secure(self) -> bool:
        return self.site_url.startswith("https://")


settings = Settings()
