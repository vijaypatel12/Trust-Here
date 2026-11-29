"""Flask extension instances for the application factory pattern.

Extensions are instantiated here without being bound to a specific Flask
application so they can be imported safely across blueprints, models, and
helpers without creating circular imports. Each extension is later bound to
the application instance via ``init_app(app)`` inside ``create_app``.
"""

from flask_cors import CORS
from flask_jwt_extended import JWTManager
from flask_limiter import Limiter
from flask_limiter.util import get_remote_address
from flask_migrate import Migrate
from flask_sqlalchemy import SQLAlchemy

db: SQLAlchemy = SQLAlchemy()
migrate: Migrate = Migrate()
jwt: JWTManager = JWTManager()
cors: CORS = CORS()
# Only the public QR verification endpoint carries an explicit limit; there is
# no application-wide default, so unrelated routes are unaffected.
limiter: Limiter = Limiter(key_func=get_remote_address)
