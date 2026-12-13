"""Minimal, per-request state for knowledge-only RAG; never persisted."""

from typing import TypedDict


class RagState(TypedDict, total=False):
    question: str
    chunks: list[str]
    sources: list[str]
    answer: str
    is_relevant: bool
    refusal_reason: str
    answer_language: str
    intent: str
