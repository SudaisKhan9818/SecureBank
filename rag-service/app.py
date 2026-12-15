"""HTTP boundary for a stateless, knowledge-only LangGraph RAG assistant."""

from __future__ import annotations

import logging
import os
import threading
import time
import hmac
from collections import defaultdict, deque

from fastapi import FastAPI, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field

from graph import rag_graph
from nodes.settings import CHROMA_DIR, RAG_SERVICE_TOKEN, fallback_response


app = FastAPI(title="SecurePay Knowledge Assistant", version="1.0.0")
_request_times: dict[str, deque[float]] = defaultdict(deque)
_rate_lock = threading.Lock()
logger = logging.getLogger("securepay.rag")


class AskRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    question: str = Field(min_length=2, max_length=500)


def _rate_limit(request: Request) -> None:
    remote_ip = request.client.host if request.client else "unknown"
    now = time.monotonic()
    with _rate_lock:
        timestamps = _request_times[remote_ip]
        while timestamps and now - timestamps[0] >= 60:
            timestamps.popleft()
        if len(timestamps) >= 10:
            raise HTTPException(status_code=429, detail="Too many requests; try again shortly")
        timestamps.append(now)


def _authorize_rag_request(request: Request) -> None:
    authorization = request.headers.get("authorization", "")
    supplied_token = authorization[7:].strip() if authorization.lower().startswith("bearer ") else ""
    if RAG_SERVICE_TOKEN:
        if not supplied_token or not hmac.compare_digest(supplied_token, RAG_SERVICE_TOKEN):
            raise HTTPException(status_code=401, detail="Unauthorized")
        return

    # Without a shared token, only permit a loopback-only local development setup.
    remote_host = request.client.host if request.client else ""
    if remote_host not in {"127.0.0.1", "::1", "localhost", "testclient"}:
        raise HTTPException(status_code=503, detail="RAG service authentication is not configured")


@app.get("/health")
def health() -> dict[str, str]:
    # Health indicates the HTTP process is alive. It deliberately does not
    # require Gemini credentials or a populated Chroma collection.
    return {"status": "ok"}


@app.post("/ask")
def ask(payload: AskRequest, request: Request) -> dict[str, object]:
    _authorize_rag_request(request)
    _rate_limit(request)
    question = payload.question.strip()
    if len(question) < 2:
        raise HTTPException(status_code=422, detail="Question must contain at least 2 characters")

    try:
        # No user/session/account fields are accepted or passed to the graph.
        result = rag_graph.invoke({"question": question})
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(status_code=503, detail="Help assistant is temporarily unavailable") from None

    answer = result.get("answer")
    sources = result.get("sources", [])
    return {
        "answer": answer if isinstance(answer, str) and answer else fallback_response("en"),
        "sources": sources if isinstance(sources, list) else [],
    }


if __name__ == "__main__":
    import uvicorn

    port = int(os.environ.get("PORT", "10000"))
    logger.info("Starting SecurePay RAG service on 0.0.0.0:%s with Chroma path %s", port, CHROMA_DIR)
    uvicorn.run(app, host="0.0.0.0", port=port)
