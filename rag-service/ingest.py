"""Allowlist-only SecureBank knowledge ingestion.

Dry-run: python rag-service/ingest.py --dry-run
Rebuild: python rag-service/ingest.py --rebuild

Dry-run and metadata counts use local whitespace-token estimates. No chunk text
is printed. Overlap is applied only when splitting a long heading topic, never
across headings (which would mix topics).
"""

from __future__ import annotations

import argparse
import os
import re
import sys
import time
from pathlib import Path
from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parent
load_dotenv(ROOT / ".env")
KNOWLEDGE_DIR = ROOT / "knowledge"


def first_environment_value(*names: str) -> str | None:
    for name in names:
        value = os.environ.get(name)
        if value and value.strip():
            return value.strip()
    return None


CHROMA_DIR = Path(first_environment_value(
    "CHROMA_PATH", "CHROMA_DB_PATH", "PERSIST_DIRECTORY", "CHROMA_DB_DIR"
) or "/data/chroma").expanduser().resolve()
EXPECTED_FILES = (
    "01-account-creation.md",
    "02-send-money-transfer.md",
    "03-add-money-funding-withdrawal.md",
    "04-cards.md",
    "05-bills-alerts-categories.md",
    "06-security-faq-demo-limits.md",
)
TOKEN_RE = re.compile(r"\S+")
HEADING_RE = re.compile(r"^(#{2,3})\s+(.+?)\s*#*\s*$")
CNIC_RE = re.compile(r"(?<!\d)(?:\d{13}|\d{5}[ -]?\d{7}[ -]?\d)(?!\d)")
CARD_RE = re.compile(r"(?<!\d)(?:\d{13,19}|\d{4}(?:[ -]\d{4}){2,4})(?!\d)")
EMAIL_RE = re.compile(r"(?i)(?<![\w.+-])[\w.+-]{1,64}@[\w-]+(?:\.[\w-]+)+")
PHONE_RE = re.compile(r"(?<!\w)(?:\+?92[ -]?3\d{2}|03\d{2})[ -]?\d{7}(?!\w)")
ACCOUNT_RE = re.compile(r"(?i)(?<![A-Z0-9])PK\d{2}(?:[ -]?[A-Z0-9]){12,22}(?![A-Z0-9])")
SECRET_RE = re.compile(
    r"(?i)(?:AIza[0-9A-Za-z_-]{20,}|sk-[A-Za-z0-9_-]{20,}|"
    r"gh[pousr]_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16})"
)
CHUNK_SIZE = 800
CHUNK_OVERLAP = 100
BATCH_SIZE = 10
COLLECTION_NAME = "securebank_knowledge"
EMBEDDING_MODEL = "gemini-embedding-001"


def validate_sources() -> list[Path]:
    """Validate the exact source allowlist and scan without printing matches."""
    if not KNOWLEDGE_DIR.is_dir():
        raise ValueError("knowledge directory is missing")
    actual_files = sorted(path.name for path in KNOWLEDGE_DIR.glob("*.md"))
    if actual_files != sorted(EXPECTED_FILES):
        raise ValueError("knowledge/ must contain exactly the six allowlisted Markdown files")

    paths: list[Path] = []
    for filename in EXPECTED_FILES:
        path = KNOWLEDGE_DIR / filename
        if path.is_symlink() or not path.resolve().is_relative_to(KNOWLEDGE_DIR.resolve()):
            raise ValueError("knowledge source escaped the allowlisted directory")
        content = path.read_text(encoding="utf-8")
        if any(pattern.search(content) for pattern in (CNIC_RE, CARD_RE, EMAIL_RE, PHONE_RE, ACCOUNT_RE, SECRET_RE)):
            raise ValueError(f"sensitive-pattern guard rejected {filename}; matching text was not printed")
        paths.append(path)
    return paths


def split_sections(text: str) -> list[tuple[str, str]]:
    """Split on level-2/3 Markdown headings and preserve each topic boundary."""
    sections: list[tuple[str, list[str]]] = []
    current_heading: str | None = None
    current_lines: list[str] = []
    for line in text.splitlines():
        match = HEADING_RE.match(line)
        if match:
            if current_heading is not None:
                sections.append((current_heading, current_lines))
            current_heading = match.group(2)
            current_lines = []
        elif current_heading is not None:
            current_lines.append(line)
    if current_heading is not None:
        sections.append((current_heading, current_lines))
    return [(heading, "\n".join(lines).strip()) for heading, lines in sections]


def split_topic(text: str, limit: int = CHUNK_SIZE, overlap: int = CHUNK_OVERLAP) -> list[list[str]]:
    """Chunk within one heading; a 100-token overlap never crosses a topic."""
    tokens = TOKEN_RE.findall(text)
    if not tokens:
        return [[]]
    if len(tokens) <= limit:
        return [tokens]
    chunks: list[list[str]] = []
    start = 0
    step = limit - overlap
    while start < len(tokens):
        end = min(start + limit, len(tokens))
        chunks.append(tokens[start:end])
        if end == len(tokens):
            break
        start += step
    return chunks


def build_chunks(paths: list[Path]) -> list[dict[str, object]]:
    chunks: list[dict[str, object]] = []
    for path in paths:
        chunk_index = 0
        for heading, topic_text in split_sections(path.read_text(encoding="utf-8")):
            for part in split_topic(topic_text):
                chunk_index += 1
                chunks.append({
                    "id": f"{path.stem}:{chunk_index}",
                    "text": " ".join(part),
                    "source_file": path.name,
                    "heading": heading,
                    "chunk_index": chunk_index,
                    "token_count": len(part),
                })
    return chunks


def print_table(chunks: list[dict[str, object]]) -> None:
    print("| File name | Heading | Chunk number | Token count |")
    print("|---|---|---:|---:|")
    for chunk in chunks:
        print(
            f"| {chunk['source_file']} | {chunk['heading']} | "
            f"{chunk['chunk_index']} | {chunk['token_count']} |"
        )
    total = len(chunks)
    status = "PASS" if 30 <= total <= 45 else ("FAIL" if total > 60 else "REVIEW")
    print(f"| **TOTAL / STATUS** | Offline whitespace-token estimate | **{total}: {status}** | — |")


def rebuild(chunks: list[dict[str, object]]) -> None:
    api_key = os.environ.get("GEMINI_API_KEY")
    if not api_key:
        raise RuntimeError("GEMINI_API_KEY is not set; no network or Chroma operation was attempted")
    try:
        from google import genai
        from google.genai import types
        import chromadb
    except ImportError:
        raise RuntimeError("google-genai and chromadb must be installed before --rebuild") from None

    client = genai.Client(api_key=api_key)
    embeddings: list[list[float]] = []
    for start in range(0, len(chunks), BATCH_SIZE):
        batch = chunks[start : start + BATCH_SIZE]
        for attempt in range(5):
            try:
                response = client.models.embed_content(
                    model=EMBEDDING_MODEL,
                    contents=[str(chunk["text"]) for chunk in batch],
                    config=types.EmbedContentConfig(
                        task_type="RETRIEVAL_DOCUMENT",
                        output_dimensionality=768,
                    ),
                )
                batch_embeddings = [list(item.values) for item in response.embeddings or []]
                if len(batch_embeddings) != len(batch) or any(len(item) != 768 for item in batch_embeddings):
                    raise RuntimeError("embedding response had unexpected count or dimension")
                embeddings.extend(batch_embeddings)
                break
            except Exception as exc:
                status_code = getattr(exc, "status_code", getattr(exc, "code", None))
                if status_code == 429 and attempt < 4:
                    time.sleep(min(2**attempt, 16))
                    continue
                raise RuntimeError(f"embedding batch failed ({type(exc).__name__}); response text suppressed") from None

    # Touch Chroma only after every allowlisted source passed scanning and all
    # embedding batches succeeded. No user-specific metadata is written.
    store = chromadb.PersistentClient(path=str(CHROMA_DIR))
    existing = {collection.name for collection in store.list_collections()}
    if COLLECTION_NAME in existing:
        store.delete_collection(COLLECTION_NAME)
    collection = store.create_collection(
        name=COLLECTION_NAME,
        metadata={"description": "Sanitized public SecureBank procedural knowledge only"},
    )
    collection.add(
        ids=[str(chunk["id"]) for chunk in chunks],
        documents=[str(chunk["text"]) for chunk in chunks],
        embeddings=embeddings,
        metadatas=[{
            "source_file": str(chunk["source_file"]),
            "heading": str(chunk["heading"]),
            "chunk_index": int(chunk["chunk_index"]),
        } for chunk in chunks],
    )
    print(f"Ingest complete: {collection.count()} sanitized chunks in {COLLECTION_NAME}.")


def main() -> int:
    parser = argparse.ArgumentParser(description="Allowlist-only knowledge dry-run or rebuild.")
    actions = parser.add_mutually_exclusive_group(required=True)
    actions.add_argument("--dry-run", action="store_true", help="print chunk metadata only")
    actions.add_argument("--rebuild", action="store_true", help="embed sanitized knowledge and rebuild Chroma")
    args = parser.parse_args()
    try:
        paths = validate_sources()
        chunks = build_chunks(paths)
    except (OSError, UnicodeError, ValueError) as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 2

    if len(chunks) > 60:
        print("ERROR: chunk guard stopped operation because total exceeds 60", file=sys.stderr)
        return 2
    if args.dry_run:
        print_table(chunks)
        return 0
    try:
        rebuild(chunks)
    except RuntimeError as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
