"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { ArrowUp, Bot, Check, LoaderCircle, MessageSquareText, ShieldCheck, Sparkles, X } from "lucide-react";

type AskResponse = { answer?: unknown; sources?: unknown };
type ChatMessage = { id: string; role: "assistant" | "user"; text: string; sources?: string[] };

const suggestions = ["How do I close a card?", "How does account cancellation work?", "How can I freeze my card?"];

export default function SecureBankChat() {
  const [open, setOpen] = useState(false);
  const [teaserVisible, setTeaserVisible] = useState(false);
  const [teaserDismissed, setTeaserDismissed] = useState(false);
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const messagesRef = useRef<HTMLDivElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (open || teaserDismissed) return;
    let idleTimer: number | undefined;
    const scheduleTeaser = () => {
      window.clearTimeout(idleTimer);
      idleTimer = window.setTimeout(() => setTeaserVisible(true), 3_000);
    };
    const onActivity = (event: Event) => {
      if (event.target instanceof Element && event.target.closest(".secure-chat-teaser")) return;
      setTeaserVisible(false);
      scheduleTeaser();
    };
    scheduleTeaser();
    window.addEventListener("pointerdown", onActivity, { passive: true });
    window.addEventListener("keydown", onActivity);
    window.addEventListener("scroll", onActivity, { passive: true });
    window.addEventListener("touchstart", onActivity, { passive: true });
    return () => {
      window.clearTimeout(idleTimer);
      window.removeEventListener("pointerdown", onActivity);
      window.removeEventListener("keydown", onActivity);
      window.removeEventListener("scroll", onActivity);
      window.removeEventListener("touchstart", onActivity);
    };
  }, [open, teaserDismissed]);

  const closeAssistant = () => {
    setOpen(false);
    launcherRef.current?.focus();
  };

  const openAssistant = () => {
    setTeaserVisible(false);
    setTeaserDismissed(true);
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;
    const focusTimer = window.setTimeout(() => inputRef.current?.focus(), 0);
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeAssistant();
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  useEffect(() => {
    if (open) messagesRef.current?.scrollTo({
      top: messagesRef.current.scrollHeight,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth"
    });
  }, [messages, loading, open]);

  const ask = async (rawQuestion: string) => {
    const cleanQuestion = rawQuestion.trim();
    if (loading) return;
    if (cleanQuestion.length < 2 || cleanQuestion.length > 500) {
      setError("Please enter a question between 2 and 500 characters.");
      return;
    }

    setError("");
    setQuestion("");
    setMessages((current) => [...current, { id: crypto.randomUUID(), role: "user", text: cleanQuestion }]);
    setLoading(true);
    try {
      const response = await fetch("/api/securebank-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        cache: "no-store",
        body: JSON.stringify({ question: cleanQuestion })
      });
      const body = await response.json().catch(() => ({})) as AskResponse;
      if (!response.ok) throw new Error("SecurePay Assistant is temporarily unavailable. Please try again.");
      const sources = Array.isArray(body.sources)
        ? body.sources.filter((source): source is string => typeof source === "string").slice(0, 3)
        : [];
      setMessages((current) => [...current, {
        id: crypto.randomUUID(),
        role: "assistant",
        text: typeof body.answer === "string" ? body.answer : "Is ka jawab meri knowledge me nahi hai.",
        sources
      }]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Assistant connection failed. Please try again.");
    } finally {
      setLoading(false);
      window.setTimeout(() => inputRef.current?.focus(), 0);
    }
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void ask(question);
  };

  return (
    <div className="secure-chat-widget">
      {teaserVisible && !open && <div className="secure-chat-teaser" aria-live="polite">
        <button type="button" className="secure-chat-teaser-content" onClick={openAssistant}>
          <span className="secure-chat-teaser-mark"><Sparkles size={15} aria-hidden="true" /></span>
          <span className="secure-chat-teaser-copy"><span className="secure-chat-teaser-title">How can I help you?</span><span className="secure-chat-teaser-subtitle">Ask about SecurePay</span></span>
        </button>
        <button type="button" className="secure-chat-teaser-close" aria-label="Dismiss assistant suggestion" onClick={() => { setTeaserVisible(false); setTeaserDismissed(true); }}><X size={15} aria-hidden="true" /></button>
      </div>}
      {open && <section id="securepay-assistant-panel" className="secure-chat-panel" aria-label="SecurePay Assistant" aria-modal="false" role="dialog">
        <header className="secure-chat-header">
          <div className="secure-chat-brand-icon"><Sparkles size={19} aria-hidden="true" /></div>
          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-bold">SecurePay Assistant</h2>
            <p className="mt-0.5 text-xs text-white/70">General guidance · Demo app</p>
          </div>
          <button type="button" onClick={closeAssistant} className="secure-chat-icon-button" aria-label="Close assistant"><X size={19} /></button>
        </header>

        <div ref={messagesRef} className="secure-chat-messages" aria-live="polite" aria-relevant="additions text">
          {messages.length === 0 ? <div className="secure-chat-welcome">
            <div className="secure-chat-welcome-icon"><Bot size={24} aria-hidden="true" /></div>
            <p className="mt-4 text-lg font-bold tracking-tight">How can I help you?</p>
            <p className="mt-2 max-w-[260px] text-sm leading-6 text-text-secondary">Ask me about SecurePay features, cards, transfers, and how things work.</p>
            <div className="mt-5 flex w-full flex-col gap-2">
              {suggestions.map((suggestion) => <button type="button" key={suggestion} className="secure-chat-suggestion" onClick={() => void ask(suggestion)}>{suggestion}<ArrowUp size={14} className="rotate-45" aria-hidden="true" /></button>)}
            </div>
          </div> : <div className="flex flex-col gap-4">
            {messages.map((message) => <article key={message.id} className={`secure-chat-message ${message.role === "user" ? "secure-chat-message-user" : "secure-chat-message-assistant"}`}>
              {message.role === "assistant" && <span className="secure-chat-message-icon"><Sparkles size={13} aria-hidden="true" /></span>}
              <div className="min-w-0">
                <p className="whitespace-pre-wrap text-sm leading-6">{message.text}</p>
                {message.sources && message.sources.length > 0 && <div className="mt-3 border-t border-border/70 pt-2">
                  <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.12em] text-text-secondary">Based on</p>
                  {message.sources.map((source) => <p key={source} className="flex items-start gap-1.5 py-0.5 text-xs text-text-secondary"><Check size={13} className="mt-0.5 shrink-0 text-primary" aria-hidden="true" />{source}</p>)}
                </div>}
              </div>
            </article>)}
            {loading && <div className="secure-chat-typing"><span className="secure-chat-message-icon"><Sparkles size={13} aria-hidden="true" /></span><LoaderCircle size={16} className="animate-spin text-primary" /><span>Finding a helpful answer…</span></div>}
          </div>}
        </div>

        <div className="secure-chat-composer-area">
          <div className="secure-chat-privacy"><ShieldCheck size={14} aria-hidden="true" /><span>For your security, never share account, card, CNIC, or password details.</span></div>
          {error && <p role="alert" className="mb-2 text-xs text-danger-foreground">{error}</p>}
          <form onSubmit={submit} className="secure-chat-composer">
            <input ref={inputRef} aria-label="Ask SecurePay Assistant" value={question} onChange={(event) => setQuestion(event.target.value)} minLength={2} maxLength={500} placeholder="Ask about SecurePay…" disabled={loading} />
            <button type="submit" aria-label="Send question" disabled={loading || question.trim().length < 2} className="secure-chat-send"><ArrowUp size={18} /></button>
          </form>
          <p className="mt-2 text-center text-[10px] text-text-secondary">SecurePay Assistant can make mistakes. Check important details in the app.</p>
        </div>
      </section>}

      <button ref={launcherRef} type="button" className={`secure-chat-launcher ${open ? "secure-chat-launcher-open" : ""}`} onClick={() => open ? closeAssistant() : openAssistant()} aria-label={open ? "Close SecurePay Assistant" : "Open SecurePay Assistant"} aria-expanded={open} aria-controls="securepay-assistant-panel">
        {open ? <X size={22} aria-hidden="true" /> : <>
          <span className="secure-chat-launcher-glyph"><MessageSquareText size={21} strokeWidth={1.8} aria-hidden="true" /><Sparkles className="secure-chat-launcher-sparkle" size={11} aria-hidden="true" /></span>
          <span className="secure-chat-launcher-copy"><span className="secure-chat-launcher-label">Assistant</span></span>
          <span className="secure-chat-launcher-arrow"><ArrowUp size={15} className="rotate-45" aria-hidden="true" /></span>
        </>}
      </button>
    </div>
  );
}
