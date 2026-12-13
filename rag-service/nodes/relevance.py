"""Relevance gate: no LLM call when retrieval is empty or too weak."""

from state import RagState


def relevance_node(state: RagState) -> dict:
    return {"is_relevant": bool(state.get("chunks"))}


def route_after_relevance(state: RagState) -> str:
    return "generate" if state.get("is_relevant") else "fallback"
