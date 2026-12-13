"use client";

import { useCallback, useEffect, useState } from "react";
import { Badge, Button, Card, Input, PageHeader } from "@/components/ui";
import Topbar from "@/components/Topbar";
import { ApiError, billPayment, getMyAccounts, getStatement } from "@/lib/api";
import { useProtectedPage } from "@/lib/auth";
import { maskAccountNumber } from "@/lib/format";
import { Bolt, Flame, Smartphone, Wifi, ArrowRight, ReceiptText } from "lucide-react";

type Row = Record<string, unknown>;
const services = [
  { name: "Electricity Bill", detail: "Pay your electricity provider", icon: Bolt },
  { name: "Gas Bill", detail: "Pay your gas utility", icon: Flame },
  { name: "Mobile Recharge", detail: "Top up a mobile number", icon: Smartphone },
  { name: "Internet Bill", detail: "Pay your internet provider", icon: Wifi },
];
const val = (obj: Row, ...keys: string[]) => keys.map((key) => obj[key]).find((item) => item !== undefined && item !== null);

function accountFrom(data: unknown): Row {
  if (Array.isArray(data)) return (data[0] ?? {}) as Row;
  if (!data || typeof data !== "object") return {};
  const body = data as Row;
  const accounts = body.accounts ?? body.Accounts;
  return Array.isArray(accounts) ? (accounts[0] ?? {}) as Row : body;
}

function rowsFrom(data: unknown): Row[] {
  if (Array.isArray(data)) return data as Row[];
  if (!data || typeof data !== "object") return [];
  const body = data as Row;
  const rows = body.transactions ?? body.Transactions;
  return Array.isArray(rows) ? rows as Row[] : [];
}

export default function PaymentsPage() {
  const isAuthenticated = useProtectedPage();
  const [hide, setHide] = useState(false);
  const [balance, setBalance] = useState(0);
  const [accountNumber, setAccountNumber] = useState("");
  const [selected, setSelected] = useState("");
  const [consumer, setConsumer] = useState("");
  const [amount, setAmount] = useState("");
  const [recent, setRecent] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const refresh = useCallback(async () => {
    const [accountData, statement] = await Promise.all([getMyAccounts(), getStatement()]);
    const account = accountFrom(accountData);
    setBalance(Number(val(account, "balance", "Balance", "currentBalance", "CurrentBalance") ?? 0));
    setAccountNumber(String(val(account, "accountNumber", "AccountNumber") ?? ""));
    const recentPayments = rowsFrom(statement).filter((row) => {
      const type = String(val(row, "type", "Type") ?? "").toLowerCase();
      const description = String(val(row, "description", "Description") ?? "").toLowerCase();
      return type === "bill payment" || type === "billpayment" || (["withdrawal", "withdraw"].includes(type) && description.startsWith("bill payment -"));
    }).sort((a, b) => new Date(String(val(b, "createdAt", "CreatedAt", "date", "Date", "transactionDate", "TransactionDate") ?? "")).getTime() - new Date(String(val(a, "createdAt", "CreatedAt", "date", "Date", "transactionDate", "TransactionDate") ?? "")).getTime());
    setRecent(recentPayments);
  }, []);

  useEffect(() => {
    if (!isAuthenticated) return;
    let active = true;
    const timer = window.setTimeout(() => {
      refresh().catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : String(cause)); }).finally(() => { if (active) setLoading(false); });
    }, 0);
    return () => { active = false; window.clearTimeout(timer); };
  }, [isAuthenticated, refresh]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(""); setSuccess("");
    const value = Number(amount);
    if (!selected) { setError("Choose a payment service."); return; }
    if (!consumer.trim()) { setError(`Enter the ${selected === "Mobile Recharge" ? "mobile" : "consumer"} number.`); return; }
    if (!Number.isFinite(value) || value <= 0) { setError("Amount must be greater than zero."); return; }
    setBusy(true);
    try {
      const freshAccount = accountFrom(await getMyAccounts());
      const freshBalance = Number(val(freshAccount, "balance", "Balance", "currentBalance", "CurrentBalance") ?? 0);
      setBalance(freshBalance);
      if (value > freshBalance) { setError("Insufficient Balance"); return; }
      const description = `Bill Payment - ${selected} | ${consumer.trim()}`;
      await billPayment({ Amount: value, IdempotencyKey: crypto.randomUUID(), Description: description });
      setSuccess("Payment recorded successfully.");
      setConsumer(""); setAmount(""); setSelected("");
      await refresh();
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : cause instanceof Error ? cause.message : String(cause));
    } finally { setBusy(false); }
  }

  if (!isAuthenticated) return null;
  return <div>
    <Topbar balance={balance} hide={hide} setHide={setHide} />
    <main className="app-page payments-page">
      <PageHeader title="Payments" description="Choose a bill or recharge service, then enter its reference number." />

      <section aria-labelledby="payment-services-title">
        <div className="mb-3 flex items-center gap-2"><ReceiptText className="h-5 w-5 text-primary" /><h2 id="payment-services-title" className="text-base font-semibold">Choose a service</h2></div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {services.map(({ name, detail, icon: Icon }) => <Button key={name} type="button" variant="secondary" aria-pressed={selected === name} onClick={() => { setSelected(name); setError(""); setSuccess(""); }} className="service-option">
            <span className="flex w-full items-start gap-3"><span className="service-icon"><Icon className="h-5 w-5" /></span><span className="min-w-0"><span className="block text-sm font-semibold text-text-primary">{name}</span><span className="mt-1 block text-xs font-normal leading-5 text-text-secondary">{detail}</span></span></span>
          </Button>)}
        </div>
      </section>

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.25fr)_minmax(300px,.75fr)]">
        {selected ? <Card as="form" onSubmit={submit} className="payment-form space-y-4">
          <div><p className="ui-label">New payment</p><h2 className="mt-1 text-lg font-semibold">{selected}</h2></div>
          <label className="field-group">{selected === "Mobile Recharge" ? "Mobile number" : "Consumer number"}<Input required inputMode={selected === "Mobile Recharge" ? "tel" : "text"} value={consumer} onChange={(event) => setConsumer(event.target.value)} placeholder={selected === "Mobile Recharge" ? "Enter mobile number" : "Enter consumer number"} /></label>
          <label className="field-group">Amount (PKR)<Input required type="number" min="0.01" step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="0.00" /></label>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-surface-2 px-4 py-3"><span className="text-sm text-text-secondary">Paying from account</span><span className="font-mono text-sm font-semibold">{maskAccountNumber(accountNumber)}</span></div>
          {error && <div role="alert"><Badge status="danger">{error}</Badge></div>}
          {success && <div role="status"><Badge status="success">{success}</Badge></div>}
          <Button type="submit" variant="primary" disabled={busy || loading || !accountNumber} className="w-full">{busy ? "Processing…" : "Continue to payment"}<ArrowRight /></Button>
        </Card> : <Card className="payment-form flex min-h-48 flex-col items-center justify-center text-center">
          <span className="service-icon mb-3"><ReceiptText className="h-5 w-5" /></span><h2 className="font-semibold">Select a service to begin</h2><p className="mt-1 max-w-sm text-sm leading-5 text-text-secondary">Choose electricity, gas, mobile recharge, or internet to open its payment form.</p>
        </Card>}

        <Card className="recent-payments min-w-0">
          <div className="mb-4 flex items-center justify-between gap-3"><h2 className="text-base font-semibold">Recent payments</h2><span className="text-xs text-text-secondary">Latest 5</span></div>
          {loading ? <p className="text-sm text-text-secondary">Loading payments…</p> : recent.length === 0 ? <p className="rounded-xl bg-surface-2 px-4 py-5 text-sm text-text-secondary">No bill payments yet.</p> : <div className="space-y-2">{recent.slice(0, 5).map((row, index) => {
            const date = val(row, "createdAt", "CreatedAt", "date", "Date", "transactionDate", "TransactionDate");
            return <div key={String(val(row, "id", "Id") ?? index)} className="flex min-w-0 items-center justify-between gap-3 rounded-xl border border-border-soft p-3"><div className="min-w-0"><p className="truncate text-sm font-semibold">{String(val(row, "description", "Description") ?? "Bill Payment")}</p><p className="mt-1 text-xs text-text-secondary">{date ? new Date(String(date)).toLocaleDateString() : "Date unavailable"}</p></div><p className="shrink-0 whitespace-normal sm:whitespace-nowrap text-sm font-semibold tabular-nums text-text-primary">− PKR {Number(val(row, "amount", "Amount") ?? 0).toLocaleString()}</p></div>;
          })}</div>}
        </Card>
      </div>
    </main>
  </div>;
}
