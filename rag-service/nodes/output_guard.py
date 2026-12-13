"""Final output privacy guard and response/source shaping."""

from nodes.settings import NO_ANSWER, fallback_response, privacy_response
from nodes.validate import ACCOUNT_RE, CARD_RE, CNIC_RE, EMAIL_RE, PHONE_RE, SECRET_RE
from state import RagState


def output_guard_node(state: RagState) -> dict:
    answer = state.get("answer", "").strip()
    language = state.get("answer_language", "en")
    if any(pattern.search(answer) for pattern in (CNIC_RE, CARD_RE, EMAIL_RE, PHONE_RE, ACCOUNT_RE, SECRET_RE)):
        return {"answer": privacy_response(language), "sources": []}
    if not answer or answer.strip().strip(". !\n") == NO_ANSWER:
        return {"answer": fallback_response(language), "sources": []}
    return {"answer": answer, "sources": state.get("sources", [])[:3]}
