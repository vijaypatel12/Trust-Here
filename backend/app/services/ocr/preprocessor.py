"""OpenCV preprocessing for scanned PDF page images."""

from __future__ import annotations

import cv2
import numpy as np
from PIL import Image


def preprocess_page_image(pil_image: Image.Image) -> np.ndarray:
    """Convert PIL image to grayscale, denoise, deskew, and adaptive-threshold."""
    rgb = np.asarray(pil_image.convert("RGB"), dtype=np.uint8)
    gray = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY)

    # Denoise
    denoised = cv2.fastNlMeansDenoising(gray, None, h=10, templateWindowSize=7, searchWindowSize=21)

    # Deskew using minimum-area bounding box of foreground pixels
    coords = np.column_stack(np.where(denoised < 200))
    if len(coords) > 20:
        angle = cv2.minAreaRect(coords)[-1]
        if angle < -45:
            angle = -(90 + angle)
        else:
            angle = -angle
        if 0.5 < abs(angle) < 15.0:
            h, w = denoised.shape[:2]
            center = (w // 2, h // 2)
            rot_mat = cv2.getRotationMatrix2D(center, angle, 1.0)
            denoised = cv2.warpAffine(
                denoised,
                rot_mat,
                (w, h),
                flags=cv2.INTER_CUBIC,
                borderMode=cv2.BORDER_REPLICATE,
            )

    # Adaptive threshold
    thresh = cv2.adaptiveThreshold(
        denoised,
        255,
        cv2.ADAPTIVE_THRESH_GAUSSIAN_C,
        cv2.THRESH_BINARY,
        31,
        11,
    )
    return thresh
