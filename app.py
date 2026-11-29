"""Root WSGI/Flask entrypoint wrapper when running from the repository root.

Ensures ``pip install -r requirements.txt`` and ``flask`` / ``gunicorn``
commands targeting ``app:create_app()`` work seamlessly even when a hosting
platform's Root Directory is left at the repository root instead of ``backend/``.
"""

from __future__ import annotations

import importlib.util
import os
import sys
from pathlib import Path

_BACKEND_DIR = Path(__file__).resolve().parent / "backend"
_BACKEND_STR = str(_BACKEND_DIR)

if os.getcwd() != _BACKEND_STR:
    os.chdir(_BACKEND_STR)

if _BACKEND_STR not in sys.path:
    sys.path.insert(0, _BACKEND_STR)

_INIT_PATH = _BACKEND_DIR / "app" / "__init__.py"
_SPEC = importlib.util.spec_from_file_location(
    "app",
    _INIT_PATH,
    submodule_search_locations=[str(_BACKEND_DIR / "app")],
)
if _SPEC is None or _SPEC.loader is None:
    raise RuntimeError(f"Unable to load backend app package from {_INIT_PATH}")

_PACKAGE = importlib.util.module_from_spec(_SPEC)
sys.modules["app"] = _PACKAGE
_SPEC.loader.exec_module(_PACKAGE)

create_app = _PACKAGE.create_app

__all__ = ["create_app"]
