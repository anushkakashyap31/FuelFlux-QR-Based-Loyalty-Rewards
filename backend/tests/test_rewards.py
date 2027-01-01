"""End-to-end API tests for the QR loyalty & rewards module."""

import re
from decimal import Decimal

import pytest

from app.config import Settings
from app.services import calculate_points, mask_address, normalize_vehicle_number

STATION = "FF-STN-001"


def scan_payload(**overrides):
    payload = {
        "customer_name": "Test Driver",
        "vehicle_number": "MP09XY9999",
        "vehicle_status": "Active",
        "address": "Vijay Nagar, Indore",
        "fill_up_amount": 500,
        "station_id": STATION,
    }
    payload.update(overrides)
    return payload


# --------------------------------------------------------------------------- #
# Point maths / helpers (unit)
# --------------------------------------------------------------------------- #
@pytest.mark.parametrize(
    ("amount", "expected"),
    [("99.99", 9), ("100", 10), ("1499", 149), ("300", 30), ("9.99", 0)],
)
def test_calculate_points_floors_with_decimal(amount, expected):
    assert calculate_points(Decimal(amount), Decimal("0.1")) == expected


def test_calculate_points_custom_rate_is_configurable():
    assert calculate_points(Decimal("250"), Decimal("0.2")) == 50
    settings = Settings(reward_earn_rate_per_inr=Decimal("0.2"), reward_threshold_points=100)
    assert settings.reward_threshold_points == 100


def test_normalize_and_mask_helpers():
    assert normalize_vehicle_number(" mp-09 ab 1234 ") == "MP09AB1234"
    assert mask_address("Vijay Nagar, Indore") == "Vi*** Nagar, Indore"


# --------------------------------------------------------------------------- #
# Scan / earn
# --------------------------------------------------------------------------- #
def test_scan_new_vehicle_earns_points(client):
    response = client.post("/api/v1/rewards/scan", json=scan_payload(), headers={"Idempotency-Key": "test-key-1"})
    assert response.status_code == 200
    body = response.json()
    assert body["points_earned"] == 50
    assert body["fill_up_amount"] == 500.0
    assert body["vehicle"]["points_balance"] == 50
    assert body["vehicle"]["address_masked"] == "Vi*** Nagar, Indore"
    assert body["station"] == {
        "id": STATION,
        "name": "FuelFlux Partner Station – Vijay Nagar",
        "city": "Indore",
    }
    assert body["reward"]["threshold_points"] == 150
    assert body["reward"]["discount_value_inr"] == 150.0
    assert body["reward"]["points_to_next_reward"] == 100
    assert body["reward"]["progress_percent"] == pytest.approx(33.3)
    assert body["reward"]["reward_unlocked"] is False


def test_scan_normalizes_vehicle_and_accumulates_for_returning_vehicle(client):
    client.post("/api/v1/rewards/scan", json=scan_payload(vehicle_number="mp-09 xy 9999"), headers={"Idempotency-Key": "test-key-2"})
    response = client.post(
        "/api/v1/rewards/scan",
        json=scan_payload(vehicle_number="MP09XY9999", fill_up_amount=700),
        headers={"Idempotency-Key": "test-key-returning"},
    )
    assert response.json()["vehicle"]["vehicle_number"] == "MP09XY9999"
    assert response.json()["vehicle"]["points_balance"] == 120

    profile = client.get("/api/v1/rewards/mp-09xy9999").json()
    assert len(profile["history"]["fill_ups"]) == 2
    assert profile["history"]["fill_ups"][0]["points_earned"] == 70  # newest first


def test_demo_vehicle_reaches_threshold_with_one_300_fillup(client):
    response = client.post(
        "/api/v1/rewards/scan",
        json=scan_payload(
            customer_name="Aarav Sharma", vehicle_number="MP09AB1234", fill_up_amount=300
        ),
        headers={"Idempotency-Key": "test-key-demo"},
    )
    body = response.json()
    assert body["vehicle"]["points_balance"] == 150
    assert body["reward"]["reward_unlocked"] is True
    assert body["reward"]["eligible_to_redeem"] is True
    assert body["reward"]["points_to_next_reward"] == 0


@pytest.mark.parametrize("amount", [0, -50, 100001])
def test_scan_invalid_amount_is_422_with_envelope(client, amount):
    response = client.post("/api/v1/rewards/scan", json=scan_payload(fill_up_amount=amount), headers={"Idempotency-Key": "test-key-3"})
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "VALIDATION_ERROR"


def test_scan_invalid_vehicle_number_is_422(client):
    response = client.post("/api/v1/rewards/scan", json=scan_payload(vehicle_number="!!"), headers={"Idempotency-Key": "test-key-4"})
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "INVALID_VEHICLE_NUMBER"


@pytest.mark.parametrize("status", ["Inactive", "Suspended"])
def test_scan_ineligible_vehicle_is_403(client, status):
    response = client.post(
        "/api/v1/rewards/scan",
        json=scan_payload(vehicle_status=status),
        headers={"Idempotency-Key": f"test-key-status-{status}"},
    )
    assert response.status_code == 403
    assert response.json()["error"]["code"] == "VEHICLE_INELIGIBLE"
    # No account/points were created for the ineligible scan.
    assert client.get("/api/v1/rewards/MP09XY9999").status_code == 404


def test_scan_unknown_station_is_404(client):
    response = client.post("/api/v1/rewards/scan", json=scan_payload(station_id="FF-STN-999"), headers={"Idempotency-Key": "test-key-5"})
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "STATION_NOT_FOUND"


def test_scan_idempotent_replay_does_not_double_credit(client):
    headers = {"Idempotency-Key": "scan-key-1"}
    first = client.post("/api/v1/rewards/scan", json=scan_payload(), headers=headers)
    second = client.post("/api/v1/rewards/scan", json=scan_payload(), headers=headers)
    assert first.status_code == second.status_code == 200
    assert second.headers.get("Idempotent-Replay") == "true"
    assert second.json() == first.json()
    profile = client.get("/api/v1/rewards/MP09XY9999").json()
    assert profile["vehicle"]["points_balance"] == 50
    assert len(profile["history"]["fill_ups"]) == 1


def test_scan_same_idempotency_key_different_payload_is_409(client):
    headers = {"Idempotency-Key": "scan-key-2"}
    client.post("/api/v1/rewards/scan", json=scan_payload(), headers=headers)
    response = client.post(
        "/api/v1/rewards/scan", json=scan_payload(fill_up_amount=600), headers=headers
    )
    assert response.status_code == 409
    assert response.json()["error"]["code"] == "IDEMPOTENCY_KEY_CONFLICT"


# --------------------------------------------------------------------------- #
# Lookup
# --------------------------------------------------------------------------- #
def test_lookup_history_and_masked_address(client):
    response = client.get("/api/v1/rewards/MP09AB1234")
    assert response.status_code == 200
    body = response.json()
    assert body["vehicle"]["points_balance"] == 120
    assert body["vehicle"]["address_masked"] == "Vi*** Nagar, Indore"
    assert [t["points_earned"] for t in body["history"]["fill_ups"]] == [70, 50]
    assert body["history"]["redemptions"] == []
    assert body["reward"]["progress_percent"] == 80.0


def test_lookup_unknown_vehicle_is_404(client):
    response = client.get("/api/v1/rewards/ZZ99ZZ9999")
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "VEHICLE_NOT_FOUND"


# --------------------------------------------------------------------------- #
# Redeem / vouchers
# --------------------------------------------------------------------------- #
def test_redeem_rollover_and_voucher_lifecycle(client):
    # Earn 170 points in one fill-up, redeem 150, keep 20.
    client.post("/api/v1/rewards/scan", json=scan_payload(fill_up_amount=1700), headers={"Idempotency-Key": "test-key-6"})
    response = client.post(
        "/api/v1/rewards/redeem",
        json={"vehicle_number": "MP09XY9999", "station_id": STATION},
    )
    assert response.status_code == 200
    body = response.json()
    assert re.fullmatch(r"FF-[A-Z0-9]{4}-[A-Z0-9]{4}", body["voucher_code"])
    assert body["points_deducted"] == 150
    assert body["discount_value_inr"] == 150.0
    assert body["remaining_points_balance"] == 20
    assert body["status"] == "ISSUED"
    code = body["voucher_code"]

    verify = client.get(f"/api/v1/rewards/vouchers/{code}")
    assert verify.status_code == 200
    assert verify.json()["status"] == "ISSUED"

    consumed = client.post(
        f"/api/v1/rewards/vouchers/{code}/consume", json={"station_id": STATION}
    )
    assert consumed.status_code == 200
    assert consumed.json()["status"] == "CONSUMED"
    assert consumed.json()["consumed_at"] is not None

    again = client.post(f"/api/v1/rewards/vouchers/{code}/consume", json={})
    assert again.status_code == 409
    assert again.json()["error"]["code"] == "VOUCHER_ALREADY_CONSUMED"

    profile = client.get("/api/v1/rewards/MP09XY9999").json()
    assert profile["vehicle"]["points_balance"] == 20
    assert profile["history"]["redemptions"][0]["voucher_code"] == f"FF-****-{code.split(chr(45))[2]}"  # masked in lookup


def test_redeem_insufficient_points_is_409(client):
    response = client.post("/api/v1/rewards/redeem", json={"vehicle_number": "MP09AB1234"})
    assert response.status_code == 409
    error = response.json()["error"]
    assert error["code"] == "INSUFFICIENT_POINTS"
    assert error["details"]["points_to_next_reward"] == 30


def test_redeem_unknown_and_ineligible(client):
    assert (
        client.post("/api/v1/rewards/redeem", json={"vehicle_number": "ZZ99ZZ9999"}).status_code
        == 404
    )
    suspended = client.post("/api/v1/rewards/redeem", json={"vehicle_number": "MP09CD5678"})
    assert suspended.status_code == 403
    assert suspended.json()["error"]["code"] == "VEHICLE_INELIGIBLE"


def test_unknown_voucher_is_404(client):
    assert client.get("/api/v1/rewards/vouchers/FF-XXXX-XXXX").status_code == 404
    assert client.post("/api/v1/rewards/vouchers/FF-XXXX-XXXX/consume", json={}).status_code == 404


# --------------------------------------------------------------------------- #
# QR codes, stations, health, route ordering
# --------------------------------------------------------------------------- #
def test_qr_json_and_png(client):
    response = client.get(f"/api/v1/rewards/qr/{STATION}")
    assert response.status_code == 200
    body = response.json()
    assert body["form_url"] == f"http://testserver/scan?station={STATION}"
    assert body["qr_code_data_uri"].startswith("data:image/png;base64,")
    assert body["station"]["id"] == STATION

    png = client.get(f"/api/v1/rewards/qr/{STATION}", params={"format": "png"})
    assert png.status_code == 200
    assert png.headers["content-type"] == "image/png"
    assert png.content[:8] == b"\x89PNG\r\n\x1a\n"

    assert client.get("/api/v1/rewards/qr/FF-STN-999").status_code == 404


def test_stations_list_and_summary(client):
    stations = client.get("/api/v1/stations").json()["stations"]
    assert [s["id"] for s in stations] == ["FF-STN-001", "FF-STN-002", "FF-STN-003"]

    client.post("/api/v1/rewards/scan", json=scan_payload(fill_up_amount=1700), headers={"Idempotency-Key": "test-key-7"})
    redeemed = client.post(
        "/api/v1/rewards/redeem",
        json={"vehicle_number": "MP09XY9999", "station_id": STATION},
    ).json()
    client.post(
        f"/api/v1/rewards/vouchers/{redeemed['voucher_code']}/consume",
        json={"station_id": STATION},
    )

    summary = client.get(f"/api/v1/stations/{STATION}/summary").json()
    # Seeded: 500 + 700 + 400 across demo vehicles; plus the 1700 above.
    assert summary["total_fill_ups"] == 4
    assert summary["total_amount"] == 3300.0
    assert summary["points_issued"] == 330
    assert summary["redemptions_count"] == 1
    assert summary["points_redeemed"] == 150
    assert summary["vouchers_consumed"] == 1
    assert summary["recent_transactions"][0]["vehicle_number"] == "MP09XY9999"

    assert client.get("/api/v1/stations/FF-STN-999/summary").status_code == 404


def test_health_endpoints(client):
    assert client.get("/health").json()["status"] == "ok"
    assert client.get("/api/v1/health").json()["status"] == "ok"


# --------------------------------------------------------------------------- #
# Security hardening
# --------------------------------------------------------------------------- #
def test_scan_without_idempotency_key_is_422(client):
    response = client.post("/api/v1/rewards/scan", json=scan_payload())
    assert response.status_code == 422


def test_lookup_history_masks_voucher_code(client):
    client.post(
        "/api/v1/rewards/scan",
        json=scan_payload(fill_up_amount=1700),
        headers={"Idempotency-Key": "test-key-mask"},
    )
    redeem = client.post(
        "/api/v1/rewards/redeem", json={"vehicle_number": "MP09XY9999"}
    )
    full_code = redeem.json()["voucher_code"]
    lookup = client.get("/api/v1/rewards/MP09XY9999")
    masked = lookup.json()["history"]["redemptions"][0]["voucher_code"]
    assert masked != full_code
    assert masked.startswith("FF-****-")


def test_station_summary_requires_pin_when_configured(client):
    from app.config import Settings, get_settings
    from app.main import app

    app.dependency_overrides[get_settings] = lambda: Settings(
        database_url="sqlite:///./fuelflux-test-default.db",
        public_base_url="http://testserver",
        station_pin="1234",
    )
    assert client.get(f"/api/v1/stations/{STATION}/summary").status_code == 401
    assert (
        client.get(
            f"/api/v1/stations/{STATION}/summary",
            headers={"X-Station-PIN": "9999"},
        ).status_code
        == 401
    )
    assert (
        client.get(
            f"/api/v1/stations/{STATION}/summary",
            headers={"X-Station-PIN": "1234"},
        ).status_code
        == 200
    )
