"""OpenCV preprocessing for scanned PDF page images."""

from __future__ import annotations

import cv2
import numpy as np
from PIL import Image

# Pixels darker than this (0-255 grayscale) are treated as ink when estimating skew.
_FOREGROUND_MAX_GRAY = 200
# Skew is only estimated when the page has more than this many ink pixels.
_MIN_FOREGROUND_PIXELS = 20
# ``cv2.minAreaRect`` reports angles in [-90, 0); below this they wrap to the other axis.
_MIN_AREA_RECT_WRAP_ANGLE = -45
# Rotate only for a real but plausible skew: tiny angles are noise, and large
# ones usually mean the estimate latched onto something other than text lines.
_MIN_DESKEW_DEGREES = 0.5
_MAX_DESKEW_DEGREES = 15.0

_DENOISE_STRENGTH = 10
_DENOISE_TEMPLATE_WINDOW = 7
_DENOISE_SEARCH_WINDOW = 21
_THRESHOLD_MAX_VALUE = 255
_THRESHOLD_BLOCK_SIZE = 31
_THRESHOLD_OFFSET = 11


def _deskew(gray: np.ndarray) -> np.ndarray:
    """Rotate the page upright using the minimum-area box around its ink pixels."""
    coords = np.column_stack(np.where(gray < _FOREGROUND_MAX_GRAY))
    if len(coords) <= _MIN_FOREGROUND_PIXELS:
        return gray

    angle = cv2.minAreaRect(coords)[-1]
    angle = -(90 + angle) if angle < _MIN_AREA_RECT_WRAP_ANGLE else -angle
    if not _MIN_DESKEW_DEGREES < abs(angle) < _MAX_DESKEW_DEGREES:
        return gray

    height, width = gray.shape[:2]
    rotation = cv2.getRotationMatrix2D((width // 2, height // 2), angle, 1.0)
    return cv2.warpAffine(
        gray,
        rotation,
        (width, height),
        flags=cv2.INTER_CUBIC,
        borderMode=cv2.BORDER_REPLICATE,
    )


def preprocess_page_image(pil_image: Image.Image) -> np.ndarray:
    """Convert PIL image to grayscale, denoise, deskew, and adaptive-threshold."""
    rgb = np.asarray(pil_image.convert("RGB"), dtype=np.uint8)
    gray = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY)

    denoised = cv2.fastNlMeansDenoising(
        gray,
        None,
        h=_DENOISE_STRENGTH,
        templateWindowSize=_DENOISE_TEMPLATE_WINDOW,
        searchWindowSize=_DENOISE_SEARCH_WINDOW,
    )

    return cv2.adaptiveThreshold(
        _deskew(denoised),
        _THRESHOLD_MAX_VALUE,
        cv2.ADAPTIVE_THRESH_GAUSSIAN_C,
        cv2.THRESH_BINARY,
        _THRESHOLD_BLOCK_SIZE,
        _THRESHOLD_OFFSET,
    )
