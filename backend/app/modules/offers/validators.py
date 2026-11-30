"""Input validation for the offers module.

Multipart uploads arrive from an untrusted client, so validation happens in two
layers:

1. *Declared* metadata is checked here: the filename extension and the part's
   declared MIME type, plus the small set of accepted form fields.
2. *Actual* bytes are checked while streaming in :mod:`app.modules.offers.service`
   (size bound and PDF magic-byte sniffing), because a client can lie about both
   the name and the content type.

Every failure raises :class:`APIError` with a stable ``code`` and a ``details``
object naming the offending field.
"""

from datetime import date, datetime
from pathlib import Path
from typing import Any

from flask import current_app, request
from werkzeug.datastructures import FileStorage, ImmutableMultiDict

from app.errors import APIError
from app.modules._validation import invalid, reject_unknown

# The only multipart/form fields accepted on upload. The trusted ``company_id``,
# salary, status, hashes and identifiers are never read from the client. The
# ``declared_*`` names are the uploader's *claims*: they are stored as claims
# and only used to route an issuer-confirmation request, never as proof.
UPLOAD_FORM_FIELDS = frozenset(
    {"role_title", "issued_on", "declared_company_name", "declared_candidate_name"}
)
# The only JSON field accepted when the owner updates an offer.
STATUS_UPDATE_FIELDS = frozenset({"status"})

ROLE_TITLE_MAX_LENGTH = 200
FILENAME_MAX_LENGTH = 255
DECLARED_NAME_MAX_LENGTH = 200

# Owner-settable offer statuses. "Offered" and "Joined" belong to the
# system / issuer flow and are never set by the candidate.
OWNER_SETTABLE_STATUSES = ("Accepted", "Declined", "Withdrawn")


def validate_upload_form() -> ImmutableMultiDict[str, str]:
    """Reject any form field the server is not prepared to trust."""
    reject_unknown(request.form, UPLOAD_FORM_FIELDS)
    return request.form


def uploaded_file() -> FileStorage:
    """Return the uploaded ``file`` part or raise a 422 when it is missing or unnamed."""
    file_storage = request.files.get("file")
    if file_storage is None or not (file_storage.filename or "").strip():
        raise invalid("file", "An offer letter file is required.")
    return file_storage


def validate_file_type(file_storage: FileStorage) -> tuple[str, str]:
    """Check the *declared* filename extension and MIME type.

    These are client-supplied, so they are only the first gate; the caller still
    sniffs the magic bytes while streaming the upload. Returns the path-free
    filename and the normalised declared content type.
    """
    safe_name = Path(file_storage.filename or "").name
    if not safe_name or safe_name in {".", ".."}:
        raise invalid("file", "A file name with an extension is required.")
    if len(safe_name) > FILENAME_MAX_LENGTH:
        raise invalid("file", "The file name is too long.")

    extension = Path(safe_name).suffix.lower()
    if extension not in tuple(current_app.config["ALLOWED_UPLOAD_EXTENSIONS"]):
        raise APIError(
            "unsupported_file_type",
            "Only PDF offer letters are accepted.",
            415,
            {"file": "file extension is not allowed"},
        )

    content_type = (file_storage.mimetype or "").strip().lower()
    if content_type not in tuple(current_app.config["ALLOWED_UPLOAD_MIME_TYPES"]):
        raise APIError(
            "unsupported_media_type",
            "Only PDF offer letters are accepted.",
            415,
            {"file": "content type is not allowed"},
        )

    return safe_name, content_type


def validate_role_title(value: object) -> str:
    """Return the required role title stripped, enforcing its length bounds."""
    if not isinstance(value, str):
        raise invalid("role_title", "Role title is required.")
    cleaned = value.strip()
    if not 1 <= len(cleaned) <= ROLE_TITLE_MAX_LENGTH:
        raise invalid(
            "role_title",
            f"Role title must be between 1 and {ROLE_TITLE_MAX_LENGTH} characters.",
        )
    return cleaned


def validate_declared_name(value: object, field: str) -> str | None:
    """Validate an optional claimed company or candidate name."""
    if value is None:
        return None
    if not isinstance(value, str):
        raise invalid(field, f"{field} must be a string.")
    cleaned = value.strip()
    if cleaned == "":
        return None
    if len(cleaned) > DECLARED_NAME_MAX_LENGTH:
        raise invalid(
            field,
            f"{field} must be at most {DECLARED_NAME_MAX_LENGTH} characters.",
        )
    return cleaned


def validate_issued_on(value: object) -> date | None:
    """Parse the optional ``YYYY-MM-DD`` issue date; absent or blank yields ``None``."""
    if value is None or (isinstance(value, str) and not value.strip()):
        return None
    if not isinstance(value, str):
        raise invalid(
            "issued_on", "Issued date must be a string in YYYY-MM-DD format."
        )
    try:
        return datetime.strptime(value.strip(), "%Y-%m-%d").date()
    except ValueError:
        raise invalid(
            "issued_on", "Issued date must be a valid date in YYYY-MM-DD format."
        ) from None


def validate_status_update(payload: dict[str, Any]) -> str:
    """Validate an owner status update and return the requested status."""
    reject_unknown(payload, STATUS_UPDATE_FIELDS, reason="not updatable")
    value = payload.get("status")
    if not isinstance(value, str):
        raise invalid("status", "A status value is required.")
    cleaned = value.strip()
    if cleaned not in OWNER_SETTABLE_STATUSES:
        raise invalid(
            "status",
            "Status must be one of: Accepted, Declined, Withdrawn.",
        )
    return cleaned
