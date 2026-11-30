"""WSGI entrypoint for Railway / Railpack auto-detection."""

from app import create_app

app = create_app()
