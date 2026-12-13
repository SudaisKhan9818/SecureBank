"""Small, deterministic, multilingual social replies; no model or retrieval call."""

from state import RagState


def social_node(state: RagState) -> dict:
    language = state.get("answer_language", "en")
    intent = state.get("intent", "greeting")

    replies = {
        "en": {
            "greeting": "Hello! I'm SecurePay's help assistant. I can help with account setup, cards, transfers, deposits and withdrawals, bills, and app security. What would you like help with?",
            "wellbeing": "I'm doing well, thanks for asking! I'm here to help with SecurePay's app and procedures. What would you like to know?",
            "thanks": "You're welcome! If you have a SecurePay how-to question, I'm happy to help.",
            "goodbye": "Goodbye! I'm here whenever you need help with SecurePay.",
            "acknowledgment": "Of course. Ask me a SecurePay how-to question whenever you're ready.",
            "capabilities": "I can explain SecurePay's approved help topics: account setup, cards, transfers, deposits and withdrawals, bills, and app security. I can't look up personal account information.",
        },
        "roman_urdu": {
            "greeting": "Salam! Main SecurePay ka help assistant hoon. Account setup, cards, transfers, deposits/withdrawals, bills aur app security ke bare mein madad kar sakta hoon. Aap kya poochna chahenge?",
            "wellbeing": "Main theek hoon, shukriya! SecurePay app aur uske procedures ke bare mein madad ke liye hazir hoon. Aap kya jaanna chahenge?",
            "thanks": "Khushi hui ke main madad kar saka! SecurePay ke kisi tareeqe ke bare mein poochna ho to zaroor poochhein.",
            "goodbye": "Allah Hafiz! SecurePay ke bare mein madad chahiye ho to main yahin hoon.",
            "acknowledgment": "Bilkul. Jab chahein SecurePay ke kisi tareeqe ke bare mein pooch lein.",
            "capabilities": "Main SecurePay ke approved help topics—account setup, cards, transfers, deposits/withdrawals, bills aur app security—samjha sakta hoon. Personal account details nahi dekh sakta.",
        },
        "urdu": {
            "greeting": "السلام علیکم! میں SecurePay کا ہیلپ اسسٹنٹ ہوں۔ میں اکاؤنٹ سیٹ اپ، کارڈز، ٹرانسفرز، رقم جمع یا نکالنے، بلز اور ایپ سیکیورٹی کے بارے میں مدد کر سکتا ہوں۔ آپ کیا جاننا چاہیں گے؟",
            "wellbeing": "میں ٹھیک ہوں، شکریہ! SecurePay ایپ اور اس کے طریقۂ کار میں مدد کے لیے حاضر ہوں۔ آپ کیا جاننا چاہیں گے؟",
            "thanks": "خوشی ہوئی کہ میں مدد کر سکا! SecurePay کے کسی طریقۂ کار کے بارے میں پوچھنا ہو تو ضرور پوچھیے۔",
            "goodbye": "اللہ حافظ! SecurePay کے بارے میں مدد درکار ہو تو میں موجود ہوں۔",
            "acknowledgment": "ضرور۔ جب چاہیں SecurePay کے طریقۂ کار کے بارے میں پوچھ لیجیے۔",
            "capabilities": "میں SecurePay کے منظور شدہ موضوعات—اکاؤنٹ سیٹ اپ، کارڈز، ٹرانسفرز، رقم جمع یا نکالنے، بلز اور ایپ سیکیورٹی—سمجھا سکتا ہوں۔ ذاتی اکاؤنٹ کی معلومات نہیں دیکھ سکتا۔",
        },
    }
    language_replies = replies.get(language, replies["en"])
    return {"answer": language_replies.get(intent, language_replies["greeting"]), "sources": []}
