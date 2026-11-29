"""Document modification detection comparator (signals only, never a verdict)."""

from __future__ import annotations

import difflib
from pathlib import Path
from typing import Any

from app.services.modification_ai.extractor import extract_document
from app.services.modification_ai.visual import compare_visuals

COMPARISON_DISCLAIMER = (
    "Modification signals are analytical indicators only and never prove "
    "that a document is fake or forged."
)


def compare_documents(
    original_path: str | Path,
    uploaded_path: str | Path,
) -> dict[str, Any]:
    """Compare an original and uploaded offer PDF across text, fields, visuals, and layout."""
    orig = extract_document(original_path)
    up = extract_document(uploaded_path)

    if orig.error or up.error:
        return {
            "status": "error",
            "errors": {
                "original": orig.error,
                "uploaded": up.error,
            },
            "text_changes": [],
            "field_changes": [],
            "visual_similarity": {"overall_similarity": None, "pages": []},
            "signals": [],
            "disclaimer": COMPARISON_DISCLAIMER,
        }

    # Text diff (changed paragraphs)
    matcher = difflib.SequenceMatcher(None, orig.paragraphs, up.paragraphs)
    text_changes: list[dict[str, Any]] = []
    for tag, i1, i2, j1, j2 in matcher.get_opcodes():
        if tag == "equal":
            continue
        text_changes.append(
            {
                "change_type": tag,
                "original_paragraphs": orig.paragraphs[i1:i2],
                "uploaded_paragraphs": up.paragraphs[j1:j2],
            }
        )

    # Field changes with confidence values
    all_keys = sorted(set(orig.fields) | set(up.fields))
    field_changes: list[dict[str, Any]] = []
    for key in all_keys:
        o_entry = orig.fields.get(key)
        u_entry = up.fields.get(key)
        o_val = o_entry["value"] if o_entry else None
        u_val = u_entry["value"] if u_entry else None
        if o_val != u_val:
            field_changes.append(
                {
                    "field": key,
                    "original": o_val,
                    "uploaded": u_val,
                    "original_confidence": o_entry["confidence"] if o_entry else None,
                    "uploaded_confidence": u_entry["confidence"] if u_entry else None,
                }
            )

    visual_similarity = compare_visuals(original_path, uploaded_path)

    signals: list[dict[str, Any]] = []
    if text_changes:
        signals.append(
            {
                "type": "text_difference",
                "detail": f"Detected {len(text_changes)} changed text block(s).",
            }
        )
    if field_changes:
        signals.append(
            {
                "type": "field_difference",
                "detail": f"Detected differences in fields: {', '.join(fc['field'] for fc in field_changes)}.",
            }
        )
    overall_vis = visual_similarity.get("overall_similarity")
    if overall_vis is not None and overall_vis < 0.98:
        signals.append(
            {
                "type": "visual_difference",
                "detail": f"Perceptual visual similarity is {overall_vis:.2%}.",
            }
        )
    signals.extend(up.layout_signals)

    return {
        "status": "completed",
        "original_source": orig.source,
        "uploaded_source": up.source,
        "text_changes": text_changes,
        "field_changes": field_changes,
        "visual_similarity": visual_similarity,
        "signals": signals,
        "disclaimer": COMPARISON_DISCLAIMER,
    }
