"""Test configuration for the OfferTrust identity module.

Environment variables are set *before* the application is imported so the app
factory builds a testing configuration that points at an isolated database.

A single application context is opened for the whole session. Tests and the
cleanup fixture reuse that context's session instead of nesting their own
contexts, which would leak an open transaction and deadlock ``TRUNCATE``.

The PostgreSQL test database is only touched once a test asks for the ``app``
(or ``client``) fixture, so pure unit tests collect and run without a database.
Shared request/record helpers live in ``tests/helpers.py``.
"""

import os
import sys
from pathlib import Path

import pytest
from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

load_dotenv(BACKEND_DIR / ".env", override=False)

DEFAULT_URL = "postgresql+psycopg://offertrust:change-me@localhost:5432/offertrust"
DEV_URL = os.environ.get("DATABASE_URL", DEFAULT_URL).strip()
TEST_DB_NAME = os.environ.get("TEST_DB_NAME", "offertrust_test")



def _swap_database(url: str, name: str) -> str:
    """Return ``url`` pointing at database ``name`` on the same server."""
    base, _, _ = url.rpartition("/")
    return f"{base}/{name}"


TEST_URL = _swap_database(DEV_URL, TEST_DB_NAME)
_LIBPQ_ADMIN_DSN = _swap_database(DEV_URL.replace("+psycopg", ""), "postgres")

# Must win over the values loaded from .env (load_dotenv uses override=False).
os.environ["APP_ENV"] = "testing"
os.environ["DATABASE_URL"] = TEST_URL
os.environ.setdefault("JWT_SECRET_KEY", "testing-secret-key-not-for-production")
# Keep uploaded test documents out of the development storage directory.
TEST_STORAGE_ROOT = BACKEND_DIR / "var" / "test-offer-documents"
os.environ["DOCUMENT_STORAGE_ROOT"] = str(TEST_STORAGE_ROOT)


def _ensure_test_database() -> None:
    """Create the isolated test database if it does not exist yet."""
    import psycopg

    with psycopg.connect(_LIBPQ_ADMIN_DSN, autocommit=True) as conn:
        present = conn.execute(
            "SELECT 1 FROM pg_database WHERE datname = %s", (TEST_DB_NAME,)
        ).fetchone()
        if present is None:
            conn.execute(f'CREATE DATABASE "{TEST_DB_NAME}"')


@pytest.fixture(scope="session")
def app():
    """Build the testing application once and keep its app context open."""
    import shutil

    from flask import jsonify

    import app.models  # noqa: F401 - populate metadata with every table
    from app import create_app
    from app.extensions import db
    from app.security import require_auth, require_roles

    _ensure_test_database()
    shutil.rmtree(TEST_STORAGE_ROOT, ignore_errors=True)

    application = create_app("testing")
    application.config.update(JWT_COOKIE_SECURE=False)

    # Test-only routes proving that authorization is enforced on the backend.
    @application.get("/api/v1/_test/active-only")
    @require_auth()
    def _active_only():
        return jsonify({"data": "active-ok"})

    @application.get("/api/v1/_test/admin-only")
    @require_roles("administrator")
    def _admin_only():
        return jsonify({"data": "admin-ok"})

    with application.app_context():
        db.drop_all()
        db.create_all()
        yield application
        db.drop_all()


@pytest.fixture()
def client(app):
    """Return a fresh test client (and cookie jar) for each test."""
    return app.test_client()


@pytest.fixture(autouse=True)
def _db(request):
    """Reuse the session app context; reset rows between tests.

    Tests that never ask for ``app``/``client`` are pure unit tests: they get no
    database at all, so they stay runnable without a PostgreSQL server.
    """
    if "app" not in request.fixturenames:
        yield
        return
    request.getfixturevalue("app")

    from app.extensions import db

    db.session.rollback()
    yield
    db.session.rollback()
    tables = ", ".join(table.name for table in db.metadata.sorted_tables)
    db.session.execute(db.text(f"TRUNCATE TABLE {tables} RESTART IDENTITY CASCADE"))
    db.session.commit()
