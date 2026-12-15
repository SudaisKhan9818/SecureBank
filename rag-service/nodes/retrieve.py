"""Read only from the single approved local Chroma collection."""

import re
from difflib import get_close_matches

from fastapi import HTTPException
from google.genai import types

from nodes.settings import EMBEDDING_MODEL, MAX_RETRIEVAL_DISTANCE, get_gemini_client, get_knowledge_collection
from nodes.validate import ACCOUNT_RE, CARD_RE, CNIC_RE, EMAIL_RE, PHONE_RE, SECRET_RE
from state import RagState

TOKEN_RE = re.compile(r"[A-Za-z]+(?:'[A-Za-z]+)?")
KNOWLEDGE_TERMS = {
    "account", "cancellation", "cancel", "creation", "register", "registration", "login", "logout",
    "password", "security", "transfer", "send", "deposit", "funding", "withdrawal", "withdraw",
    "card", "freeze", "unfreeze", "close", "payment", "bill", "reminder", "alert", "category",
    "analytics", "statement", "transaction", "limit", "demo", "privacy", "cnic", "identity",
    "support", "procedure", "status", "pending", "branch", "bank", "profile", "csrf",
}


def correct_known_typos(question: str) -> str:
    """Correct only high-confidence typos against a small approved-topic vocabulary."""
    def replace(match: re.Match[str]) -> str:
        word = match.group(0)
        lower = word.lower()
        if len(lower) < 4 or lower not in KNOWLEDGE_TERMS:
            best = get_close_matches(lower, KNOWLEDGE_TERMS, n=1, cutoff=0.74)
            if not best:
                return word
            corrected = best[0]
            return corrected.capitalize() if word[:1].isupper() else corrected
        return word

    return TOKEN_RE.sub(replace, question)


def retrieve_node(state: RagState) -> dict:
    try:
        client = get_gemini_client()
        if client is None:
            return {"chunks": [], "sources": [], "is_relevant": False}
        embedded = client.models.embed_content(
            model=EMBEDDING_MODEL,
            contents=correct_known_typos(state["question"]),
            config=types.EmbedContentConfig(task_type="RETRIEVAL_QUERY", output_dimensionality=768),
        )
        vectors = embedded.embeddings or []
        if not vectors:
            raise RuntimeError("empty query embedding")

        matches = get_knowledge_collection().query(
            query_embeddings=[list(vectors[0].values)],
            n_results=3,
            include=["documents", "metadatas", "distances"],
        )
        documents = (matches.get("documents") or [[]])[0]
        metadata = (matches.get("metadatas") or [[]])[0]
        distances = (matches.get("distances") or [[]])[0]
        chunks: list[str] = []
        sources: list[str] = []
        for document, item, distance in zip(documents, metadata, distances):
            if not isinstance(distance, (int, float)) or distance > MAX_RETRIEVAL_DISTANCE:
                continue
            heading = str(item.get("heading", "")).strip()
            source_file = str(item.get("source_file", "")).strip()
            if not document or not heading or source_file not in {
                "01-account-creation.md",
                "02-send-money-transfer.md",
                "03-add-money-funding-withdrawal.md",
                "04-cards.md",
                "05-bills-alerts-categories.md",
                "06-security-faq-demo-limits.md",
            }:
                continue
            document_text = str(document)
            if any(pattern.search(document_text) for pattern in (CNIC_RE, CARD_RE, EMAIL_RE, PHONE_RE, ACCOUNT_RE, SECRET_RE)):
                return {"chunks": [], "sources": [], "is_relevant": False, "refusal_reason": "privacy"}
            chunks.append(document_text)
            label = f"{source_file} - {heading}"
            if label not in sources:
                sources.append(label)
        return {"chunks": chunks, "sources": sources, "is_relevant": bool(chunks)}
    except HTTPException:
        # Missing/unavailable vector knowledge must not crash the service or leak
        # provider details; the graph's relevance edge will choose its fallback.
        return {"chunks": [], "sources": [], "is_relevant": False}
    except Exception:
        # Suppress provider, prompt, retrieved-text, and credential details.
        raise HTTPException(status_code=503, detail="Help assistant is temporarily unavailable") from None
