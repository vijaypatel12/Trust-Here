"""Flask application factory and SQLite dialect compatibility hooks.

Defines the :func:`create_app` factory for configuring extensions, blueprints,
CLI commands, JWT callbacks, and error handlers, along with SQLAlchemy compiler
and connection hooks that let PostgreSQL-oriented models run on SQLite.
"""

from datetime import UTC, datetime
from typing import Any

from flask import Flask
from sqlalchemy import event
from sqlalchemy.dialects.postgresql import INET
from sqlalchemy.ext.compiler import compiles
from sqlalchemy.sql.elements import TextClause

from app.cli import register_cli
from app.config import configuration_for
from app.errors import register_error_handlers
from app.extensions import cors, db, jwt, limiter, migrate
from app.modules import register_blueprints
from app.security.jwt_callbacks import register_jwt_callbacks

SQLITE_INET_TYPE: str = "VARCHAR(45)"
PG_JSONB_CAST: str = "::jsonb"
PG_REGEX_OP: str = " ~ "
SQLITE_TRUE_PREDICATE: str = "1 = 1"


@compiles(INET, "sqlite")
def _compile_inet_sqlite(element: INET, compiler: Any, **kw: Any) -> str:
    """Compile PostgreSQL INET columns as VARCHAR(45) on SQLite."""
    return SQLITE_INET_TYPE


@compiles(TextClause, "sqlite")
def _compile_text_clause_sqlite(
    element: TextClause, compiler: Any, **kw: Any
) -> str:
    """Strip PostgreSQL-specific JSONB casts and regex operators on SQLite."""
    text = element.text.replace(PG_JSONB_CAST, "")
    if PG_REGEX_OP in text:
        text = SQLITE_TRUE_PREDICATE
    return text


def _register_sqlite_now() -> None:
    """Give SQLite connections a UTC ISO-8601 ``now()`` SQL function.

    PostgreSQL provides ``now()`` natively, so this is a no-op on any other
    dialect. Must be called inside an application context.
    """
    if db.engine.dialect.name != "sqlite":
        return

    @event.listens_for(db.engine, "connect")
    def _on_connect(dbapi_connection: Any, _connection_record: Any) -> None:
        """Register the ``now()`` function on a newly opened connection."""
        dbapi_connection.create_function("now", 0, lambda: datetime.now(UTC).isoformat())


def _validated_cors_origins(app: Flask) -> str | list[str] | tuple[str, ...] | set[str]:
    """Return the configured CORS origins, rejecting blank or wildcard values.

    Credentials are sent cross-origin, so a missing, empty or ``*`` origin is a
    configuration error and raises ``RuntimeError`` at start-up.
    """
    cors_origins = app.config.get("CORS_ORIGINS")
    if not cors_origins:
        raise RuntimeError("CORS_ORIGINS must be configured with at least one origin.")
    if isinstance(cors_origins, str):
        stripped_origin = cors_origins.strip()
        if not stripped_origin:
            raise RuntimeError("CORS_ORIGINS must not be blank.")
        if stripped_origin == "*":
            raise RuntimeError("CORS_ORIGINS must not contain '*'.")
    elif isinstance(cors_origins, (list, tuple, set)):
        if not all(isinstance(origin, str) and origin.strip() for origin in cors_origins):
            raise RuntimeError("CORS_ORIGINS entries must be non-empty strings.")
        if any(origin.strip() == "*" for origin in cors_origins):
            raise RuntimeError("CORS_ORIGINS must not contain '*'.")
    else:
        raise RuntimeError("CORS_ORIGINS must be a string or collection of strings.")
    return cors_origins


def create_app(app_env: str | None = None) -> Flask:
    """Create, configure, and return the Flask application instance."""
    app = Flask(__name__)
    app.config.from_mapping(configuration_for(app_env))

    db.init_app(app)
    with app.app_context():
        _register_sqlite_now()

    migrate.init_app(app, db)
    jwt.init_app(app)
    limiter.init_app(app)

    cors.init_app(
        app,
        resources={r"/api/*": {"origins": _validated_cors_origins(app)}},
        supports_credentials=True,
    )

    register_jwt_callbacks(jwt)
    register_error_handlers(app)
    register_blueprints(app)
    register_cli(app)
    return app
