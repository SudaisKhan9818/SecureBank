"""Safe no-context, privacy, and invalid-query responses."""

from nodes.settings import NO_ANSWER, fallback_response, privacy_response
from state import RagState


def fallback_node(state: RagState) -> dict:
    if state.get("refusal_reason") == "privacy":
        return {"answer": privacy_response(state.get("answer_language", "en")), "sources": []}
    return {"answer": fallback_response(state.get("answer_language", "en")), "sources": []}
