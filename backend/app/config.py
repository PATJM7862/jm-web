import os
import secrets
from dataclasses import dataclass


@dataclass(frozen=True)
class Settings:
    allowed_origins: list[str]
    public_base_url: str
    proxy_signing_secret: str
    rate_limit_album_per_min: int
    rate_limit_image_per_min: int
    max_pages_per_album: int
    max_image_bytes: int
    request_timeout_seconds: float
    trust_proxy: bool


def load_settings() -> Settings:
    raw_origins = os.getenv(
        "ALLOWED_ORIGINS", "http://localhost:5173,http://127.0.0.1:4173"
    )
    allowed_origins = [o.strip().rstrip("/") for o in raw_origins.split(",") if o.strip()]

    return Settings(
        allowed_origins=allowed_origins,
        public_base_url=os.getenv("PUBLIC_BASE_URL", "").strip().rstrip("/"),
        proxy_signing_secret=os.getenv("PROXY_SIGNING_SECRET", "").strip()
        or secrets.token_urlsafe(32),
        rate_limit_album_per_min=int(os.getenv("RATE_LIMIT_ALBUM_PER_MIN", "15")),
        rate_limit_image_per_min=int(os.getenv("RATE_LIMIT_IMAGE_PER_MIN", "300")),
        max_pages_per_album=int(os.getenv("MAX_PAGES_PER_ALBUM", "300")),
        max_image_bytes=int(os.getenv("MAX_IMAGE_BYTES", str(15 * 1024 * 1024))),
        request_timeout_seconds=float(os.getenv("REQUEST_TIMEOUT_SECONDS", "20")),
        trust_proxy=os.getenv("TRUST_PROXY", "false").lower() == "true",
    )
