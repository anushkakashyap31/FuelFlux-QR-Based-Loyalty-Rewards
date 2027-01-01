"""Application configuration, sourced from environment variables.

All reward economics are configurable so the business rules (earn rate,
redemption threshold, discount value) can change without a code deploy.
"""

from decimal import Decimal
from functools import lru_cache

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Runtime settings. Field names map to upper-case env vars."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_env: str = "development"
    # SQLite by default for zero-friction local/demo use; production sets
    # e.g. postgresql+psycopg://user:pass@host:5432/fuelflux
    database_url: str = "sqlite:///./fuelflux.db"

    # Reward economics: 1 point per ₹10 by default (0.1 points per ₹1).
    reward_earn_rate_per_inr: Decimal = Field(default=Decimal("0.1"), gt=0)
    reward_threshold_points: int = Field(default=150, gt=0)
    reward_discount_value_inr: Decimal = Field(default=Decimal("150"), gt=0)

    cors_origins: str = "http://localhost:5173"
    public_base_url: str = "http://localhost:8000"
    seed_on_startup: bool = False
    # Station-owner PIN for the summary/consume endpoints. When set, those
    # endpoints require the X-Station-PIN header; customers never need it.
    station_pin: str | None = None
    # Optional path to the built frontend (frontend/dist). When unset, the
    # app auto-detects ../frontend/dist relative to the backend directory.
    frontend_dist_dir: str | None = None

    @property
    def cors_origins_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    """Cached settings accessor (also used as a FastAPI dependency)."""
    return Settings()
