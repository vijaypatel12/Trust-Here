from flask import Flask, jsonify, make_response
from flask_jwt_extended.exceptions import JWTExtendedException
from jwt.exceptions import PyJWTError
from werkzeug.exceptions import HTTPException

from app.extensions import jwt


def error_response(code: str, message: str, status: int, details: dict | None = None):
    body = {
        "error": {
            "code": code,
            "message": message,
            "details": details or {},
        }
    }
    response = make_response(jsonify(body), status)
    return response


class APIError(Exception):
    """Business-rule failure with a stable client-facing code."""

    def __init__(
        self,
        code: str,
        message: str,
        status: int = 400,
        details: dict | None = None,
    ) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.status = status
        self.details = details or {}


_STATUS_CODES = {
    400: "bad_request",
    401: "unauthorized",
    403: "forbidden",
    404: "not_found",
    405: "method_not_allowed",
    413: "payload_too_large",
    415: "unsupported_media_type",
    409: "conflict",
    422: "unprocessable_entity",
    429: "rate_limited",
}


def register_error_handlers(app: Flask) -> None:
    @app.errorhandler(APIError)
    def handle_api_error(exc: APIError):
        return error_response(exc.code, exc.message, exc.status, exc.details)

    @app.errorhandler(HTTPException)
    def handle_http_exception(exc: HTTPException):
        code = _STATUS_CODES.get(exc.code or 500, "http_error")
        message = exc.description or "Request failed."
        return error_response(code, message, exc.code or 500)

    @app.errorhandler(Exception)
    def handle_unexpected(exc: Exception):
        if isinstance(exc, (JWTExtendedException, PyJWTError)):
            return error_response("unauthorized", "Authentication failed.", 401)
        app.logger.exception("Unhandled error")
        return error_response("internal_error", "An unexpected error occurred.", 500)

    @jwt.unauthorized_loader
    def missing_token(_reason: str):
        return error_response("unauthorized", "Authentication is required.", 401)

    @jwt.invalid_token_loader
    def invalid_token(_reason: str):
        return error_response("unauthorized", "Authentication failed.", 401)

    @jwt.expired_token_loader
    def expired_token(_header, _payload):
        return error_response("unauthorized", "Access token has expired.", 401)

    @jwt.revoked_token_loader
    def revoked_token(_header, _payload):
        return error_response("unauthorized", "Access token has been revoked.", 401)
