"""Initial schema: stations, vehicles, fill-ups, redemptions, idempotency.

Revision ID: 0001_initial
Revises:
Create Date: 2026-12-30
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0001_initial"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "stations",
        sa.Column("id", sa.String(32), primary_key=True),
        sa.Column("name", sa.String(200), nullable=False),
        sa.Column("city", sa.String(100), nullable=False),
        sa.Column("address", sa.String(500), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_table(
        "vehicles",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("vehicle_number", sa.String(15), nullable=False),
        sa.Column("customer_name", sa.String(200), nullable=False),
        sa.Column(
            "vehicle_status",
            sa.Enum("Active", "Inactive", "Suspended", name="vehiclestatus", native_enum=False, length=20),
            nullable=False,
        ),
        sa.Column("address", sa.String(500), nullable=False),
        sa.Column("points_balance", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("vehicle_number"),
    )
    op.create_index("ix_vehicles_vehicle_number", "vehicles", ["vehicle_number"])
    op.create_table(
        "fill_up_transactions",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("transaction_ref", sa.String(64), nullable=False),
        sa.Column("vehicle_id", sa.Integer(), sa.ForeignKey("vehicles.id"), nullable=False),
        sa.Column("station_id", sa.String(32), sa.ForeignKey("stations.id"), nullable=False),
        sa.Column("fill_up_amount", sa.Numeric(10, 2), nullable=False),
        sa.Column("points_earned", sa.Integer(), nullable=False),
        sa.Column("balance_after", sa.Integer(), nullable=False),
        sa.Column("idempotency_key", sa.String(200), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("transaction_ref"),
        sa.UniqueConstraint("idempotency_key"),
    )
    op.create_index("ix_fill_up_transactions_transaction_ref", "fill_up_transactions", ["transaction_ref"])
    op.create_index("ix_fill_up_transactions_vehicle_id", "fill_up_transactions", ["vehicle_id"])
    op.create_index("ix_fill_up_transactions_station_id", "fill_up_transactions", ["station_id"])
    op.create_index("ix_fill_up_transactions_created_at", "fill_up_transactions", ["created_at"])
    op.create_table(
        "redemptions",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("voucher_code", sa.String(32), nullable=False),
        sa.Column("vehicle_id", sa.Integer(), sa.ForeignKey("vehicles.id"), nullable=False),
        sa.Column("station_id", sa.String(32), sa.ForeignKey("stations.id"), nullable=True),
        sa.Column("points_deducted", sa.Integer(), nullable=False),
        sa.Column("discount_value_inr", sa.Numeric(10, 2), nullable=False),
        sa.Column(
            "status",
            sa.Enum("ISSUED", "CONSUMED", "EXPIRED", name="redemptionstatus", native_enum=False, length=20),
            nullable=False,
        ),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("consumed_at", sa.DateTime(timezone=True), nullable=True),
        sa.UniqueConstraint("voucher_code"),
    )
    op.create_index("ix_redemptions_voucher_code", "redemptions", ["voucher_code"])
    op.create_index("ix_redemptions_vehicle_id", "redemptions", ["vehicle_id"])
    op.create_index("ix_redemptions_created_at", "redemptions", ["created_at"])
    op.create_table(
        "idempotency_records",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("key", sa.String(200), nullable=False),
        sa.Column("endpoint", sa.String(100), nullable=False),
        sa.Column("request_hash", sa.String(64), nullable=False),
        sa.Column("response_json", sa.Text(), nullable=False),
        sa.Column("status_code", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("key", "endpoint", name="uq_idempotency_key_endpoint"),
    )
    op.create_index("ix_idempotency_records_key", "idempotency_records", ["key"])


def downgrade() -> None:
    op.drop_table("idempotency_records")
    op.drop_table("redemptions")
    op.drop_table("fill_up_transactions")
    op.drop_table("vehicles")
    op.drop_table("stations")