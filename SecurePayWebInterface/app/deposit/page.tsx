"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeftRight, CheckCircle2, Clock3, Info, Landmark, XCircle } from "lucide-react";
import { Badge, Button, Card, Input, PageHeader } from "@/components/ui";
import Topbar from "@/components/Topbar";
import { useProtectedPage } from "@/lib/auth";
import { getMyAccounts, getStatement, requestCashWithdrawal, requestFunding } from "@/lib/api";

type Method = "OtherBank" | "BranchCash";
type AccountResponse = Record<string, unknown>;
type RequestReceipt = {
  transactionId: string;
  reference: string;
  amount: number;
  kind: "funding" | "withdrawal";
  method: string;
  bankName: string;
  sourceLast4: string;
  externalReference: string;
  branchName: string;
  destination: string;
  date: string;
  status: "Pending" | "PendingBank" | "PendingBranch" | "Completed" | "Rejected";
  newBalance?: number;
  decisionReason?: string;
  decisionTime?: string;
  bankConfirmationTime?: string;
  branchApprovalTime?: string;
};

function statementRows(response: unknown): AccountResponse[] {
  if (Array.isArray(response)) return response as AccountResponse[];
  if (!response || typeof response !== "object") return [];
  const rows = (response as AccountResponse).transactions ?? (response as AccountResponse).Transactions;
  return Array.isArray(rows) ? rows as AccountResponse[] : [];
}

function lastFour(value: string) {
  const normalized = value.trim();
  return normalized.length <= 4 ? normalized : normalized.slice(-4);
}

export default function AddMoneyPage() {
  const authenticated = useProtectedPage();
  const [hide, setHide] = useState(false);
  const [accountNumber, setAccountNumber] = useState("");
  const [balance, setBalance] = useState(0);
  const [mode, setMode] = useState<"add" | "withdraw">("add");
  const [method, setMethod] = useState<Method>("OtherBank");
  const [amount, setAmount] = useState("");
  const [sourceBankName, setSourceBankName] = useState("");
  const [sourceAccountNumber, setSourceAccountNumber] = useState("");
  const [referenceId, setReferenceId] = useState("");
  const [branchName, setBranchName] = useState("");
  const [destinationType, setDestinationType] = useState("ATM");
  const [destinationAccountNumber, setDestinationAccountNumber] = useState("");
  const [error, setError] = useState("");
  const [receipt, setReceipt] = useState<RequestReceipt | null>(null);
  const [busy, setBusy] = useState(false);

  const refreshAccount = useCallback(async () => {
    const response = await getMyAccounts();
    const data = response as AccountResponse | AccountResponse[];
    const account = Array.isArray(data) ? data[0] : ((data?.accounts as AccountResponse[] | undefined)?.[0] ?? data);
    setAccountNumber(String(account?.accountNumber ?? account?.AccountNumber ?? ""));
    setBalance(Number(account?.balance ?? account?.Balance ?? account?.currentBalance ?? account?.CurrentBalance ?? 0));
  }, []);

  useEffect(() => {
    if (!authenticated) return;
    let active = true;
    getMyAccounts().then((response) => {
      if (!active) return;
      const data = response as AccountResponse | AccountResponse[];
      const account = Array.isArray(data) ? data[0] : ((data?.accounts as AccountResponse[] | undefined)?.[0] ?? data);
      setAccountNumber(String(account?.accountNumber ?? account?.AccountNumber ?? ""));
      setBalance(Number(account?.balance ?? account?.Balance ?? account?.currentBalance ?? account?.CurrentBalance ?? 0));
    }).catch((e: unknown) => { if (active) setError(e instanceof Error ? e.message : String(e)); });
    return () => { active = false; };
  }, [authenticated]);

  useEffect(() => {
    if (!receipt || !["Pending", "PendingBank", "PendingBranch"].includes(receipt.status)) return;
    let active = true;
    const checkStatus = async () => {
      try {
        const statement = await getStatement();
        const transaction = statementRows(statement).find((row) => String(row.id ?? row.Id ?? "") === receipt.transactionId);
        if (!active || !transaction) return;
        const rawStatus = String(transaction.status ?? transaction.Status ?? "Pending").toLowerCase();
        if (["pendingbank", "pendingbranch", "pending"].includes(rawStatus)) {
          const status = rawStatus === "pendingbank" ? "PendingBank" : rawStatus === "pendingbranch" ? "PendingBranch" : "Pending";
          setReceipt((current) => current?.transactionId === receipt.transactionId && (current.status !== status
            || current.bankConfirmationTime !== String(transaction.bankConfirmationAt ?? transaction.BankConfirmationAt ?? "")
            || current.branchApprovalTime !== String(transaction.branchApprovalAt ?? transaction.BranchApprovalAt ?? "")) ? {
              ...current,
              status,
              bankConfirmationTime: String(transaction.bankConfirmationAt ?? transaction.BankConfirmationAt ?? current.bankConfirmationTime ?? ""),
              branchApprovalTime: String(transaction.branchApprovalAt ?? transaction.BranchApprovalAt ?? current.branchApprovalTime ?? ""),
            } : current);
        }
        if (rawStatus === "completed" || rawStatus === "success") {
          const settledBalance = transaction.balanceAfterSettlement ?? transaction.BalanceAfterSettlement;
          setReceipt((current) => current?.transactionId === receipt.transactionId && current.status === "Pending" ? {
            ...current,
            status: "Completed",
            bankName: String(transaction.sourceBankName ?? transaction.SourceBankName ?? current.bankName),
            sourceLast4: String(transaction.sourceAccountLast4 ?? transaction.SourceAccountLast4 ?? current.sourceLast4),
            externalReference: String(transaction.externalReferenceId ?? transaction.ExternalReferenceId ?? current.externalReference),
            branchName: String(transaction.branchName ?? transaction.BranchName ?? current.branchName),
            method: String(transaction.fundingMethod ?? transaction.FundingMethod ?? current.method),
            newBalance: settledBalance === null || settledBalance === undefined ? undefined : Number(settledBalance),
            decisionTime: String(transaction.decisionAt ?? transaction.DecisionAt ?? new Date().toISOString()),
            bankConfirmationTime: String(transaction.bankConfirmationAt ?? transaction.BankConfirmationAt ?? current.bankConfirmationTime ?? ""),
            branchApprovalTime: String(transaction.branchApprovalAt ?? transaction.BranchApprovalAt ?? new Date().toISOString()),
          } : current);
          await refreshAccount().catch(() => undefined);
        } else if (["rejected", "failed"].includes(rawStatus)) {
          setReceipt((current) => current?.transactionId === receipt.transactionId && current.status === "Pending" ? {
            ...current,
            status: "Rejected",
            decisionReason: String(transaction.decisionReason ?? transaction.DecisionReason ?? "The bank confirmation could not be matched."),
            decisionTime: String(transaction.decisionAt ?? transaction.DecisionAt ?? new Date().toISOString()),
          } : current);
        }
      } catch {
        // Keep the recorded request visible; a temporary refresh error must not imply a settlement.
      }
    };
    void checkStatus();
    const timer = window.setInterval(() => void checkStatus(), 5000);
    return () => { active = false; window.clearInterval(timer); };
  }, [receipt, refreshAccount]);

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    const value = Number(amount);
    if (!Number.isFinite(value) || value <= 0) { setError("Amount must be greater than 0"); return; }
    if (mode === "withdraw" && value > balance) { setError("Insufficient Balance"); return; }

    setBusy(true);
    try {
      const response = mode === "add"
        ? await requestFunding({
            Amount: value, SourceType: method, IdempotencyKey: crypto.randomUUID(),
            SourceBankName: method === "OtherBank" ? sourceBankName.trim() : null,
            SourceAccountNumber: method === "OtherBank" ? sourceAccountNumber.trim() : null,
            ReferenceId: method === "OtherBank" ? referenceId.trim() : null,
            BranchName: method === "BranchCash" ? branchName.trim() : null,
          })
        : await requestCashWithdrawal({
            Amount: value, DestinationType: destinationType, IdempotencyKey: crypto.randomUUID(),
            DestinationAccountNumber: destinationType === "OtherBank" ? destinationAccountNumber.trim() : null,
          });

      const body = response as Record<string, unknown>;
      const id = String(body.transactionId ?? body.TransactionId ?? "");
      if (!id) throw new Error("SecurePay did not return a request reference. Please check Transactions before retrying.");
      const token = String(body.securePayReference ?? body.SecurePayReference ?? body.referenceId ?? body.ReferenceId ?? "");
      setReceipt({
        transactionId: id,
        reference: token,
        amount: value,
        kind: mode === "add" ? "funding" : "withdrawal",
        method: mode === "add" ? (method === "OtherBank" ? "Raast / IBFT" : "Cash deposit at branch") : destinationType === "ATM" ? "ATM cash withdrawal" : "Transfer to another bank",
        bankName: mode === "add" && method === "OtherBank" ? sourceBankName.trim() : "",
        sourceLast4: mode === "add" && method === "OtherBank" ? lastFour(sourceAccountNumber) : "",
        externalReference: mode === "add" && method === "OtherBank" ? referenceId.trim() : "",
        branchName: mode === "add" && method === "BranchCash" ? branchName.trim() : "",
        destination: mode === "withdraw" && destinationType === "OtherBank" ? `Account ending ${lastFour(destinationAccountNumber)}` : destinationType === "ATM" ? "ATM" : "Other bank account",
        date: new Date().toISOString(),
        status: (String(body.status ?? body.Status ?? "Pending") as RequestReceipt["status"]),
      });
      setAmount("");
      setSourceAccountNumber("");
      await refreshAccount();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const receiptCompleted = receipt?.status === "Completed";
  const receiptRejected = receipt?.status === "Rejected";
  const receiptPendingBank = receipt?.status === "PendingBank";
  const receiptPendingBranch = receipt?.status === "PendingBranch";
  const receiptPending = !receiptCompleted && !receiptRejected;
  if (!authenticated) return null;
  return <div>
    <Topbar balance={balance} hide={hide} setHide={setHide} />
    <main className="app-page">
      <PageHeader title={mode === "add" ? "Add Money" : "Cash Withdrawal / Transfer Out"} description="Requests stay pending until settlement is confirmed." />
      <Card className="mb-5 flex items-start gap-3 border-warning">
        <Info className="mt-0.5 h-5 w-5 shrink-0 text-warning" aria-hidden="true" />
        <div><p className="font-semibold">Developer Mode: real bank connection is not available.</p><p className="mt-1 text-sm text-text-secondary">An administrator simulates bank settlement or the confirmation webhook. Your balance changes only after approval.</p></div>
      </Card>
      <Card className="mb-5"><p className="font-semibold">SecurePay does not create money. Funds must come from another verified bank, JazzCash/Easypaisa, or cash deposited at a branch.</p></Card>

      {receipt ? <Card className="max-w-3xl space-y-5" aria-live="polite">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3"><span className={`flex h-11 w-11 items-center justify-center rounded-full ${receiptCompleted ? "bg-success-surface text-success-foreground" : receiptRejected ? "bg-danger-surface text-danger-foreground" : "bg-warning-surface text-warning"}`}>{receiptCompleted ? <CheckCircle2 className="h-5 w-5" /> : receiptRejected ? <XCircle className="h-5 w-5" /> : <Clock3 className="h-5 w-5" />}</span><div><h2 className="text-xl font-bold">{receiptCompleted ? (receipt.kind === "funding" ? "Funds Received — SUCCESS" : "Withdrawal Completed") : receiptRejected ? (receipt.kind === "funding" ? "Bank Confirmation Failed" : "Withdrawal Request Declined") : receipt.kind === "withdrawal" ? "Withdrawal Request Received" : receiptPendingBranch ? "Pending Branch Approval" : receiptPendingBank ? "Pending State Bank Confirmation" : "Funding Request Received"}</h2><p className="mt-1 text-sm text-text-secondary">{receiptCompleted ? "Settlement confirmed" : receiptRejected ? "Balance unchanged" : receiptPendingBranch ? "State Bank simulation complete. Branch review is next." : "Pending approval"}</p></div></div>
          <Badge status={receiptCompleted ? "success" : receiptRejected ? "danger" : "warning"}>{receiptCompleted ? "COMPLETED" : receiptRejected ? "REJECTED" : receiptPendingBranch ? "PENDING · BRANCH" : receiptPendingBank ? "PENDING · STATE BANK" : "PENDING"}</Badge>
        </div>
        {receiptPending && <p className="rounded-xl border border-warning bg-warning-surface p-4 text-sm leading-6 text-text-primary">
          {receipt.kind === "funding"
            ? receiptPendingBank
              ? "We are waiting for bank settlement confirmation. SecurePay is in developer mode, so the Top Admin simulates this confirmation. Your balance is unchanged."
              : receiptPendingBranch
                ? "Bank settlement has been simulated. The request is now with the branch for final verification. Your balance remains unchanged until branch approval."
                : "Your request is recorded and waiting for review. Your available balance has not changed."
            : "Your request is recorded. The Top Admin will review it. Your available balance will be reduced only after approval."}
        </p>}
        {receipt.kind === "funding" && receiptPending && <ol className={`grid grid-cols-1 gap-2 text-sm ${receipt.method.toLowerCase().includes("raast") ? "sm:grid-cols-3" : "sm:grid-cols-2"}`} aria-label="Funding approval stages">{receipt.method.toLowerCase().includes("raast") && <li className={`rounded-lg border p-3 ${receipt.status === "PendingBank" ? "border-warning bg-warning-surface font-semibold" : "border-border bg-surface-2"}`}>1. State Bank settlement</li>}<li className={`rounded-lg border p-3 ${receiptPendingBranch ? "border-warning bg-warning-surface font-semibold" : "border-border bg-surface-2"}`}>{receipt.method.toLowerCase().includes("raast") ? "2. Branch verification" : "1. Branch cash verification"}</li><li className="rounded-lg border border-border bg-surface-2 p-3">Funds credited after approval</li></ol>}
        {receiptCompleted && receipt.bankConfirmationTime && <p className="text-sm text-text-secondary">State Bank settlement simulated: {new Date(receipt.bankConfirmationTime).toLocaleString()}{receipt.branchApprovalTime ? ` · Branch approved: ${new Date(receipt.branchApprovalTime).toLocaleString()}` : ""}</p>}
        <dl className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
          <div><dt className="text-sm text-text-secondary">Amount</dt><dd className={`mt-1 text-lg ${receiptCompleted ? "font-bold text-success-foreground" : "font-semibold text-text-secondary"}`}>PKR {receipt.amount.toLocaleString()}</dd></div>
          <div><dt className="text-sm text-text-secondary">Method</dt><dd className="mt-1 font-semibold">{receipt.method}</dd></div>
          {receipt.bankName && <div><dt className="text-sm text-text-secondary">From bank</dt><dd className="mt-1 font-semibold">{receipt.bankName} •••• {receipt.sourceLast4}</dd></div>}
          {receipt.externalReference && <div><dt className="text-sm text-text-secondary">Raast / IBFT reference</dt><dd className="mt-1 break-all font-semibold">{receipt.externalReference}</dd></div>}
          {receipt.branchName && <div><dt className="text-sm text-text-secondary">Branch</dt><dd className="mt-1 font-semibold">{receipt.branchName}</dd></div>}
          {receipt.kind === "withdrawal" && <div><dt className="text-sm text-text-secondary">Destination</dt><dd className="mt-1 font-semibold">{receipt.destination}</dd></div>}
          <div><dt className="text-sm text-text-secondary">SecurePay token</dt><dd className="mt-1 font-mono font-semibold">{receipt.reference}</dd></div>
          <div><dt className="text-sm text-text-secondary">{receiptCompleted ? "Confirmed at" : receiptRejected ? "Decision time" : "Submitted"}</dt><dd className="mt-1 font-semibold">{new Date(receipt.decisionTime ?? receipt.date).toLocaleString()}</dd></div>
          {receiptCompleted && receipt.newBalance !== undefined && <div><dt className="text-sm text-text-secondary">New balance</dt><dd className="mt-1 font-semibold">PKR {receipt.newBalance.toLocaleString()}</dd></div>}
        </dl>
        {receiptRejected && <p className="rounded-xl border border-danger bg-danger-surface p-4 text-sm"><strong>Reason: </strong>{receipt.decisionReason}</p>}
        {receipt.kind === "funding" && receipt.branchName && receipt.status === "Pending" && <p className="rounded-xl bg-surface-2 p-4 text-sm">Take this token with cash to any SecurePay branch. The cashier will verify and approve the deposit.</p>}
        <div className="flex flex-wrap gap-3">
          <Link href={`/transactions?requestId=${encodeURIComponent(receipt.transactionId)}`} className="ui-button ui-button-primary"><ArrowLeftRight className="h-[18px] w-[18px]" />View Transactions</Link>
          <Button onClick={() => setReceipt(null)}>Done</Button>
        </div>
      </Card> : <>
        <div className="mb-5 flex flex-wrap gap-2" role="group" aria-label="Request type">
          <Button variant={mode === "add" ? "primary" : "secondary"} onClick={() => { setMode("add"); setError(""); }}><Landmark aria-hidden="true" />Add Money</Button>
          <Button variant={mode === "withdraw" ? "primary" : "secondary"} onClick={() => { setMode("withdraw"); setError(""); }}><ArrowLeftRight aria-hidden="true" />Cash Withdrawal / Transfer Out</Button>
        </div>
        <Card as="form" onSubmit={submit} className="max-w-2xl space-y-4">
          <label className="field-group">Your SecurePay account<Input value={accountNumber} readOnly aria-label="Your SecurePay account number" placeholder="Your account number" /></label>
          {mode === "add" ? <>
            <label className="field-group">Funding method
              <select value={method} onChange={e => setMethod(e.target.value as Method)} className="ui-input mt-2 w-full"><option value="OtherBank">From another bank (Raast / IBFT)</option><option value="BranchCash">Cash deposit at branch</option></select>
            </label>
            {method === "OtherBank" ? <>
              <label className="field-group">Source bank name<Input value={sourceBankName} onChange={e => setSourceBankName(e.target.value)} placeholder="Bank name" required maxLength={60} /></label>
              <label className="field-group">Source account number<Input value={sourceAccountNumber} onChange={e => setSourceAccountNumber(e.target.value)} placeholder="Account number" required maxLength={34} /></label>
              <label className="field-group">Raast / IBFT reference ID<Input value={referenceId} onChange={e => setReferenceId(e.target.value)} placeholder="Transfer reference" required maxLength={50} /></label>
            </> : <label className="field-group">SecurePay branch name or code<Input value={branchName} onChange={e => setBranchName(e.target.value)} placeholder="Branch name or code" required maxLength={100} /></label>}
          </> : <>
            <label className="field-group">Destination
              <select value={destinationType} onChange={e => setDestinationType(e.target.value)} className="ui-input mt-2 w-full"><option value="ATM">ATM cash withdrawal</option><option value="OtherBank">Other bank account</option></select>
            </label>
            {destinationType === "OtherBank" && <label className="field-group">Destination account number<Input value={destinationAccountNumber} onChange={e => setDestinationAccountNumber(e.target.value)} placeholder="Account number" required maxLength={34} /></label>}
          </>}
          <label className="field-group">Amount (PKR)<Input value={amount} onChange={e => setAmount(e.target.value)} placeholder="0.00" type="number" min="0.01" step="0.01" required /></label>
          {error && <div role="alert"><Badge status="danger">{error}</Badge></div>}
          <Button type="submit" variant="primary" disabled={busy || !accountNumber} className="w-full">{busy ? "Submitting request..." : mode === "add" ? "Submit Funding Request" : "Submit Withdrawal Request"}</Button>
          {mode === "withdraw" && <p className="text-sm text-text-secondary">Available balance: PKR {balance.toLocaleString()}. Funds are deducted only after administrator approval.</p>}
        </Card>
      </>}
    </main>
  </div>;
}
