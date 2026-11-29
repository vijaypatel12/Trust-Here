from flask_cors import CORS
from flask_jwt_extended import JWTManager
from flask_limiter import Limiter
from flask_limiter.util import get_remote_address
from flask_migrate import Migrate
from flask_sqlalchemy import SQLAlchemy

db = SQLAlchemy()
migrate = Migrate()
jwt = JWTManager()
cors = CORS()
# Only the public QR verification endpoint carries an explicit limit; there is
# no application-wide default, so unrelated routes are unaffected.
limiter = Limiter(key_func=get_remote_address)
