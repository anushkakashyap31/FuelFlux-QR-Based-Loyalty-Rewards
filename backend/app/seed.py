"""Idempotent demo seed data.

Run with:  python -m app.seed

Safe to run repeatedly: existing stations/vehicles are left untouched.
Demo vehicle MP09AB1234 starts on 120 points (₹500 -> 50, ₹700 -> 70), so a
single ₹300 fill-up takes it to the 150-point reward threshold.
"""

from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import Base, SessionLocal, engine
from app.models import FillUpTransaction, Station, Vehicle, VehicleStatus

STATIONS = [
    Station(
        id="FF-STN-001",
        name="FuelFlux Partner Station – Vijay Nagar",
        city="Indore",
        address="Vijay Nagar, Indore, Madhya Pradesh",
        is_active=True,
    ),
    Station(
        id="FF-STN-002",
        name="FuelFlux Partner Station – SG Highway",
        city="Ahmedabad",
        address="SG Highway, Ahmedabad, Gujarat",
        is_active=True,
    ),
    Station(
        id="FF-STN-003",
        name="FuelFlux Partner Station – Hinjewadi",
        city="Pune",
        address="Hinjewadi, Pune, Maharashtra",
        is_active=True,
    ),
]


def _seed_vehicle(
    db: Session,
    *,
    vehicle_number: str,
    customer_name: str,
    status: VehicleStatus,
    address: str,
    fill_ups: list[tuple[str, str, int]],  # (transaction_ref, amount, points)
) -> None:
    if db.scalar(select(Vehicle).where(Vehicle.vehicle_number == vehicle_number)):
        return
    vehicle = Vehicle(
        vehicle_number=vehicle_number,
        customer_name=customer_name,
        vehicle_status=status,
        address=address,
        points_balance=0,
    )
    db.add(vehicle)
    db.flush()
    balance = 0
    for ref, amount, points in fill_ups:
        balance += points
        db.add(
            FillUpTransaction(
                transaction_ref=ref,
                vehicle_id=vehicle.id,
                station_id="FF-STN-001",
                fill_up_amount=Decimal(amount),
                points_earned=points,
                balance_after=balance,
            )
        )
    vehicle.points_balance = balance


def seed(db: Session) -> None:
    """Insert demo stations/vehicles if they do not already exist."""
    for station in STATIONS:
        if db.get(Station, station.id) is None:
            # Fresh instance each call so re-seeding never re-attaches objects.
            db.add(
                Station(
                    id=station.id,
                    name=station.name,
                    city=station.city,
                    address=station.address,
                    is_active=station.is_active,
                )
            )
    db.flush()

    _seed_vehicle(
        db,
        vehicle_number="MP09AB1234",
        customer_name="Aarav Sharma",
        status=VehicleStatus.ACTIVE,
        address="Vijay Nagar, Indore",
        fill_ups=[("FF-TXN-DEMO-001", "500.00", 50), ("FF-TXN-DEMO-002", "700.00", 70)],
    )
    _seed_vehicle(
        db,
        vehicle_number="MP09CD5678",
        customer_name="Rohan Verma",
        status=VehicleStatus.SUSPENDED,
        address="Palasia, Indore",
        fill_ups=[("FF-TXN-DEMO-003", "400.00", 40)],
    )
    db.commit()


def main() -> None:
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        seed(db)
    print("Seed complete: 3 stations, demo vehicles MP09AB1234 (120 pts) and MP09CD5678 (Suspended).")


if __name__ == "__main__":
    main()