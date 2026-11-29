"""Offer letter modification detection service."""

from app.services.modification_ai.comparator import compare_documents

__all__ = ["compare_documents"]
