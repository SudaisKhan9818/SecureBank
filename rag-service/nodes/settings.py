"""RAG-only configuration and lazy clients. No banking API/DB configuration."""

import os
import logging
from pathlib import Path
from typing import Any

import chromadb
from dotenv import load_dotenv
from fastapi import HTTPException
from google import genai


BASE_DIR = Path(__file__).resolve().parents[1]
load_dotenv(BASE_DIR / ".env")


def first_environment_value(*names: str) -> str | None:
    """Return the first non-empty environment value in explicit priority order."""
    for name in names:
        value = os.environ.get(name)
        if value and value.strip():
            return value.strip()
    return None


# SnapDeploy and other hosts differ in environment-variable naming conventions.
# Resolve deployment names before legacy/local names, in one place.
CHROMA_PATH_VALUE = first_environment_value(
    "CHROMA_PATH",
    "CHROMA_DB_PATH",
    "PERSIST_DIRECTORY",
    "CHROMA_DB_DIR",
) or "/data/chroma"
CHROMA_DIR = Path(CHROMA_PATH_VALUE).expanduser()
if not CHROMA_DIR.is_absolute():
    CHROMA_DIR = (BASE_DIR / CHROMA_DIR).resolve()

GEMINI_API_KEY = first_environment_value("GEMINI_API_KEY", "GEMINI_KEY", "EMBEDDING_API_KEY")
RAG_SERVICE_TOKEN = first_environment_value("RAG_SERVICE_TOKEN") or ""
logger = logging.getLogger("securepay.rag.config")
try:
    os.makedirs(CHROMA_DIR, exist_ok=True)
except OSError as exc:
    logger.warning("Chroma storage directory is not currently writable (%s); RAG retrieval will use fallback.", type(exc).__name__)

if not GEMINI_API_KEY:
    logger.warning("Gemini API key missing, RAG will return fallback responses until GEMINI_API_KEY is configured.")

COLLECTION_NAME = "securebank_knowledge"
EMBEDDING_MODEL = "gemini-embedding-001"
GENERATION_MODEL = "gemini-3.5-flash-lite"
MAX_RETRIEVAL_DISTANCE = 0.28
NO_ANSWER = "__NO_SUPPORTED_ANSWER__"

FALLBACK_RESPONSES = {
    "en": "I'm sorry, but I couldn't find that in SecurePay's approved help information. I can help with account setup, cards, transfers, deposits and withdrawals, bills, and app security.",
    "roman_urdu": "Maazrat, mujhe is sawal ka jawab SecurePay ki approved help information mein nahi mila. Main account setup, cards, transfers, deposits/withdrawals, bills aur app security ke bare mein madad kar sakta hoon.",
    "urdu": "معذرت، مجھے اس سوال کا جواب SecurePay کی منظور شدہ رہنمائی میں نہیں ملا۔ میں اکاؤنٹ بنانے، کارڈز، ٹرانسفرز، رقم جمع یا نکالنے، بلز اور ایپ سیکیورٹی کے بارے میں مدد کر سکتا ہوں۔",
}
PRIVACY_RESPONSES = {
    "en": "For your security, I can't look up or share personal account information. Please check the relevant page in your signed-in app. I can still help with general how-to questions.",
    "roman_urdu": "Aapki security ke liye main personal account details check ya share nahi kar sakta. Apni signed-in app ke relevant page par dekhein. Main general tareeqon mein madad kar sakta hoon.",
    "urdu": "آپ کی سیکیورٹی کے لیے میں ذاتی اکاؤنٹ کی معلومات تلاش یا شیئر نہیں کر سکتا۔ براہِ کرم سائن اِن ایپ میں متعلقہ صفحہ دیکھیں۔ میں عمومی طریقۂ کار میں مدد کر سکتا ہوں۔",
}


def fallback_response(language: str) -> str:
    return FALLBACK_RESPONSES.get(language, FALLBACK_RESPONSES["en"])


def privacy_response(language: str) -> str:
    return PRIVACY_RESPONSES.get(language, PRIVACY_RESPONSES["en"])

_client: genai.Client | None = None
_collection: Any | None = None


def get_gemini_client() -> genai.Client | None:
    global _client
    if not GEMINI_API_KEY:
        return None
    if _client is None:
        _client = genai.Client(api_key=GEMINI_API_KEY)
    return _client


def get_knowledge_collection() -> Any:
    global _collection
    if _collection is None:
        try:
            local_store = chromadb.PersistentClient(path=str(CHROMA_DIR))
            _collection = local_store.get_collection(COLLECTION_NAME)
        except Exception as exc:
            logger.warning("Approved Chroma knowledge is unavailable (%s); requests will use fallback.", type(exc).__name__)
            raise HTTPException(status_code=503, detail="Approved help knowledge is temporarily unavailable") from None
    return _collection
