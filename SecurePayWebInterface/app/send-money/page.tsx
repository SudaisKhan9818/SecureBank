"use client";


import { Badge, Button, Card, Input, PageHeader } from "@/components/ui";
import Topbar from "@/components/Topbar";
import { useEffect, useState } from "react";
import { getMyAccounts, transfer } from "@/lib/api";

export default function SendMoney() {
  const [hide, setHide] = useState(false);
  const [accountNumber, setAccountNumber] = useState("");
  const [balance, setBalance] = useState(0);
  const [to, setTo] = useState("");
  const [amount, setAmount] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const refreshAccount = async () => {
    const data = await getMyAccounts();
    const account = Array.isArray(data) ? data[0] : data?.accounts?.[0] ?? data;
    setAccountNumber(String(account?.accountNumber ?? account?.AccountNumber ?? ""));
    setBalance(Number(account?.balance ?? account?.Balance ?? account?.currentBalance ?? account?.CurrentBalance ?? 0));
  };
  useEffect(() => {
    let active = true;
    getMyAccounts().then((data) => {
      if (!active) return;
      const account = Array.isArray(data) ? data[0] : data?.accounts?.[0] ?? data;
      setAccountNumber(String(account?.accountNumber ?? account?.AccountNumber ?? ""));
      setBalance(Number(account?.balance ?? account?.Balance ?? account?.currentBalance ?? account?.CurrentBalance ?? 0));
    }).catch((e: unknown) => { if (active) setError(e instanceof Error ? e.message : String(e)); });
    return () => { active = false; };
  }, []);

  const send = async () => {
    setError("");
    setSuccess("");
    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) { setError("Amount must be greater than 0"); return; }
    if (to.trim() === accountNumber) { setError("You cannot transfer to your own account"); return; }
    if (numericAmount > balance) { setError("Insufficient Balance"); return; }
    setSubmitting(true);
    try {
      await transfer({ ToAccountNumber: to.trim(), Amount: numericAmount, IdempotencyKey: crypto.randomUUID(), Description: `Transfer to ${to.trim()}` });
      setTo("");
      setAmount("");
      await refreshAccount();
      setSuccess("Transfer successful.");
    } catch (e: unknown) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setSubmitting(false); }
  };

  return <div><Topbar balance={balance} hide={hide} setHide={setHide} /><main className="app-page">
    <PageHeader title="Send Money" description="Transfer securely to another SecurePay account." />
    <section className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.2fr)_minmax(300px,.8fr)]">
      <Card className="space-y-5">
        <label className="field-group">From account<Input value={accountNumber} readOnly placeholder="Your account number" /></label>
        <label className="field-group">Recipient account number<Input value={to} onChange={e => setTo(e.target.value)} placeholder="Enter account number" /></label>
        <label className="field-group">Amount (PKR)<Input value={amount} onChange={e => setAmount(e.target.value)} placeholder="0.00" type="number" min="0.01" step="any" /></label>
        {error && <div role="alert"><Badge status="danger">{error}</Badge></div>}{success && <div role="status"><Badge status="success">{success}</Badge></div>}
        <Button variant="primary" onClick={send} disabled={submitting || !accountNumber || !to.trim()} className="w-full">{submitting ? "Sending..." : "Send Now"}</Button>
      </Card>
      <Card className="transfer-summary">
        <p className="ui-label">Transfer Summary</p><h2 className="mt-2 text-xl">Review the details</h2>
        <dl className="mt-5 divide-y divide-border-soft">
          <div className="flex items-center justify-between gap-4 py-4"><dt className="text-sm text-text-secondary">From account</dt><dd className="font-mono text-sm font-semibold">•••• {accountNumber.slice(-4) || "—"}</dd></div>
          <div className="flex items-center justify-between gap-4 py-4"><dt className="text-sm text-text-secondary">Recipient</dt><dd className="font-mono text-sm font-semibold">{to ? `•••• ${to.slice(-4)}` : "Not selected"}</dd></div>
          <div className="flex items-center justify-between gap-4 py-4"><dt className="text-sm text-text-secondary">Available balance</dt><dd className="text-sm font-semibold tabular-nums">PKR {balance.toLocaleString()}</dd></div>
        </dl>
        <div className="mt-4 border-t border-border pt-5"><p className="text-xs text-text-secondary">Transfer amount</p><p className="mt-1 font-display text-2xl tabular-nums">PKR {Number(amount || 0).toLocaleString()}</p></div>
      </Card>
    </section>
  </main></div>;
}
