"""EasyOCR adapter with visual line reconstruction and genuine confidence scoring."""

from __future__ import annotations

import threading
from dataclasses import dataclass
from typing import Any, Callable, Protocol, Sequence

import numpy as np

from app.extraction.types import ExtractedLine, ExtractionError, PageExtraction


class OcrEngineProtocol(Protocol):
    """Minimal contract for page-level optical character recognition."""

    def recognize_page(self, image_rgb: np.ndarray, page_number: int) -> PageExtraction:
        """Run OCR on a single RGB image array and return structured text & confidence."""


@dataclass(frozen=True)
class _OcrBox:
    text: str
    confidence: float
    x_left: float
    y_center: float
    height: float


def _clamp_confidence(raw: Any) -> float | None:
    try:
        value = float(raw)
    except (TypeError, ValueError):
        return None
    if value < 0.0:
        return 0.0
    if value > 1.0:
        return 1.0
    return value


def _reconstruct_lines(
    raw_detections: Sequence[tuple[Any, str, float]],
    page_number: int,
) -> tuple[tuple[ExtractedLine, ...], float | None]:
    """Cluster EasyOCR bounding-box detections into reading-order visual lines."""
    boxes: list[_OcrBox] = []
    for item in raw_detections:
        if not isinstance(item, (list, tuple)) or len(item) < 3:
            continue
        bbox, raw_text, raw_conf = item[0], item[1], item[2]
        text = str(raw_text).strip() if raw_text is not None else ""
        if not text:
            continue
        conf = _clamp_confidence(raw_conf)
        if conf is None:
            continue
        try:
            xs = [float(pt[0]) for pt in bbox]
            ys = [float(pt[1]) for pt in bbox]
        except (TypeError, ValueError, IndexError):
            boxes.append(_OcrBox(text=text, confidence=conf, x_left=0.0, y_center=float(len(boxes) * 20), height=16.0))
            continue
        y_min, y_max = min(ys), max(ys)
        boxes.append(
            _OcrBox(
                text=text,
                confidence=conf,
                x_left=min(xs),
                y_center=(y_min + y_max) / 2.0,
                height=max(y_max - y_min, 1.0),
            )
        )

    if not boxes:
        return (), None

    boxes.sort(key=lambda b: (b.y_center, b.x_left))

    rows: list[list[_OcrBox]] = []
    for box in boxes:
        if not rows:
            rows.append([box])
            continue
        current_row = rows[-1]
        row_y = sum(item.y_center for item in current_row) / len(current_row)
        row_h = max(sum(item.height for item in current_row) / len(current_row), box.height)
        if abs(box.y_center - row_y) <= 0.55 * row_h:
            current_row.append(box)
        else:
            rows.append([box])

    lines: list[ExtractedLine] = []
    total_chars = 0
    weighted_conf_sum = 0.0

    for row in rows:
        row.sort(key=lambda b: b.x_left)
        line_text = " ".join(part.text for part in row)
        row_chars = sum(len(part.text) for part in row)
        row_weighted_sum = sum(part.confidence * len(part.text) for part in row)
        line_conf = round(row_weighted_sum / row_chars, 4) if row_chars > 0 else None
        lines.append(
            ExtractedLine(
                page_number=page_number,
                text=line_text,
                source="ocr",
                confidence=line_conf,
            )
        )
        total_chars += row_chars
        weighted_conf_sum += row_weighted_sum

    page_confidence = round(weighted_conf_sum / total_chars, 4) if total_chars > 0 else None
    return tuple(lines), page_confidence


class EasyOcrEngine:
    """Lazy-loading EasyOCR engine suitable for server workers and tests."""

    def __init__(
        self,
        *,
        languages: Sequence[str] = ("en",),
        gpu: bool = False,
        model_storage_directory: str | None = None,
        download_enabled: bool = True,
        reader: Any | None = None,
        reader_factory: Callable[..., Any] | None = None,
    ) -> None:
        self.languages = list(languages)
        self.gpu = gpu
        self.model_storage_directory = model_storage_directory
        self.download_enabled = download_enabled
        self._reader = reader
        self._reader_factory = reader_factory
        self._lock = threading.Lock()

    def _get_reader(self) -> Any:
        if self._reader is not None:
            return self._reader
        with self._lock:
            if self._reader is not None:
                return self._reader
            factory = self._reader_factory
            if factory is None:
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
            except Exception as exc:  # noqa: BLE001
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
        except Exception as exc:  # noqa: BLE001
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
