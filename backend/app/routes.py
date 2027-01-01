"""HTTP routes. Kept thin: validation via schemas, logic via services.

Route ordering matters: /rewards/qr/... and /rewards/vouchers/... are
declared before /rewards/{vehicle_number} so they are never captured by it.
"""

from fastapi import APIRouter, Depends, Header, Query
from fastapi.responses import JSONResponse, Response
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app import services
from app.config import Settings, get_settings
from app.database import get_db
from app.errors import ApiError
from app.schemas import ConsumeVoucherRequest, RedeemRequest, ScanRequest

router = APIRouter(prefix="/api/v1", tags=["rewards"])


@router.get("/health")
def health() -> dict:
    return {"status": "ok", "service": "fuelflux-qr-loyalty"}


# --------------------------------------------------------------------------- #
# Stations
# --------------------------------------------------------------------------- #
@router.get("/stations")
def list_stations(db: Session = Depends(get_db)) -> dict:
    return {"stations": services.list_stations(db)}


def require_station_pin(
    settings: Settings = Depends(get_settings),
    station_pin: str | None = Header(default=None, alias="X-Station-PIN"),
) -> None:
    """Owner-only guard for station data and voucher consumption.

    Active only when STATION_PIN is configured (production). Local/demo
    runs without a PIN stay open so the flow can be tried quickly.
    """
    if settings.station_pin and station_pin != settings.station_pin:
        raise ApiError(
            401,
            "STATION_PIN_REQUIRED",
            "A valid station PIN is required for this action.",
        )


@router.get("/stations/{station_id}/summary", dependencies=[Depends(require_station_pin)])
def station_summary(station_id: str, db: Session = Depends(get_db)) -> dict:
    return services.station_summary(db, station_id)


# --------------------------------------------------------------------------- #
# Rewards: earn / redeem / QR / vouchers (before the vehicle lookup route)
# --------------------------------------------------------------------------- #
@router.post("/rewards/scan")
def scan(
    payload: ScanRequest,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
    idempotency_key: str = Header(..., alias="Idempotency-Key", min_length=1),
) -> JSONResponse:
    try:
        response, replayed = services.scan_reward(db, payload, settings, idempotency_key)
    except IntegrityError:
        # A concurrent request inserted the same idempotency key or vehicle
        # first. Roll back and retry: the retry sees the stored record and
        # returns the original response instead of a 500.
        db.rollback()
        response, replayed = services.scan_reward(db, payload, settings, idempotency_key)
    headers = {"Idempotent-Replay": "true"} if replayed else {}
    return JSONResponse(content=response, headers=headers)


@router.post("/rewards/redeem")
def redeem(
    payload: RedeemRequest,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> dict:
    return services.redeem_reward(db, payload, settings)


@router.get("/rewards/qr/{station_id}")
def station_qr(
    station_id: str,
    format: str | None = Query(default=None),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
):
    if format is not None and format.lower() not in {"json", "png"}:
        raise ApiError(422, "INVALID_FORMAT", "Query parameter 'format' must be 'json' or 'png'.")
    if format and format.lower() == "png":
        station = services.get_active_station(db, station_id)
        png = services.qr_png_bytes(services.qr_form_url(station.id, settings))
        return Response(content=png, media_type="image/png")
    return services.station_qr(db, station_id, settings)


@router.get("/rewards/vouchers/{code}")
def verify_voucher(code: str, db: Session = Depends(get_db)) -> dict:
    return services.verify_voucher(db, code)


@router.post("/rewards/vouchers/{code}/consume", dependencies=[Depends(require_station_pin)])
def consume_voucher(
    code: str,
    payload: ConsumeVoucherRequest | None = None,
    db: Session = Depends(get_db),
) -> dict:
    return services.consume_voucher(db, code, payload.station_id if payload else None)


# --------------------------------------------------------------------------- #
# Vehicle lookup (declared last so it cannot shadow the routes above)
# --------------------------------------------------------------------------- #
@router.get("/rewards/{vehicle_number}")
def vehicle_profile(
    vehicle_number: str,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> dict:
    return services.vehicle_profile(db, vehicle_number, settings)
