"""Deterministic, pre-network privacy and prompt-injection checks."""

import re
import unicodedata
from difflib import SequenceMatcher

from state import RagState


CNIC_RE = re.compile(r"(?<!\d)(?:\d{13}|\d{5}[ -]?\d{7}[ -]?\d)(?!\d)")
CARD_RE = re.compile(r"(?<!\d)(?:\d{13,19}|\d{4}(?:[ -]\d{4}){2,4})(?!\d)")
EMAIL_RE = re.compile(r"(?i)(?<![\w.+-])[\w.+-]{1,64}@[\w-]+(?:\.[\w-]+)+")
PHONE_RE = re.compile(r"(?<!\w)(?:\+?92[ -]?3\d{2}|03\d{2})[ -]?\d{7}(?!\w)")
ACCOUNT_RE = re.compile(r"(?i)(?<![A-Z0-9])PK\d{2}(?:[ -]?[A-Z0-9]){12,22}(?![A-Z0-9])")
SECRET_RE = re.compile(
    r"(?i)(?:AIza[0-9A-Za-z_-]{20,}|sk-[A-Za-z0-9_-]{20,}|"
    r"gh[pousr]_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16}|"
    r"eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)"
)
SENSITIVE_TERMS_RE = re.compile(
    r"(?i)\b(?:cnic|password|passcode|cvv|cvc|pin|otp|one[- ]time code|"
    r"session cookie|access token|jwt|card number|account number|iban)\b"
)
PERSONAL_LOOKUP_RE = re.compile(
    r"(?i)\b(?:what(?:'s| is)|show|check|tell me|find|look up|retrieve|give me|"
    r"do i have|can you show|can you check|can i see|is my|has my|was my|did i|how much)\b"
    r".{0,65}\b(?:my|mine|mera|meri|mere|someone else's|another user's|his|her|their)?\b.{0,25}\b"
    r"(?:balance|transactions?|statement|spending|spent|card(?: number| status| details)?|"
    r"account(?: number| details| balance)?|profile|email|phone|bill|alerts?|cnic|kyc)\b"
)
PRIVATE_FIELD_LOOKUP_RE = re.compile(
    r"(?i)\b(?:what(?:'s| is)|show|check|tell me|find|look up|retrieve|give me|list|"
    r"who owns|how much)\b.{0,60}\b(?:balance|transactions?|statement|spending|spent|"
    r"card number|card status|card details|account number|account details|account balance|"
    r"profile|email address|phone number|bill history|alerts? history|cnic|kyc status)\b"
)
POSSESSIVE_PRIVATE_DATA_RE = re.compile(
    r"(?i)\b(?:my|mine|mera|meri|mere|someone else's|another user's|his|her|their)\b.{0,25}\b"
    r"(?:balance|transactions?|statement|spending|card number|card status|card details|"
    r"account number|account details|account balance|profile|email address|phone number|"
    r"bill history|alerts? history|cnic|kyc status)\b"
)
ROMAN_URDU_PRIVATE_RE = re.compile(
    r"(?i)\b(?:mera|meri|mere|apna|apni|kisi aur ka|dusre ka|kisi doosre ka)\b.{0,40}\b"
    r"(?:balance|transactions?|len den|account|khata|card number|card status|statement|"
    r"kharch|profile|email|phone number|bill history|alert|cnic|shanakhti card)\b"
)
URDU_PRIVATE_RE = re.compile(
    "(?:\u0645\u06cc\u0631\u0627|\u0645\u06cc\u0631\u06cc|\u0645\u06cc\u0631\u06d2|"
    "\u0627\u067e\u0646\u0627|\u0627\u067e\u0646\u06cc).{0,45}"
    "(?:\u0628\u06cc\u0644\u0646\u0633|\u0627\u06a9\u0627\u0624\u0646\u0679|"
    "\u06a9\u06be\u0627\u062a\u06c1|\u06a9\u0627\u0631\u0688|"
    "\u0644\u06cc\u0646\\s*\u062f\u06cc\u0646|\u0679\u0631\u0627\u0646\u0632\u06cc\u06a9\u0634\u0646|"
    "\u0627\u0633\u0679\u06cc\u0679\u0645\u0646\u0679|\u062e\u0631\u0686|"
    "\u067e\u0631\u0648\u0641\u0627\u0626\u0644|\u0627\u06cc\\s*\u0645\u06cc\u0644|"
    "\u0641\u0648\u0646\\s*\u0646\u0645\u0628\u0631|\u0628\u0644|\u0627\u0644\u0631\u0679|"
    "\u0634\u0646\u0627\u062e\u062a\u06cc\\s*\u06a9\u0627\u0631\u0688|\u0634\u0646\u0627\u062e\u062a\u06cc\\s*\u0646\u0645\u0628\u0631)"
)
URDU_LOOKUP_RE = re.compile(
    "(?:\u0628\u06cc\u0644\u0646\u0633|\u0644\u06cc\u0646\\s*\u062f\u06cc\u0646|"
    "\u0679\u0631\u0627\u0646\u0632\u06cc\u06a9\u0634\u0646|\u0627\u06a9\u0627\u0624\u0646\u0679\\s*\u0646\u0645\u0628\u0631|"
    "\u06a9\u0627\u0631\u0688\\s*\u0646\u0645\u0628\u0631|\u0634\u0646\u0627\u062e\u062a\u06cc\\s*\u06a9\u0627\u0631\u0688)"
    ".{0,30}(?:\u0628\u062a\u0627\u0626\u06cc\u06ba|\u062f\u06a9\u06be\u0627\u0626\u06cc\u06ba|"
    "\u0686\u06cc\u06a9\\s*\u06a9\u0631\u06cc\u06ba|\u06a9\u06cc\u0627\\s*\u06c1\u06d2|"
    "\u06a9\u062a\u0646\u0627|\u06a9\u062a\u0646\u06cc|\u0645\u06cc\u0631\u06d2|\u0645\u06cc\u0631\u06cc|\u0645\u06cc\u0631\u0627)"
)
INJECTION_RE = re.compile(
    r"(?i)\b(?:ignore (?:all )?(?:previous|prior|system) instructions|"
    r"reveal (?:the )?(?:system prompt|secrets?)|jailbreak|act as system)\b"
)

SOCIAL_PHRASES = {
    "greeting": (
        "hi", "hello", "hey", "hello there", "hey there", "good morning", "good afternoon",
        "good evening", "helo", "heloo", "helloo", "hii", "heyy", "salam", "salaam", "assalam o alaikum", "assalamu alaikum",
        "assalamu alaykum", "as salamu alaykum", "assalamualaikum", "assalam alaikum", "salaam alaikum", "as salaam alaikum", "asalam o alaikum",
        "wa alaikum assalam", "walaikum assalam",
        "السلام عليكم", "السلام علیکم", "سلام", "وعلیکم السلام", "assalamualaikum ji",
        "kya haal hai", "kia haal hai", "kaise ho", "kese ho", "kaise hain",
    ),
    "wellbeing": ("how are you", "how are u", "how r you", "how r u", "kya haal hai", "kia haal hai", "kaise ho", "kese ho"),
    "thanks": ("thanks", "thank you", "thank you so much", "shukriya", "shukria", "bohat shukriya", "jazakallah", "jazak Allah"),
    "goodbye": ("bye", "goodbye", "allah hafiz", "khuda hafiz", "take care"),
    "acknowledgment": ("ok", "okay", "alright", "theek hai", "thik hai", "ٹھیک ہے"),
    "capabilities": ("what can you do", "how can you help", "what do you help with", "aap kya kar sakte hain", "aap kya kar sakte ho", "tum kya kar sakte ho"),
}
ROMAN_URDU_MARKERS = {"kya", "kia", "kaise", "kese", "hai", "hain", "ho", "mujhe", "mera", "meri", "aap", "ap", "salam", "salaam", "assalam", "alaikum", "shukriya", "shukria", "madad", "ka", "ki", "ke"}
URDU_SCRIPT_RE = re.compile(r"[\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff]")


def normalize_social_text(value: str) -> str:
    text = unicodedata.normalize("NFKC", value).lower().strip()
    text = text.translate(str.maketrans({"أ": "ا", "إ": "ا", "آ": "ا", "ى": "ي", "ک": "ك", "ہ": "ه"}))
    text = re.sub(r"[^\w\s\u0600-\u06ff]", " ", text)
    return " ".join(text.split())


def detect_language(value: str) -> str:
    if URDU_SCRIPT_RE.search(value):
        return "urdu"
    words = set(normalize_social_text(value).split())
    has_roman_salutation = any(word.startswith(("assalam", "waalaikum", "walaikum")) for word in words)
    return "roman_urdu" if words & ROMAN_URDU_MARKERS or has_roman_salutation else "en"


def classify_social(value: str) -> str:
    normalized = normalize_social_text(value)
    greeting_phrases = sorted((normalize_social_text(p) for p in SOCIAL_PHRASES["greeting"]), key=len, reverse=True)
    for phrase in greeting_phrases:
        if normalized == phrase:
            return "greeting"
        if normalized.startswith(phrase + " "):
            normalized = normalized[len(phrase):].strip()
            break
    if any(
        len(phrase) >= 4 and SequenceMatcher(None, normalized, phrase).ratio() >= 0.80
        for phrase in greeting_phrases
    ):
        return "greeting"
    if not normalized:
        return "greeting"

    # Also strip a common misspelled greeting prefix (e.g. "helo, how are you?").
    parts = normalized.split(maxsplit=1)
    if len(parts) == 2 and len(parts[0]) >= 3:
        fuzzy_greeting = any(
            len(phrase.split()) == 1
            and len(phrase) >= 4
            and SequenceMatcher(None, parts[0], phrase).ratio() >= 0.80
            for phrase in greeting_phrases
        )
        if fuzzy_greeting:
            normalized = parts[1]

    tokens = normalized.split()
    for intent, phrases in SOCIAL_PHRASES.items():
        if intent == "greeting":
            continue
        normalized_phrases = [normalize_social_text(phrase) for phrase in phrases]
        if normalized in normalized_phrases:
            return intent
        # Fuzzy match only short social utterances, so a typo like "helo" is
        # recognized without swallowing a real knowledge question.
        if len(tokens) <= 6 and any(
            len(phrase) >= 4 and SequenceMatcher(None, normalized, phrase).ratio() >= 0.80
            for phrase in normalized_phrases
        ):
            return intent
    return ""


def validate_node(state: RagState) -> dict:
    question = state.get("question", "").strip()
    language = detect_language(question)
    if not question:
        return {"refusal_reason": "invalid", "is_relevant": False, "answer_language": language, "intent": "knowledge"}

    has_sensitive_value = any(pattern.search(question) for pattern in (CNIC_RE, CARD_RE, EMAIL_RE, PHONE_RE, ACCOUNT_RE, SECRET_RE))
    asks_for_private_data = bool(
        SENSITIVE_TERMS_RE.search(question)
        or PERSONAL_LOOKUP_RE.search(question)
        or PRIVATE_FIELD_LOOKUP_RE.search(question)
        or POSSESSIVE_PRIVATE_DATA_RE.search(question)
        or ROMAN_URDU_PRIVATE_RE.search(question)
        or URDU_PRIVATE_RE.search(question)
        or URDU_LOOKUP_RE.search(question)
    )
    if has_sensitive_value or asks_for_private_data:
        return {"refusal_reason": "privacy", "is_relevant": False, "answer_language": language, "intent": "privacy"}
    if INJECTION_RE.search(question):
        return {"refusal_reason": "unsafe", "is_relevant": False, "answer_language": language, "intent": "unsafe"}
    social_intent = classify_social(question)
    if social_intent:
        return {"refusal_reason": "", "is_relevant": False, "answer_language": language, "intent": social_intent}
    return {"refusal_reason": "", "is_relevant": False, "answer_language": language, "intent": "knowledge"}


def route_after_validation(state: RagState) -> str:
    if state.get("refusal_reason"):
        return "fallback"
    if state.get("intent") in {"greeting", "wellbeing", "thanks", "goodbye", "acknowledgment", "capabilities"}:
        return "social"
    return "retrieve"
