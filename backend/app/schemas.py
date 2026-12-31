"""Pydantic request schemas.

Responses are assembled as plain dicts in the service layer so money can be
serialised as JSON numbers (float) for frontend simplicity while all
computation/storage uses Decimal.
"""

from decimal import Decimal

from pydantic import BaseModel, Field, field_validator

from app.models import VehicleStatus

MAX_FILL_UP_AMOUNT = Decimal("100000")


class ScanRequest(BaseModel):
    """Payload submitted when a customer scans a station QR code."""

    customer_name: str = Field(min_length=1, max_length=200)
    vehicle_number: str = Field(min_length=1, max_length=32)
    vehicle_status: VehicleStatus
    address: str = Field(min_length=1, max_length=500)
    fill_up_amount: Decimal = Field(gt=0, le=MAX_FILL_UP_AMOUNT)
    station_id: str = Field(min_length=1, max_length=32)

    @field_validator("customer_name", "address", "station_id", mode="before")
    @classmethod
    def _strip(cls, value: object) -> object:
        return value.strip() if isinstance(value, str) else value


class RedeemRequest(BaseModel):
    vehicle_number: str = Field(min_length=1, max_length=32)
    station_id: str | None = Field(default=None, max_length=32)


class ConsumeVoucherRequest(BaseModel):
    station_id: str | None = Field(default=None, max_length=32)