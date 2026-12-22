import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv


load_dotenv(Path(__file__).resolve().parent / ".env")


@dataclass(frozen=True)
class Settings:
    gemini_api_key: str | None = os.getenv("GEMINI_API_KEY")
    gemini_model: str = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite")
    # Kunci bersama dengan backend (AI_API_KEY). Kalau diisi, permintaan tanpa kunci ini ditolak.
    service_key: str | None = os.getenv("AI_SERVICE_KEY")


settings = Settings()
