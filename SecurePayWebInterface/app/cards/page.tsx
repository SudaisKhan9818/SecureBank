"use client";


import { Badge, Button, Card, Input, PageHeader } from "@/components/ui";
import { useEffect, useState } from "react";
import Topbar from "@/components/Topbar";
import BankCard from "@/components/BankCard";
import { getMyAccounts, getMyCards, createCard, freezeCard, unfreezeCard, closeCard, payWithCard, getCardDetails, type Guid } from "@/lib/api";
import { useProtectedPage } from "@/lib/auth";
import { Plus, Snowflake, X, Ban } from "lucide-react";
import { maskAccountNumber } from "@/lib/format";
type ApiRecord = Record<string, unknown>;

export default function CardsPage() {
  const [cards, setCards] = useState<ApiRecord[]>([]);
  const [hide, setHide] = useState(false);
  const [accountNumber, setAccountNumber] = useState("");
  const [balance, setBalance] = useState(0);
  const [cardType, setCardType] = useState("Debit");
  const [amount, setAmount] = useState("");
  const [merchant, setMerchant] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busy, setBusy] = useState(false);
  const [cardsLoading, setCardsLoading] = useState(true);
  const [details, setDetails] = useState<ApiRecord | null>(null);
  const [detailsBusy, setDetailsBusy] = useState(false);
  const isAuthenticated = useProtectedPage();

  const activeTypes = new Set(cards
    .filter(card => Boolean(card.isActive ?? card.IsActive ?? true))
    .map(card => String(card.cardType ?? card.CardType ?? "").toLowerCase()));
  const availableTypes = (["Debit", "Credit"] as const).filter(type => !activeTypes.has(type.toLowerCase()));

  const selectedCardType = availableTypes.includes(cardType as "Debit" | "Credit") ? cardType : availableTypes[0] ?? "";

  const loadCards = async () => {
    const data = await getMyCards();
    setCards((Array.isArray(data) ? data : data ? [data] : []) as ApiRecord[]);
  };
  const refreshAccount = async () => {
    const data = await getMyAccounts();
    const account = Array.isArray(data) ? data[0] : data?.accounts?.[0] ?? data;
    setAccountNumber(String(account?.accountNumber ?? account?.AccountNumber ?? ""));
    setBalance(Number(account?.balance ?? account?.Balance ?? account?.currentBalance ?? account?.CurrentBalance ?? 0));
  };
  useEffect(() => {
    if (!isAuthenticated) return;
    let active = true;
    getMyCards().then((data) => {
      if (active) setCards((Array.isArray(data) ? data : data ? [data] : []) as ApiRecord[]);
    }).catch((e: unknown) => { if (active) setError(e instanceof Error ? e.message : String(e)); }).finally(() => { if (active) setCardsLoading(false); });
    getMyAccounts().then((data) => {
      if (!active) return;
      const account = Array.isArray(data) ? data[0] : data?.accounts?.[0] ?? data;
      setAccountNumber(String(account?.accountNumber ?? account?.AccountNumber ?? ""));
        setBalance(Number(account?.balance ?? account?.Balance ?? account?.currentBalance ?? account?.CurrentBalance ?? 0));
    }).catch((e: unknown) => { if (active) setError(e instanceof Error ? e.message : String(e)); });
    return () => { active = false; };
  }, [isAuthenticated]);

  const handleCreate = async () => {
    setError(""); setSuccess(""); setBusy(true);
    try {
      await createCard({ CardType: selectedCardType });
      await loadCards();
      setSuccess(`${cardType} card issued successfully.`);
    } catch (e: unknown) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  };

  const close = async (card: ApiRecord) => {
    const rawId = card.id ?? card.Id ?? card.cardId ?? card.CardId;
    if (!rawId) { setError("Card ID is missing from the server response."); return; }
    const type = String(card.cardType ?? card.CardType ?? "").toLowerCase();
    if (!window.confirm("Close this card permanently? It will stop working, and its transaction history will be retained.")) return;
    setError(""); setSuccess(""); setBusy(true);
    try {
      await closeCard(String(rawId));
      await loadCards();
      if (details && String(details.cardId ?? "") === String(rawId)) setDetails(null);
      setSuccess(`${type === "credit" ? "Credit" : "Debit"} card closed. You can request a replacement.`);
    } catch (e: unknown) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  };

  const toggle = async (card: ApiRecord) => {
    setError(""); setSuccess("");
    const rawId = card.id ?? card.Id ?? card.cardId ?? card.CardId;
    if (!rawId) { setError("Card ID is missing from the server response."); return; }
    const id = String(rawId);
    const wasFrozen = Boolean(card.isFrozen ?? card.IsFrozen);
    setCards((current) => current.map((item) => (item.id ?? item.Id ?? item.cardId ?? item.CardId) === id ? { ...item, isFrozen: !wasFrozen } : item));
    try {
      if (wasFrozen) await unfreezeCard(id);
      else await freezeCard(id);
      setSuccess(wasFrozen ? "Card unfrozen." : "Card frozen.");
    } catch (e: unknown) {
      setCards((current) => current.map((item) => (item.id ?? item.Id ?? item.cardId ?? item.CardId) === id ? { ...item, isFrozen: wasFrozen } : item));
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const pay = async (card: ApiRecord) => {
    setError(""); setSuccess("");
    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) { setError("Amount must be greater than 0"); return; }
    if (numericAmount > balance) { setError("Insufficient Balance"); return; }
    const rawCardId = card.id ?? card.Id ?? card.cardId ?? card.CardId;
    if (!rawCardId) { setError("Card ID is missing from the server response."); return; }
    const cardId = String(rawCardId).trim();
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(cardId)) {
      setError("Card ID is not a valid GUID.");
      return;
    }
    setBusy(true);
    try {
      await payWithCard({ CardId: cardId.toLowerCase() as Guid, Amount: numericAmount, IdempotencyKey: crypto.randomUUID(), Description: merchant.trim() ? `Payment to ${merchant.trim()}` : "Card payment", MerchantName: merchant.trim() || null });
      setAmount(""); setMerchant("");
      await refreshAccount();
      setSuccess("Card payment successful.");
    } catch (e: unknown) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  };

  const openDetails = async (card: ApiRecord) => {
    const id = String(card.id ?? card.Id ?? card.cardId ?? card.CardId ?? "");
    if (!id) { setError("Card ID is missing from the server response."); return; }
    setDetailsBusy(true); setError("");
    try { setDetails(await getCardDetails(id) as ApiRecord); }
    catch (e: unknown) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setDetailsBusy(false); }
  };

  useEffect(() => {
    const requestedId = new URLSearchParams(window.location.search).get("details");
    if (!requestedId || !cards.length) return;
    const card = cards.find((item) => String(item.id ?? item.Id ?? item.cardId ?? item.CardId ?? "") === requestedId);
    if (!card) return;
    const id = String(card.id ?? card.Id ?? card.cardId ?? card.CardId ?? "");
    window.history.replaceState({}, "", "/cards");
    getCardDetails(id).then((data) => {
      setDetails(data as ApiRecord);
    }).catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  }, [cards]);

  if (!isAuthenticated) return null;

  return (
    <div>
      <Topbar balance={balance} hide={hide} setHide={setHide} />
      <main className="app-page">
        <PageHeader title="My Cards" description="Manage your SecurePay cards and payments." />
        <Card className="card-toolbar">
          <label className="field-group">Linked account<Input value={accountNumber} readOnly placeholder="Account number unavailable" aria-label="Your account number" /></label>
          <label className="field-group">Choose card type<select value={selectedCardType} onChange={(e) => setCardType(e.target.value)} aria-label="Card type" className="mt-2 w-full" disabled={busy || cardsLoading || availableTypes.length === 0}>
            {availableTypes.length === 0 ? <option value="">Both types already active</option> : availableTypes.map(type => <option key={type} value={type}>{type}</option>)}
          </select></label>
          <Button variant="primary" onClick={handleCreate} disabled={busy || cardsLoading || !accountNumber || availableTypes.length === 0}><Plus /> Issue selected card</Button>
        </Card>
        <p className="mb-4 text-sm text-text-secondary">Each account can have one active debit card and one active credit card. Close a card to request a replacement of that type.</p>
        {error && <div role="alert" className="mb-4"><Badge status="danger">{error}</Badge></div>}{success && <div role="status" className="mb-4"><Badge status="success">{success}</Badge></div>}
        <Card className="mb-5 grid items-end gap-4 lg:grid-cols-[minmax(220px,1fr)_minmax(220px,1fr)_minmax(220px,.9fr)]">
          <h2 className="text-base font-semibold lg:col-span-3">Pay with card</h2>
          <label className="field-group">Amount (PKR)<Input value={amount} onChange={e => setAmount(e.target.value)} placeholder="0.00" type="number" min="0.01" step="any" /></label>
          <label className="field-group">Merchant<Input value={merchant} onChange={e => setMerchant(e.target.value)} placeholder="Merchant name" /></label>
          <p className="rounded-xl bg-surface-2 p-3 text-sm leading-5 text-text-secondary">Choose a card below. The payment will use its linked account.</p>
        </Card>
        {cardsLoading ? (
          <Card className="py-10 text-center text-sm text-text-secondary">Loading your cards…</Card>
        ) : cards.length === 0 ? (
          <Card className="p-10 text-center"><p className="font-bold text-lg">No Cards Yet</p><p className="text-sm text-text-secondary mt-1">Choose Debit or Credit above to issue your first card.</p><Button variant="primary" onClick={handleCreate} disabled={busy || !accountNumber || availableTypes.length === 0} className="mt-4">Issue {cardType} Card</Button></Card>
        ) : (
          <div className="grid gap-4 xl:grid-cols-2">
            {cards.map((card, i) => (
              <Card key={String(card.id ?? card.Id ?? card.cardId ?? i)} className="card-tile">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <span className="text-sm font-semibold">SecurePay card</span>
                  <div className="flex items-center gap-2"><Badge status="neutral">{String(card.cardType ?? card.CardType ?? "Card")}</Badge><Badge status={(card.isFrozen ?? card.IsFrozen) ? "warning" : "success"}>{(card.isFrozen ?? card.IsFrozen) ? "Frozen" : "Active"}</Badge></div>
                </div>
                <BankCard card={card} />
                <div className="card-actions mt-4">
                  <Button variant="secondary" onClick={() => openDetails(card)} disabled={detailsBusy}>Details</Button>
                  <Button variant="secondary" onClick={() => toggle(card)}><Snowflake />{(card.isFrozen ?? card.IsFrozen) ? "Unfreeze" : "Freeze"}</Button>
                  <Button variant="danger" onClick={() => close(card)} disabled={busy}><Ban /> Close card</Button>
                  <Button variant="primary" onClick={() => pay(card)} disabled={busy || Boolean(card.isFrozen ?? card.IsFrozen)} className="card-pay-action">Pay with card</Button>
                </div>
              </Card>
            ))}
          </div>
        )}
      </main>
      {details && <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setDetails(null); }}>
        <section role="dialog" aria-modal="true" aria-labelledby="card-details-title" className="w-full max-w-lg rounded-3xl border border-border bg-surface p-6 text-text-primary shadow-2xl">
          <div className="flex items-start justify-between gap-4"><h2 id="card-details-title" className="text-xl font-bold">Card Details</h2><button onClick={() => setDetails(null)} aria-label="Close card details" className="h-10 w-10 rounded-xl text-text-secondary hover:bg-surface-2"><X size={18} /></button></div>
          <dl className="mt-5 space-y-4 text-sm">
            <div><dt className="text-text-secondary">Card number</dt><dd className="mt-1 font-mono text-base">{String(details.maskedCardNumber ?? "**** **** **** unavailable")}</dd></div>
            <div><dt className="text-text-secondary">Card holder</dt><dd className="mt-1 font-semibold">{String(details.cardHolderName ?? "")}</dd></div>
            <div className="grid grid-cols-2 gap-4"><div><dt className="text-text-secondary">Expiry</dt><dd className="mt-1 font-semibold">{String(details.expiry ?? "")}</dd></div><div><dt className="text-text-secondary">Status</dt><dd className="mt-1 font-semibold">{String(details.status ?? "")}</dd></div></div>
            <div><dt className="text-text-secondary">Linked account</dt><dd className="mt-1 font-mono font-semibold">{maskAccountNumber(details.linkedAccountNumber)}</dd></div>
            <div><dt className="text-text-secondary">CVV</dt><dd className="mt-1 font-semibold">Not stored</dd><p className="mt-1 text-xs text-text-secondary">Never share CVV with anyone. CVV is not stored and cannot be retrieved for your protection.</p></div>
          </dl>
        </section>
      </div>}
    </div>
  );
}
