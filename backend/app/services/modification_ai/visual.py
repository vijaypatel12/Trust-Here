"""Visual page rendering, perceptual hashing, and differing region detection."""

from __future__ import annotations

from pathlib import Path
from typing import Any

import numpy as np
from PIL import Image

try:
    from pdf2image import convert_from_path
except ImportError:  # pragma: no cover
    convert_from_path = None

try:
    import pymupdf
except ImportError:  # pragma: no cover
    pymupdf = None

_RENDER_DPI = 120
_SIMILARITY_DECIMALS = 4
# Pages are normalised to this (width, height) before region comparison.
_REGION_COMPARE_SIZE = (400, 560)
# Mean absolute grayscale difference (0-255) above which a grid cell counts as changed.
_REGION_DIFF_THRESHOLD = 4.0


def _render_pages(path: Path) -> list[Image.Image]:
    """Rasterize every page, preferring pdf2image and falling back to PyMuPDF."""
    if convert_from_path is not None:
        try:
            return convert_from_path(str(path), dpi=_RENDER_DPI)
        except Exception:  # noqa: BLE001 - Poppler missing or failing: try PyMuPDF below
            pass
    if pymupdf is not None:
        doc = pymupdf.open(str(path))
        try:
            images: list[Image.Image] = []
            for page in doc:
                pix = page.get_pixmap(dpi=_RENDER_DPI, alpha=False)
                images.append(Image.frombytes("RGB", [pix.width, pix.height], pix.samples))
            return images
        finally:
            doc.close()
    return []


def _ahash_bits(img: Image.Image, hash_size: int = 8) -> np.ndarray:
    """Return the average-hash bits: which downscaled pixels are at least the mean."""
    gray = img.convert("L").resize((hash_size, hash_size), Image.Resampling.LANCZOS)
    arr = np.asarray(gray, dtype=np.float32)
    mean = float(arr.mean())
    return (arr >= mean).flatten()


def _differing_regions(
    img_a: Image.Image, img_b: Image.Image, grid: int = 4
) -> list[dict[str, int]]:
    """Return the ``grid`` x ``grid`` cells whose content differs between two pages."""
    size = _REGION_COMPARE_SIZE
    a = np.asarray(img_a.convert("L").resize(size), dtype=np.int16)
    b = np.asarray(img_b.convert("L").resize(size), dtype=np.int16)
    diff = np.abs(a - b)
    h, w = size[1] // grid, size[0] // grid
    regions: list[dict[str, int]] = []
    for r in range(grid):
        for c in range(grid):
            patch = diff[r * h : (r + 1) * h, c * w : (c + 1) * w]
            if float(patch.mean()) > _REGION_DIFF_THRESHOLD:
                regions.append({"row": r, "col": c})
    return regions


def compare_visuals(original_path: str | Path, uploaded_path: str | Path) -> dict[str, Any]:
    """Compare rendered PDF pages via perceptual hash and grid region diffs."""
    try:
        orig_imgs = _render_pages(Path(original_path))
        up_imgs = _render_pages(Path(uploaded_path))
    except Exception as exc:  # noqa: BLE001 - rendering must never break the comparison
        return {"overall_similarity": None, "pages": [], "error": str(exc)}

    if not orig_imgs or not up_imgs:
        return {"overall_similarity": None, "pages": []}

    page_results: list[dict[str, Any]] = []
    sims: list[float] = []
    for idx in range(min(len(orig_imgs), len(up_imgs))):
        h1 = _ahash_bits(orig_imgs[idx])
        h2 = _ahash_bits(up_imgs[idx])
        similarity = round(float(np.mean(h1 == h2)), _SIMILARITY_DECIMALS)
        regions = _differing_regions(orig_imgs[idx], up_imgs[idx])
        sims.append(similarity)
        page_results.append(
            {
                "page": idx + 1,
                "similarity": similarity,
                "differing_regions": regions,
            }
        )

    overall = round(sum(sims) / len(sims), _SIMILARITY_DECIMALS) if sims else None
    return {
        "overall_similarity": overall,
        "page_count_mismatch": len(orig_imgs) != len(up_imgs),
        "pages": page_results,
    }
