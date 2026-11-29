from flask import Flask

from app.cli import register_cli
from app.config import configuration_for
from app.errors import register_error_handlers
from app.extensions import cors, db, jwt, limiter, migrate
from app.modules import register_blueprints
from app.security.jwt_callbacks import register_jwt_callbacks


def create_app(app_env: str | None = None) -> Flask:
    app = Flask(__name__)
    app.config.from_mapping(configuration_for(app_env))

    db.init_app(app)
    migrate.init_app(app, db)
    jwt.init_app(app)
    limiter.init_app(app)
    cors.init_app(
        app,
        resources={r"/api/*": {"origins": app.config["CORS_ORIGINS"]}},
        supports_credentials=True,
    )

    register_jwt_callbacks(jwt)
    register_error_handlers(app)
    register_blueprints(app)
    register_cli(app)
    return app
