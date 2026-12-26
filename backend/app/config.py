import logging
from pathlib import Path

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parent.parent
log = logging.getLogger("nova.config")


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=BACKEND_DIR / ".env", extra="ignore")

    database_url: str = f"sqlite:///{BACKEND_DIR / 'nova.db'}"
    media_dir: Path = BACKEND_DIR / "media"
    # Turn on where the site runs over https, so the login cookie is never sent in the clear.
    secure_cookies: bool = False
    # When set, only people who know this code can create an account.
    signup_code: str = ""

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

    @field_validator("signup_code", "openai_api_key")
    @classmethod
    def trim(cls, value: str) -> str:
        """These get pasted into web forms, where a stray space is easy to miss."""
        return value.strip()

    @field_validator("openai_api_key")
    @classmethod
    def only_real_keys(cls, value: str) -> str:
        """Anything else was pasted by mistake, maybe a password, so it must not go to OpenAI."""
        if value and not value.startswith("sk-"):
            log.warning("OPENAI_API_KEY is ignored, so AI is off: OpenAI keys start with sk-")
            return ""
        return value


settings = Settings()
