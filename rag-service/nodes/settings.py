"""RAG-only configuration and lazy clients. No banking API/DB configuration."""

import os
from pathlib import Path
from typing import Any

import chromadb
from dotenv import load_dotenv
from fastapi import HTTPException
from google import genai


BASE_DIR = Path(__file__).resolve().parents[1]
CHROMA_DIR = Path(os.environ.get("CHROMA_DB_DIR", str(BASE_DIR / "chroma_db"))).expanduser().resolve()
COLLECTION_NAME = "securebank_knowledge"
EMBEDDING_MODEL = "gemini-embedding-001"
GENERATION_MODEL = "gemini-3.5-flash-lite"
MAX_RETRIEVAL_DISTANCE = 0.28
RAG_SERVICE_TOKEN = os.environ.get("RAG_SERVICE_TOKEN", "")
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

load_dotenv(BASE_DIR / ".env")

_client: genai.Client | None = None
_collection: Any | None = None


def get_gemini_client() -> genai.Client:
    global _client
    api_key = os.environ.get("GEMINI_API_KEY")
    if not api_key:
        raise HTTPException(status_code=503, detail="Help assistant is temporarily unavailable")
    if _client is None:
        _client = genai.Client(api_key=api_key)
    return _client


def get_knowledge_collection() -> Any:
    global _collection
    if _collection is None:
        try:
            local_store = chromadb.PersistentClient(path=str(CHROMA_DIR))
            _collection = local_store.get_collection(COLLECTION_NAME)
        except Exception:
            raise HTTPException(status_code=503, detail="Approved help knowledge is unavailable") from None
    return _collection
