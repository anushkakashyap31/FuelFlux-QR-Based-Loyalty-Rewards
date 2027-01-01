"""Business logic for the QR loyalty & rewards module.

Routes stay thin; every rule (eligibility, point maths, idempotency,
voucher lifecycle) lives here and is unit-testable without HTTP.
"""

import base64
import hashlib
import io
import json
import math
import re
import secrets
import uuid
from datetime import datetime, timezone
from decimal import Decimal
from urllib.parse import quote

import qrcode
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.config import Settings
from app.errors import ApiError
from app.models import (
    FillUpTransaction,
    IdempotencyRecord,
    Redemption,
    RedemptionStatus,
    Station,
    Vehicle,
    VehicleStatus,
    utcnow,
)
from app.schemas import RedeemRequest, ScanRequest

_VEHICLE_RE = re.compile(r"^[A-Z0-9]{4,15}$")
# Unambiguous alphabet (no 0/O, 1/I) for voucher codes read aloud at a pump.
_VOUCHER_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"


# --------------------------------------------------------------------------- #
# Helpers
# --------------------------------------------------------------------------- #
def normalize_vehicle_number(raw: str) -> str:
    """Upper-case and strip spaces/hyphens, then validate shape."""
    normalized = re.sub(r"[\s\-]", "", raw or "").upper()
    if not _VEHICLE_RE.match(normalized):
        raise ApiError(
            422,
            "INVALID_VEHICLE_NUMBER",
            "Vehicle number must be 4-15 alphanumeric characters.",
        )
    return normalized


def calculate_points(amount: Decimal, earn_rate: Decimal) -> int:
    """Points earned for a fill-up: floor(amount x earn rate), Decimal-exact."""
    return math.floor(Decimal(amount) * Decimal(earn_rate))


def mask_address(address: str) -> str:
    """Mask the first word of the street part, keep the rest for context.

    "Vijay Nagar, Indore" -> "Vi*** Nagar, Indore"
    """
    if not address:
        return "***"
    head, sep, tail = address.partition(",")
    words = head.strip().split()
    if words:
        first = words[0]
        words[0] = (first[:2] + "***") if len(first) > 2 else "***"
    masked_head = " ".join(words) if words else "***"
    return f"{masked_head},{tail}" if sep else masked_head


def mask_voucher_code(code: str) -> str:
    """Hide most of a voucher code in public lookup history.

    "FF-2AZG-CL5U" -> "FF-****-CL5U". The full code is only returned by
    the redeem response, so knowing a vehicle number is not enough to
    steal an unused voucher.
    """
    parts = (code or "").split("-")
    if len(parts) == 3:
        return f"{parts[0]}-****-{parts[2]}"
    return "****"


def iso_utc(value: datetime | None) -> str | None:
    """Serialise a datetime as a UTC ISO-8601 string with a Z suffix."""
    if value is None:
        return None
    if value.tzinfo is None:  # SQLite may return naive datetimes
        value = value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


def reward_progress(balance: int, settings: Settings, status: VehicleStatus) -> dict:
    threshold = settings.reward_threshold_points
    unlocked = balance >= threshold
    return {
        "threshold_points": threshold,
        "discount_value_inr": float(settings.reward_discount_value_inr),
        "points_to_next_reward": 0 if unlocked else threshold - balance,
        "progress_percent": round(min(100.0, balance / threshold * 100), 1) if threshold else 100.0,
        "reward_unlocked": unlocked,
        "eligible_to_redeem": unlocked and status == VehicleStatus.ACTIVE,
    }


def station_dict(station: Station) -> dict:
    return {
        "id": station.id,
        "name": station.name,
        "city": station.city,
        "address": station.address,
        "is_active": station.is_active,
    }


def vehicle_dict(vehicle: Vehicle) -> dict:
    return {
        "vehicle_number": vehicle.vehicle_number,
        "customer_name": vehicle.customer_name,
        "vehicle_status": vehicle.vehicle_status.value,
        "address_masked": mask_address(vehicle.address),
        "points_balance": vehicle.points_balance,
    }


def get_active_station(db: Session, station_id: str) -> Station:
    station = db.get(Station, station_id)
    if station is None or not station.is_active:
        raise ApiError(404, "STATION_NOT_FOUND", f"Station '{station_id}' was not found.")
    return station


def get_vehicle(db: Session, vehicle_number: str, lock: bool = False) -> Vehicle:
    query = select(Vehicle).where(Vehicle.vehicle_number == vehicle_number)
    if lock and db.bind is not None and db.bind.dialect.name == "postgresql":
        # Row lock until commit: concurrent redeems/scans queue up instead
        # of reading the same balance. SQLite has no row locks, so skip.
        query = query.with_for_update()
    vehicle = db.scalar(query)
    if vehicle is None:
        raise ApiError(
            404, "VEHICLE_NOT_FOUND", f"No rewards account for vehicle '{vehicle_number}'."
        )
    return vehicle


# --------------------------------------------------------------------------- #
# Scan (earn points)
# --------------------------------------------------------------------------- #
def _scan_request_hash(payload: ScanRequest, vehicle_number: str) -> str:
    canonical = json.dumps(
        {
            "customer_name": payload.customer_name,
            "vehicle_number": vehicle_number,
            "vehicle_status": payload.vehicle_status.value,
            "address": payload.address,
            "fill_up_amount": str(payload.fill_up_amount),
            "station_id": payload.station_id,
        },
        sort_keys=True,
    )
    return hashlib.sha256(canonical.encode()).hexdigest()


def scan_reward(
    db: Session,
    payload: ScanRequest,
    settings: Settings,
    idempotency_key: str | None = None,
) -> tuple[dict, bool]:
    """Credit points for a fill-up. Returns (response, was_idempotent_replay)."""
    vehicle_number = normalize_vehicle_number(payload.vehicle_number)
    request_hash = _scan_request_hash(payload, vehicle_number)

    if idempotency_key:
        existing = db.scalar(
            select(IdempotencyRecord).where(
                IdempotencyRecord.key == idempotency_key,
                IdempotencyRecord.endpoint == "scan",
            )
        )
        if existing is not None:
            if existing.request_hash != request_hash:
                raise ApiError(
                    409,
                    "IDEMPOTENCY_KEY_CONFLICT",
                    "This Idempotency-Key was already used with a different payload.",
                )
            return json.loads(existing.response_json), True

    station = get_active_station(db, payload.station_id)

    if payload.vehicle_status != VehicleStatus.ACTIVE:
        raise ApiError(
            403,
            "VEHICLE_INELIGIBLE",
            f"Vehicle status '{payload.vehicle_status.value}' is not eligible to earn points. "
            "Only Active vehicles earn rewards.",
        )

    points = calculate_points(payload.fill_up_amount, settings.reward_earn_rate_per_inr)

    vehicle_query = select(Vehicle).where(Vehicle.vehicle_number == vehicle_number)
    if db.bind is not None and db.bind.dialect.name == "postgresql":
        vehicle_query = vehicle_query.with_for_update()
    vehicle = db.scalar(vehicle_query)
    if vehicle is None:
        vehicle = Vehicle(
            vehicle_number=vehicle_number,
            customer_name=payload.customer_name,
            vehicle_status=payload.vehicle_status,
            address=payload.address,
            points_balance=0,
        )
        db.add(vehicle)
        db.flush()
    else:
        # Keep the profile current with the latest scan details.
        vehicle.customer_name = payload.customer_name
        if vehicle.vehicle_status != VehicleStatus.ACTIVE:
            # The stored status wins: a customer cannot reactivate a
            # suspended/inactive vehicle by selecting "Active" in the form.
            raise ApiError(
                403,
                "VEHICLE_INELIGIBLE",
                "This vehicle is not eligible to earn points.",
            )
        vehicle.address = payload.address

    vehicle.points_balance += points
    transaction = FillUpTransaction(
        transaction_ref=f"FF-TXN-{uuid.uuid4().hex[:16].upper()}",
        vehicle_id=vehicle.id,
        station_id=station.id,
        fill_up_amount=payload.fill_up_amount,
        points_earned=points,
        balance_after=vehicle.points_balance,
        idempotency_key=idempotency_key,
    )
    db.add(transaction)
    db.flush()

    response = {
        "transaction_ref": transaction.transaction_ref,
        "station": {"id": station.id, "name": station.name, "city": station.city},
        "vehicle": vehicle_dict(vehicle),
        "points_earned": points,
        "fill_up_amount": float(payload.fill_up_amount),
        "reward": reward_progress(vehicle.points_balance, settings, vehicle.vehicle_status),
        "created_at": iso_utc(transaction.created_at),
    }

    if idempotency_key:
        db.add(
            IdempotencyRecord(
                key=idempotency_key,
                endpoint="scan",
                request_hash=request_hash,
                response_json=json.dumps(response),
                status_code=200,
            )
        )
    db.commit()
    return response, False


# --------------------------------------------------------------------------- #
# Lookup / history
# --------------------------------------------------------------------------- #
def vehicle_profile(db: Session, raw_vehicle_number: str, settings: Settings) -> dict:
    vehicle = get_vehicle(db, normalize_vehicle_number(raw_vehicle_number))
    fill_ups = db.scalars(
        select(FillUpTransaction)
        .where(FillUpTransaction.vehicle_id == vehicle.id)
        .order_by(FillUpTransaction.created_at.desc(), FillUpTransaction.id.desc())
    ).all()
    redemptions = db.scalars(
        select(Redemption)
        .where(Redemption.vehicle_id == vehicle.id)
        .order_by(Redemption.created_at.desc(), Redemption.id.desc())
    ).all()
    return {
        "vehicle": vehicle_dict(vehicle),
        "reward": reward_progress(vehicle.points_balance, settings, vehicle.vehicle_status),
        "history": {
            "fill_ups": [
                {
                    "transaction_ref": txn.transaction_ref,
                    "station_id": txn.station_id,
                    "fill_up_amount": float(txn.fill_up_amount),
                    "points_earned": txn.points_earned,
                    "balance_after": txn.balance_after,
                    "created_at": iso_utc(txn.created_at),
                }
                for txn in fill_ups
            ],
            "redemptions": [
                {**redemption_dict(r), "voucher_code": mask_voucher_code(r.voucher_code)}
                for r in redemptions
            ],
        },
    }


# --------------------------------------------------------------------------- #
# Redeem / vouchers
# --------------------------------------------------------------------------- #
def redemption_dict(redemption: Redemption) -> dict:
    return {
        "id": redemption.id,
        "voucher_code": redemption.voucher_code,
        "vehicle_number": redemption.vehicle.vehicle_number if redemption.vehicle else None,
        "station_id": redemption.station_id,
        "points_deducted": redemption.points_deducted,
        "discount_value_inr": float(redemption.discount_value_inr),
        "status": redemption.status.value,
        "created_at": iso_utc(redemption.created_at),
        "consumed_at": iso_utc(redemption.consumed_at),
    }


def _generate_voucher_code(db: Session) -> str:
    for _ in range(20):
        part = lambda: "".join(secrets.choice(_VOUCHER_ALPHABET) for _ in range(4))  # noqa: E731
        code = f"FF-{part()}-{part()}"
        if db.scalar(select(Redemption).where(Redemption.voucher_code == code)) is None:
            return code
    raise ApiError(500, "VOUCHER_GENERATION_FAILED", "Could not generate a unique voucher code.")


def redeem_reward(db: Session, payload: RedeemRequest, settings: Settings) -> dict:
    vehicle = get_vehicle(db, normalize_vehicle_number(payload.vehicle_number), lock=True)
    station = get_active_station(db, payload.station_id) if payload.station_id else None

    if vehicle.vehicle_status != VehicleStatus.ACTIVE:
        raise ApiError(
            403,
            "VEHICLE_INELIGIBLE",
            f"Vehicle status '{vehicle.vehicle_status.value}' is not eligible to redeem points.",
        )
    threshold = settings.reward_threshold_points
    if vehicle.points_balance < threshold:
        raise ApiError(
            409,
            "INSUFFICIENT_POINTS",
            f"Redeeming requires {threshold} points; current balance is "
            f"{vehicle.points_balance}.",
            details={
                "points_balance": vehicle.points_balance,
                "threshold_points": threshold,
                "points_to_next_reward": threshold - vehicle.points_balance,
            },
        )

    vehicle.points_balance -= threshold  # surplus points roll over
    redemption = Redemption(
        voucher_code=_generate_voucher_code(db),
        vehicle_id=vehicle.id,
        station_id=station.id if station else None,
        points_deducted=threshold,
        discount_value_inr=settings.reward_discount_value_inr,
        status=RedemptionStatus.ISSUED,
    )
    db.add(redemption)
    db.flush()
    response = {
        **redemption_dict(redemption),
        "redemption_id": redemption.id,
        "vehicle": vehicle_dict(vehicle),
        "points_balance": vehicle.points_balance,
        "remaining_points_balance": vehicle.points_balance,
        "reward": reward_progress(vehicle.points_balance, settings, vehicle.vehicle_status),
    }
    db.commit()
    return response


def get_voucher(db: Session, code: str, lock: bool = False) -> Redemption:
    normalized = (code or "").strip().upper()
    query = select(Redemption).where(Redemption.voucher_code == normalized)
    if lock and db.bind is not None and db.bind.dialect.name == "postgresql":
        query = query.with_for_update()
    redemption = db.scalar(query)
    if redemption is None:
        raise ApiError(404, "VOUCHER_NOT_FOUND", f"Voucher '{normalized}' was not found.")
    return redemption


def verify_voucher(db: Session, code: str) -> dict:
    return redemption_dict(get_voucher(db, code))


def consume_voucher(db: Session, code: str, station_id: str | None) -> dict:
    redemption = get_voucher(db, code, lock=True)
    station = get_active_station(db, station_id) if station_id else None
    if redemption.status == RedemptionStatus.CONSUMED:
        raise ApiError(409, "VOUCHER_ALREADY_CONSUMED", "This voucher has already been consumed.")
    if redemption.status == RedemptionStatus.EXPIRED:
        raise ApiError(409, "VOUCHER_EXPIRED", "This voucher has expired.")
    redemption.status = RedemptionStatus.CONSUMED
    redemption.consumed_at = utcnow()
    if station is not None:
        redemption.station_id = station.id
    db.flush()
    response = redemption_dict(redemption)
    db.commit()
    return response


# --------------------------------------------------------------------------- #
# QR codes & station summary
# --------------------------------------------------------------------------- #
def qr_form_url(station_id: str, settings: Settings) -> str:
    return f"{settings.public_base_url.rstrip('/')}/scan?station={quote(station_id)}"


def qr_png_bytes(form_url: str) -> bytes:
    image = qrcode.make(form_url)
    buffer = io.BytesIO()
    image.save(buffer, format="PNG")
    return buffer.getvalue()


def station_qr(db: Session, station_id: str, settings: Settings) -> dict:
    station = get_active_station(db, station_id)
    form_url = qr_form_url(station.id, settings)
    png = qr_png_bytes(form_url)
    return {
        "station": station_dict(station),
        "form_url": form_url,
        "qr_code_data_uri": "data:image/png;base64," + base64.b64encode(png).decode(),
    }


def list_stations(db: Session) -> list[dict]:
    stations = db.scalars(select(Station).order_by(Station.id)).all()
    return [station_dict(s) for s in stations]


def station_summary(db: Session, station_id: str) -> dict:
    station = db.get(Station, station_id)
    if station is None:
        raise ApiError(404, "STATION_NOT_FOUND", f"Station '{station_id}' was not found.")

    totals = db.execute(
        select(
            func.count(FillUpTransaction.id),
            func.coalesce(func.sum(FillUpTransaction.fill_up_amount), 0),
            func.coalesce(func.sum(FillUpTransaction.points_earned), 0),
        ).where(FillUpTransaction.station_id == station_id)
    ).one()
    redemption_totals = db.execute(
        select(
            func.count(Redemption.id),
            func.coalesce(func.sum(Redemption.points_deducted), 0),
        ).where(Redemption.station_id == station_id)
    ).one()
    vouchers_consumed = db.scalar(
        select(func.count(Redemption.id)).where(
            Redemption.station_id == station_id,
            Redemption.status == RedemptionStatus.CONSUMED,
        )
    )
    recent = db.scalars(
        select(FillUpTransaction)
        .where(FillUpTransaction.station_id == station_id)
        .order_by(FillUpTransaction.created_at.desc(), FillUpTransaction.id.desc())
        .limit(20)
    ).all()
    return {
        "station": station_dict(station),
        "total_fill_ups": totals[0],
        "total_amount": float(totals[1]),
        "points_issued": int(totals[2]),
        "redemptions_count": redemption_totals[0],
        "points_redeemed": int(redemption_totals[1]),
        "vouchers_consumed": vouchers_consumed or 0,
        "recent_transactions": [
            {
                "transaction_ref": txn.transaction_ref,
                "vehicle_number": txn.vehicle.vehicle_number if txn.vehicle else None,
                "fill_up_amount": float(txn.fill_up_amount),
                "points_earned": txn.points_earned,
                "balance_after": txn.balance_after,
                "created_at": iso_utc(txn.created_at),
            }
            for txn in recent
        ],
    }
