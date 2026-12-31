"""ORM models for stations, vehicles, the points ledger and redemptions.

Money is stored as Numeric/Decimal; timestamps are timezone-aware UTC.
"""

import enum
from datetime import datetime, timezone
from decimal import Decimal

from sqlalchemy import (
    Boolean,
    DateTime,
    Enum,
    ForeignKey,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class VehicleStatus(str, enum.Enum):
    ACTIVE = "Active"
    INACTIVE = "Inactive"
    SUSPENDED = "Suspended"


class RedemptionStatus(str, enum.Enum):
    ISSUED = "ISSUED"
    CONSUMED = "CONSUMED"
    EXPIRED = "EXPIRED"


class Station(Base):
    __tablename__ = "stations"

    id: Mapped[str] = mapped_column(String(32), primary_key=True)  # e.g. FF-STN-001
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    city: Mapped[str] = mapped_column(String(100), nullable=False)
    address: Mapped[str] = mapped_column(String(500), nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False
    )

    fill_ups: Mapped[list["FillUpTransaction"]] = relationship(back_populates="station")
    redemptions: Mapped[list["Redemption"]] = relationship(back_populates="station")


class Vehicle(Base):
    __tablename__ = "vehicles"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    vehicle_number: Mapped[str] = mapped_column(String(15), unique=True, index=True, nullable=False)
    customer_name: Mapped[str] = mapped_column(String(200), nullable=False)
    vehicle_status: Mapped[VehicleStatus] = mapped_column(
        Enum(VehicleStatus, native_enum=False, length=20, values_callable=lambda cls: [m.value for m in cls]),
        default=VehicleStatus.ACTIVE,
        nullable=False,
    )
    address: Mapped[str] = mapped_column(String(500), nullable=False)
    points_balance: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )

    fill_ups: Mapped[list["FillUpTransaction"]] = relationship(back_populates="vehicle")
    redemptions: Mapped[list["Redemption"]] = relationship(back_populates="vehicle")


class FillUpTransaction(Base):
    """Append-only points ledger row created for every rewarded fill-up."""

    __tablename__ = "fill_up_transactions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    transaction_ref: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)
    vehicle_id: Mapped[int] = mapped_column(ForeignKey("vehicles.id"), index=True, nullable=False)
    station_id: Mapped[str] = mapped_column(ForeignKey("stations.id"), index=True, nullable=False)
    fill_up_amount: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    points_earned: Mapped[int] = mapped_column(Integer, nullable=False)
    balance_after: Mapped[int] = mapped_column(Integer, nullable=False)
    idempotency_key: Mapped[str | None] = mapped_column(String(200), unique=True, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, index=True, nullable=False
    )

    vehicle: Mapped[Vehicle] = relationship(back_populates="fill_ups")
    station: Mapped[Station] = relationship(back_populates="fill_ups")


class Redemption(Base):
    """A discount voucher issued when points are redeemed."""

    __tablename__ = "redemptions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    voucher_code: Mapped[str] = mapped_column(String(32), unique=True, index=True, nullable=False)
    vehicle_id: Mapped[int] = mapped_column(ForeignKey("vehicles.id"), index=True, nullable=False)
    station_id: Mapped[str | None] = mapped_column(ForeignKey("stations.id"), nullable=True)
    points_deducted: Mapped[int] = mapped_column(Integer, nullable=False)
    discount_value_inr: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    status: Mapped[RedemptionStatus] = mapped_column(
        Enum(RedemptionStatus, native_enum=False, length=20, values_callable=lambda cls: [m.value for m in cls]),
        default=RedemptionStatus.ISSUED,
        nullable=False,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, index=True, nullable=False
    )
    consumed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    vehicle: Mapped[Vehicle] = relationship(back_populates="redemptions")
    station: Mapped[Station | None] = relationship(back_populates="redemptions")


class IdempotencyRecord(Base):
    """Stored response for an Idempotency-Key, so retries never double-credit."""

    __tablename__ = "idempotency_records"
    __table_args__ = (UniqueConstraint("key", "endpoint", name="uq_idempotency_key_endpoint"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    key: Mapped[str] = mapped_column(String(200), index=True, nullable=False)
    endpoint: Mapped[str] = mapped_column(String(100), nullable=False)
    request_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    response_json: Mapped[str] = mapped_column(Text, nullable=False)
    status_code: Mapped[int] = mapped_column(Integer, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, nullable=False
    )