"""Test fixtures: isolated temp SQLite DB per test, seeded demo data."""

import os

# Must be set before importing the app so its default engine never touches
# a developer database.
os.environ.setdefault("DATABASE_URL", "sqlite:///./fuelflux-test-default.db")
os.environ.setdefault("APP_ENV", "test")

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import sessionmaker

from app.config import Settings, get_settings
from app.database import Base, get_db, make_engine
from app.main import app
from app.seed import seed


@pytest.fixture()
def client(tmp_path):
    engine = make_engine(f"sqlite:///{tmp_path}/test.db")
    Base.metadata.create_all(bind=engine)
    testing_session = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
    with testing_session() as db:
        seed(db)

    def override_db():
        db = testing_session()
        try:
            yield db
        finally:
            db.close()

    def override_settings() -> Settings:
        return Settings(
            database_url=f"sqlite:///{tmp_path}/test.db",
            public_base_url="http://testserver",
        )

    app.dependency_overrides[get_db] = override_db
    app.dependency_overrides[get_settings] = override_settings
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()
    engine.dispose()