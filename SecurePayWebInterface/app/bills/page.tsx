"use client";

import { useCallback, useEffect, useState } from "react";
import { Badge, Button, Card, PageHeader } from "@/components/ui";
import Topbar from "@/components/Topbar";
import { createBill, deleteBill, getBills, getMyAccounts, markBillPaid } from "@/lib/api";
import { useProtectedPage } from "@/lib/auth";

type Bill = { id: string; title: string; amount: number; dueDate: string; isPaid: boolean; isRecurring: boolean };
type ApiRecord = Record<string, unknown>;
type BillStatus = "upcoming" | "overdue" | "paid";

function formatDueDate(value: string) {
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  const date = dateOnly
    ? new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]))
    : new Date(value);
  return Number.isNaN(date.getTime()) ? "Date unavailable" : date.toLocaleDateString();
}

export default function BillsPage() {
  const authenticated = useProtectedPage();
  const [rows, setRows] = useState<Bill[]>([]);
  const [status, setStatus] = useState<BillStatus>("upcoming");
  const [balance, setBalance] = useState(0);
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [recurring, setRecurring] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getBills(status);
      setRows(Array.isArray(data) ? data as Bill[] : []);
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load bill reminders.");
      setRows([]);
      return false;
    } finally {
      setLoading(false);
    }
  }, [status]);

  useEffect(() => {
    if (!authenticated) return;
    let active = true;
    getBills(status).then((data) => {
      if (!active) return;
      setRows(Array.isArray(data) ? data as Bill[] : []);
      setError("");
      setLoading(false);
    }).catch((cause: unknown) => {
      if (!active) return;
      setError(cause instanceof Error ? cause.message : "Could not load bill reminders.");
      setRows([]);
      setLoading(false);
    });
    getMyAccounts().then((response) => {
      if (!active) return;
      const data = response as ApiRecord | ApiRecord[];
      const account = Array.isArray(data) ? data[0] : data;
      setBalance(Number(account?.balance ?? account?.Balance ?? account?.currentBalance ?? account?.CurrentBalance ?? 0));
    }).catch(() => {});
    return () => { active = false; };
  }, [authenticated, load, status]);

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setSuccess("");
    const cleanTitle = title.trim();
    const numericAmount = Number(amount);
    if (!cleanTitle || cleanTitle.length > 100 || !Number.isFinite(numericAmount) || numericAmount <= 0 || !dueDate) {
      setError("Enter a bill name, positive amount, and due date.");
      return;
    }
    setSaving(true);
    try {
      await createBill({ title: cleanTitle, amount: numericAmount, dueDate, isRecurring: recurring, category: "Bills" });
      setTitle("");
      setAmount("");
      setDueDate("");
      setRecurring(false);
      setSuccess("Bill reminder added.");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not add the bill reminder.");
    } finally {
      setSaving(false);
    }
  };

  const markPaid = async (bill: Bill) => {
    setBusyId(bill.id);
    setError("");
    setSuccess("");
    try {
      await markBillPaid(bill.id);
      setSuccess("Bill marked as paid.");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update this reminder.");
    } finally {
      setBusyId("");
    }
  };

  const remove = async (bill: Bill) => {
    if (!window.confirm(`Delete the “${bill.title}” reminder? This cannot be undone.`)) return;
    setBusyId(bill.id);
    setError("");
    setSuccess("");
    try {
      await deleteBill(bill.id);
      setSuccess("Bill reminder deleted.");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not delete this reminder.");
    } finally {
      setBusyId("");
    }
  };

  if (!authenticated) return null;
  return <>
    <Topbar balance={balance} hide={false} setHide={() => {}} />
    <main className="app-page space-y-5">
      <PageHeader title="Bill reminders" description="Keep upcoming bills in view." />
      {error && <div role="alert"><Badge status="danger">{error}</Badge></div>}
      {success && <div role="status"><Badge status="success">{success}</Badge></div>}
      <Card>
        <form className="grid gap-3 sm:grid-cols-2" onSubmit={submit}>
          <label className="field-group sm:col-span-2" htmlFor="bill-title">Bill name<input id="bill-title" className="ui-input mt-2" maxLength={100} placeholder="For example, electricity" value={title} onChange={(event) => setTitle(event.target.value)} required /></label>
          <label className="field-group" htmlFor="bill-amount">Amount (PKR)<input id="bill-amount" className="ui-input mt-2" type="number" min="0.01" step="0.01" inputMode="decimal" placeholder="0.00" value={amount} onChange={(event) => setAmount(event.target.value)} required /></label>
          <label className="field-group" htmlFor="bill-due-date">Due date<input id="bill-due-date" className="ui-input mt-2" type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} required /></label>
          <label className="flex min-h-11 items-center gap-2 sm:col-span-2"><input type="checkbox" checked={recurring} onChange={(event) => setRecurring(event.target.checked)} />Repeat monthly</label>
          <Button type="submit" variant="primary" disabled={saving} className="sm:col-span-2">{saving ? "Adding reminder…" : "Add reminder"}</Button>
        </form>
      </Card>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter bill reminders">
        {(["upcoming", "overdue", "paid"] as const).map((item) => <Button key={item} variant={status === item ? "primary" : "secondary"} aria-pressed={status === item} onClick={() => { setLoading(true); setError(""); setStatus(item); }}>{item[0].toUpperCase() + item.slice(1)}</Button>)}
      </div>
      {loading ? <Card role="status" className="py-8 text-center text-text-secondary">Loading reminders…</Card> : rows.length === 0 ? <Card className="py-8 text-center text-text-secondary">No bill reminders in this list.</Card> : <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {rows.map((bill) => <Card key={bill.id} className="flex min-w-0 flex-col justify-between gap-4">
          <div className="min-w-0">
            <p className="break-words font-semibold">{bill.title}</p>
            <p className="mt-1 text-sm text-text-secondary">PKR {Number(bill.amount).toLocaleString()} · Due {formatDueDate(bill.dueDate)} {bill.isRecurring ? "· Monthly" : ""}</p>
            {status === "overdue" && <Badge status="danger" className="mt-2">Overdue</Badge>}
            {bill.isPaid && <Badge status="success" className="mt-2">Paid</Badge>}
          </div>
          <div className="flex flex-wrap gap-2">
            {!bill.isPaid && <Button variant="secondary" onClick={() => void markPaid(bill)} disabled={busyId === bill.id}>{busyId === bill.id ? "Updating…" : "Mark paid"}</Button>}
            <Button variant="danger" onClick={() => void remove(bill)} disabled={busyId === bill.id}>{busyId === bill.id ? "Working…" : "Delete"}</Button>
          </div>
        </Card>)}
      </div>}
    </main>
  </>;
}
