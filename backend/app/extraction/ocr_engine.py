"""EasyOCR adapter with visual line reconstruction and genuine confidence scoring."""

from __future__ import annotations

import threading
from collections.abc import Callable, Sequence
from dataclasses import dataclass
from typing import Any, Protocol

import numpy as np

from app.extraction.types import ExtractedLine, ExtractionError, PageExtraction

# An EasyOCR detection is ``(bounding_box, text, confidence)``.
_DETECTION_FIELD_COUNT = 3
# A box joins the current row when its centre is within this fraction of the row height.
_ROW_MERGE_TOLERANCE = 0.55
# Synthetic geometry for detections whose bounding box cannot be read: they are
# stacked top to bottom in detection order so reading order is preserved.
_FALLBACK_ROW_SPACING = 20
_FALLBACK_BOX_HEIGHT = 16.0
_CONFIDENCE_DECIMALS = 4


class OcrEngineProtocol(Protocol):
    """Minimal contract for page-level optical character recognition."""

    def recognize_page(self, image_rgb: np.ndarray, page_number: int) -> PageExtraction:
        """Run OCR on a single RGB image array and return structured text & confidence."""


@dataclass(frozen=True)
class _OcrBox:
    """One recognised text fragment with the geometry needed to order it."""

    text: str
    confidence: float
    x_left: float
    y_center: float
    height: float


def _clamp_confidence(raw: Any) -> float | None:
    """Coerce a raw confidence to ``[0.0, 1.0]``; return ``None`` if it is not numeric."""
    try:
        value = float(raw)
    except (TypeError, ValueError):
        return None
    return min(max(value, 0.0), 1.0)


def _box_from_detection(item: Any, fallback_index: int) -> _OcrBox | None:
    """Convert one raw EasyOCR detection into an ``_OcrBox``.

    Returns ``None`` for malformed detections, blank text, or a non-numeric
    confidence. ``fallback_index`` positions a box whose geometry is unreadable.
    """
    if not isinstance(item, (list, tuple)) or len(item) < _DETECTION_FIELD_COUNT:
        return None
    bbox, raw_text, raw_conf = item[0], item[1], item[2]
    text = str(raw_text).strip() if raw_text is not None else ""
    if not text:
        return None
    conf = _clamp_confidence(raw_conf)
    if conf is None:
        return None
    try:
        xs = [float(pt[0]) for pt in bbox]
        ys = [float(pt[1]) for pt in bbox]
    except (TypeError, ValueError, IndexError):
        return _OcrBox(
            text=text,
            confidence=conf,
            x_left=0.0,
            y_center=float(fallback_index * _FALLBACK_ROW_SPACING),
            height=_FALLBACK_BOX_HEIGHT,
        )
    y_min, y_max = min(ys), max(ys)
    return _OcrBox(
        text=text,
        confidence=conf,
        x_left=min(xs),
        y_center=(y_min + y_max) / 2.0,
        height=max(y_max - y_min, 1.0),
    )


def _group_into_rows(boxes: list[_OcrBox]) -> list[list[_OcrBox]]:
    """Cluster boxes (already sorted top to bottom) into rows of similar height."""
    rows: list[list[_OcrBox]] = []
    for box in boxes:
        if not rows:
            rows.append([box])
            continue
        current_row = rows[-1]
        row_y = sum(item.y_center for item in current_row) / len(current_row)
        row_h = max(sum(item.height for item in current_row) / len(current_row), box.height)
        if abs(box.y_center - row_y) <= _ROW_MERGE_TOLERANCE * row_h:
            current_row.append(box)
        else:
            rows.append([box])
    return rows


def _reconstruct_lines(
    raw_detections: Sequence[tuple[Any, str, float]],
    page_number: int,
) -> tuple[tuple[ExtractedLine, ...], float | None]:
    """Cluster EasyOCR bounding-box detections into reading-order visual lines.

    Returns the lines plus a page confidence that weights each fragment's
    confidence by its character count.
    """
    boxes: list[_OcrBox] = []
    for item in raw_detections:
        box = _box_from_detection(item, fallback_index=len(boxes))
        if box is not None:
            boxes.append(box)

    if not boxes:
        return (), None

    boxes.sort(key=lambda b: (b.y_center, b.x_left))

    lines: list[ExtractedLine] = []
    total_chars = 0
    weighted_conf_sum = 0.0

    for row in _group_into_rows(boxes):
        row.sort(key=lambda b: b.x_left)
        row_chars = sum(len(part.text) for part in row)
        row_weighted_sum = sum(part.confidence * len(part.text) for part in row)
        lines.append(
            ExtractedLine(
                page_number=page_number,
                text=" ".join(part.text for part in row),
                source="ocr",
                confidence=(
                    round(row_weighted_sum / row_chars, _CONFIDENCE_DECIMALS)
                    if row_chars > 0
                    else None
                ),
            )
        )
        total_chars += row_chars
        weighted_conf_sum += row_weighted_sum

    page_confidence = (
        round(weighted_conf_sum / total_chars, _CONFIDENCE_DECIMALS) if total_chars > 0 else None
    )
    return tuple(lines), page_confidence


class EasyOcrEngine:
    """Lazy-loading EasyOCR engine suitable for server workers and tests."""

    def __init__(  # noqa: PLR0913 - keyword-only options mirroring easyocr.Reader
        self,
        *,
        languages: Sequence[str] = ("en",),
        gpu: bool = False,
        model_storage_directory: str | None = None,
        download_enabled: bool = True,
        reader: Any | None = None,
        reader_factory: Callable[..., Any] | None = None,
    ) -> None:
        """Store reader options; the EasyOCR model itself is loaded on first use.

        ``reader`` injects a ready-made reader and ``reader_factory`` replaces
        ``easyocr.Reader``; both exist so tests can avoid loading real models.
        """
        self.languages = list(languages)
        self.gpu = gpu
        self.model_storage_directory = model_storage_directory
        self.download_enabled = download_enabled
        self._reader = reader
        self._reader_factory = reader_factory
        self._lock = threading.Lock()

    def _get_reader(self) -> Any:
        """Return the shared reader, creating it once under a lock."""
        if self._reader is not None:
            return self._reader
        with self._lock:
            if self._reader is not None:
                return self._reader
            factory = self._reader_factory
            if factory is None:
                # Imported lazily: easyocr pulls in torch and is slow to load.
                import easyocr

                factory = easyocr.Reader
            kwargs: dict[str, Any] = {
                "gpu": self.gpu,
                "download_enabled": self.download_enabled,
                "verbose": False,
            }
            if self.model_storage_directory:
                kwargs["model_storage_directory"] = self.model_storage_directory
            try:
                self._reader = factory(self.languages, **kwargs)
            except Exception as exc:  # noqa: BLE001 - model loading can fail in many ways
                raise ExtractionError(
                    "ocr_unavailable",
                    f"Failed to initialize EasyOCR reader: {exc}",
                ) from exc
            return self._reader

    def recognize_page(self, image_rgb: np.ndarray, page_number: int) -> PageExtraction:
        """Extract text lines and real confidence scores from a rasterized PDF page."""
        reader = self._get_reader()
        try:
            detections = reader.readtext(image_rgb, detail=1, paragraph=False)
        except ExtractionError:
            raise
        except Exception as exc:  # noqa: BLE001 - surface any OCR backend failure uniformly
            raise ExtractionError(
                "ocr_failed",
                f"EasyOCR failed on page {page_number}: {exc}",
            ) from exc

        lines, page_conf = _reconstruct_lines(detections or (), page_number)
        if not lines:
            return PageExtraction(
                page_number=page_number,
                text="",
                source="none",
                confidence=None,
                lines=(),
            )

        return PageExtraction(
            page_number=page_number,
            text="\n".join(line.text for line in lines),
            source="ocr",
            confidence=page_conf,
            lines=lines,
        )
