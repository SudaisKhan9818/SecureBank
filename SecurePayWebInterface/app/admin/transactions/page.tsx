"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Landmark, RefreshCw, ShieldCheck, Store, XCircle } from "lucide-react";
import { Badge, Button, Card, Input, PageHeader } from "@/components/ui";
import Topbar from "@/components/Topbar";
import {
  approveBranchSettlement,
  approvePendingSettlement,
  getMyAccounts,
  getPendingSettlementRequests,
  rejectPendingSettlement,
  simulateBankConfirmation,
} from "@/lib/api";
import { useProtectedPage } from "@/lib/auth";

type ApiRecord = Record<string, unknown>;

function recordsFrom(response: unknown): ApiRecord[] {
  if (Array.isArray(response)) return response as ApiRecord[];
  if (response && typeof response === "object") {
    const rows = (response as ApiRecord).requests ?? (response as ApiRecord).Requests;
    return Array.isArray(rows) ? rows as ApiRecord[] : [];
  }
  return [];
}

function valueOf(row: ApiRecord, key: string) {
  return row[key] ?? row[key[0].toUpperCase() + key.slice(1)];
}

function maskedCnic(value: unknown) {
  const finalDigit = String(value ?? "").replace(/\D/g, "").slice(-1);
  return finalDigit ? `XXXXX-XXXXXXX-${finalDigit}` : "Not available";
}

export default function AdminTransactionsPage() {
  const authenticated = useProtectedPage();
  const [hide, setHide] = useState(false);
  const [balance, setBalance] = useState(0);
  const [requests, setRequests] = useState<ApiRecord[]>([]);
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [pending, account] = await Promise.all([getPendingSettlementRequests(), getMyAccounts().catch(() => null)]);
      setRequests(recordsFrom(pending));
      const ownAccount = Array.isArray(account) ? account[0] : account && typeof account === "object" ? account as ApiRecord : null;
      setBalance(Number(ownAccount?.balance ?? ownAccount?.Balance ?? ownAccount?.currentBalance ?? 0));
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!authenticated) return;
    let active = true;
    Promise.all([getPendingSettlementRequests(), getMyAccounts().catch(() => null)])
      .then(([pending, account]) => {
        if (!active) return;
        setRequests(recordsFrom(pending));
        const ownAccount = Array.isArray(account) ? account[0] : account && typeof account === "object" ? account as ApiRecord : null;
        setBalance(Number(ownAccount?.balance ?? ownAccount?.Balance ?? ownAccount?.currentBalance ?? 0));
        setError("");
      })
      .catch((e: unknown) => { if (active) setError(e instanceof Error ? e.message : String(e)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [authenticated]);

  const runAction = async (id: string, action: () => Promise<unknown>, successMessage: (result: ApiRecord) => string) => {
    setBusyId(id);
    setError("");
    setNotice("");
    try {
      const result = await action() as ApiRecord;
      setNotice(successMessage(result));
      await load();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusyId("");
    }
  };

  const reject = async (id: string) => {
    const reason = reasons[id]?.trim() ?? "";
    if (!reason) { setError("Enter a reason before rejecting this request."); return; }
    await runAction(id, () => rejectPendingSettlement(id, reason), () => "Request rejected. The customer balance was not changed.");
  };

  if (!authenticated) return null;
  return <div>
    <Topbar balance={balance} hide={hide} setHide={setHide} />
    <main className="app-page">
      <PageHeader title="Settlement review" description="Two review stages are simulated here. Each decision is recorded with the operator and time." action={<Button variant="secondary" onClick={() => void load()} disabled={loading}><RefreshCw aria-hidden="true" />Refresh queue</Button>} />
      <Card className="flex items-start gap-3 border-warning">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-warning" aria-hidden="true" />
        <div><p className="font-semibold">Developer mode — no live bank or branch connection</p><p className="mt-1 text-sm text-text-secondary">Raast / IBFT requests first receive simulated State Bank settlement confirmation, then branch verification. Only branch approval credits the customer. Cash deposits go directly to branch verification.</p></div>
      </Card>
      {error && <div role="alert"><Badge status="danger">{error}</Badge></div>}
      {notice && <div role="status"><Badge status="success">{notice}</Badge></div>}
      {loading ? <Card className="py-10 text-center text-text-secondary">Loading settlement requests...</Card> : requests.length === 0 ? <Card className="py-10 text-center"><CheckCircle2 className="mx-auto h-8 w-8 text-success-foreground" /><h2 className="mt-3 font-semibold">No requests awaiting review</h2><p className="mt-1 text-sm text-text-secondary">Pending funding and withdrawal requests will appear here.</p></Card> : <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {requests.map((request) => {
          const id = String(valueOf(request, "transactionId") ?? "");
          const type = String(valueOf(request, "type") ?? "Request");
          const status = String(valueOf(request, "status") ?? "Pending");
          const isDeposit = type.toLowerCase() === "deposit";
          const customer = (valueOf(request, "customer") ?? {}) as ApiRecord;
          const date = valueOf(request, "createdAt");
          const token = String(valueOf(request, "securePayReference") ?? "");
          const bank = String(valueOf(request, "sourceBankName") ?? "");
          const last4 = String(valueOf(request, "sourceAccountLast4") ?? "");
          const branch = String(valueOf(request, "branchName") ?? "");
          const method = String(valueOf(request, "fundingMethod") ?? valueOf(request, "withdrawalDestinationType") ?? "");
          const externalReference = String(valueOf(request, "externalReferenceId") ?? "");
          const withdrawalLast4 = String(valueOf(request, "withdrawalDestinationLast4") ?? "");
          const isBankReview = status === "PendingBank";
          const isBranchReview = status === "PendingBranch";
          const isWithdrawalReview = type.toLowerCase() === "withdrawal" && status === "Pending";
          const fullName = String(valueOf(customer, "fullName") ?? "Customer");
          return <Card key={id} className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3"><div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-full bg-surface-2 text-text-primary">{isBankReview ? <Landmark className="h-5 w-5" /> : isBranchReview ? <Store className="h-5 w-5" /> : <ShieldCheck className="h-5 w-5" />}</span><div><h2 className="font-semibold">{isDeposit ? "Incoming funds" : "Cash withdrawal / transfer out"}</h2><p className="mt-1 text-sm text-text-secondary">{isBankReview ? "Awaiting simulated State Bank confirmation" : isBranchReview ? "Awaiting branch verification" : "Awaiting withdrawal approval"}</p></div></div><Badge status="warning">{status === "PendingBank" ? "PENDING · BANK" : status === "PendingBranch" ? "PENDING · BRANCH" : "PENDING"}</Badge></div>
            <section className="rounded-xl border border-border bg-surface-2 p-4" aria-label="Customer profile">
              <h3 className="font-semibold">Customer profile</h3>
              <dl className="mt-3 grid grid-cols-1 gap-x-5 gap-y-3 sm:grid-cols-2">
                <div><dt className="text-sm text-text-secondary">Full name</dt><dd className="mt-1 break-words font-medium">{fullName}</dd></div>
                <div><dt className="text-sm text-text-secondary">Email</dt><dd className="mt-1 break-all font-medium">{String(valueOf(customer, "email") ?? "Not provided")}</dd></div>
                <div><dt className="text-sm text-text-secondary">Phone</dt><dd className="mt-1 font-medium">{String(valueOf(customer, "phone") ?? "Not provided")}</dd></div>
                <div><dt className="text-sm text-text-secondary">CNIC</dt><dd className="mt-1 font-medium">{maskedCnic(valueOf(customer, "cnic"))}</dd></div>
                <div><dt className="text-sm text-text-secondary">SecurePay account</dt><dd className="mt-1 break-all font-mono">{String(valueOf(request, "accountNumber") ?? "—")}</dd></div>
                <div><dt className="text-sm text-text-secondary">Account type · KYC</dt><dd className="mt-1 font-medium">{String(valueOf(request, "accountType") ?? "—")} · {String(valueOf(request, "kycStatus") ?? "Unknown")}</dd></div>
              </dl>
            </section>
            <section aria-label="Complete request details">
              <h3 className="font-semibold">Request details</h3>
              <dl className="mt-3 grid grid-cols-1 gap-x-5 gap-y-3 sm:grid-cols-2">
                <div><dt className="text-sm text-text-secondary">Amount</dt><dd className="mt-1 text-lg font-bold">PKR {Number(valueOf(request, "amount") ?? 0).toLocaleString()}</dd></div>
                <div><dt className="text-sm text-text-secondary">Method</dt><dd className="mt-1 font-medium">{method}</dd></div>
                <div><dt className="text-sm text-text-secondary">SecurePay reference</dt><dd className="mt-1 font-mono font-semibold">{token}</dd></div>
                <div><dt className="text-sm text-text-secondary">Submitted</dt><dd className="mt-1">{date ? new Date(String(date)).toLocaleString() : "Unavailable"}</dd></div>
                {bank && <div><dt className="text-sm text-text-secondary">Source bank · account</dt><dd className="mt-1">{bank} · •••• {last4}</dd></div>}
                {externalReference && <div><dt className="text-sm text-text-secondary">Raast / IBFT reference</dt><dd className="mt-1 break-all">{externalReference}</dd></div>}
                {branch && <div><dt className="text-sm text-text-secondary">Branch</dt><dd className="mt-1">{branch}</dd></div>}
                {!isDeposit && withdrawalLast4 && <div><dt className="text-sm text-text-secondary">Destination account</dt><dd className="mt-1">•••• {withdrawalLast4}</dd></div>}
                {isBranchReview && Boolean(valueOf(request, "bankConfirmationAt")) && <div><dt className="text-sm text-text-secondary">State Bank simulation</dt><dd className="mt-1">{new Date(String(valueOf(request, "bankConfirmationAt"))).toLocaleString()} · {String(valueOf(request, "bankConfirmedBy") ?? "Top Admin")}</dd></div>}
              </dl>
            </section>
            <div className="space-y-3 border-t border-border pt-4">
              {isBankReview && <Button variant="primary" onClick={() => void runAction(id, () => simulateBankConfirmation(id), () => "Simulated State Bank settlement recorded. The request is now waiting for branch approval; balance unchanged.")} disabled={busyId === id || !id} className="w-full"><Landmark aria-hidden="true" />{busyId === id ? "Processing..." : "Simulate State Bank Confirmation"}</Button>}
              {isBranchReview && <Button variant="primary" onClick={() => void runAction(id, () => approveBranchSettlement(id), (result) => `Branch approval recorded. Funds settled; new balance PKR ${Number(valueOf(result, "newBalance") ?? 0).toLocaleString()}.`)} disabled={busyId === id || !id} className="w-full"><Store aria-hidden="true" />{busyId === id ? "Processing..." : "Approve Branch Verification & Settle"}</Button>}
              {isWithdrawalReview && <Button variant="primary" onClick={() => void runAction(id, () => approvePendingSettlement(id), (result) => `Withdrawal approved. New balance PKR ${Number(valueOf(result, "newBalance") ?? 0).toLocaleString()}.`)} disabled={busyId === id || !id} className="w-full"><CheckCircle2 aria-hidden="true" />{busyId === id ? "Processing..." : "Approve Withdrawal Request"}</Button>}
              <label className="field-group">Rejection reason<Input value={reasons[id] ?? ""} onChange={(event) => setReasons((current) => ({ ...current, [id]: event.target.value }))} placeholder="Why could this request not be verified?" maxLength={200} /></label>
              <Button variant="danger" onClick={() => void reject(id)} disabled={busyId === id || !id} className="w-full"><XCircle aria-hidden="true" />{busyId === id ? "Processing..." : "Reject Request"}</Button>
            </div>
          </Card>;
        })}
      </div>}
    </main>
  </div>;
}
