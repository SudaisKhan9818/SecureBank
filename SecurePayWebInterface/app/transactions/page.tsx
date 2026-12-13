"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowDownLeft, ArrowUpRight, CheckCircle2, Clock3, RefreshCw, XCircle } from "lucide-react";
import { Badge, Button, Card, PageHeader } from "@/components/ui";
import Topbar from "@/components/Topbar";
import { getMyAccounts, getStatement, searchTransactions, updateTransactionCategory } from "@/lib/api";
import { useProtectedPage } from "@/lib/auth";
import { useTransactionSearch, setTransactionSearch } from "@/lib/transaction-search";

type ApiRecord = Record<string, unknown>;
type Filter = "All" | "Deposit" | "Withdraw" | "Transfer";
const FILTERS: Filter[] = ["All", "Deposit", "Withdraw", "Transfer"];
const CATEGORIES = ["Food", "Shopping", "Bills", "Transport", "Health", "Entertainment", "Transfer", "Income", "Other"];

function recordsFrom(response: unknown): ApiRecord[] {
  if (Array.isArray(response)) return response as ApiRecord[];
  if (response && typeof response === "object") {
    const rows = (response as ApiRecord).transactions ?? (response as ApiRecord).Transactions ?? (response as ApiRecord).Items;
    if (Array.isArray(rows)) return rows as ApiRecord[];
    return [response as ApiRecord];
  }
  return [];
}

function transactionDate(transaction: ApiRecord) {
  return transaction.createdAt ?? transaction.CreatedAt ?? transaction.date ?? transaction.Date ?? transaction.transactionDate ?? transaction.TransactionDate;
}

function transactionType(transaction: ApiRecord) {
  return String(transaction.type ?? transaction.Type ?? "Transaction");
}

function filterCategory(transaction: ApiRecord): Filter | null {
  const type = transactionType(transaction).toLowerCase();
  if (type === "deposit") return "Deposit";
  if (["withdraw", "withdrawal", "billpayment", "bill payment", "cardpayment"].includes(type)) return "Withdraw";
  if (type === "transfer") return "Transfer";
  return null;
}

function field(record: ApiRecord, key: string) {
  const pascalKey = key[0].toUpperCase() + key.slice(1);
  return record[key] ?? record[pascalKey];
}

function isCompleted(status: string) {
  return ["completed", "success"].includes(status.toLowerCase());
}

function displayStatus(status: string) {
  if (status === "PendingBank") return "Pending · State Bank";
  if (status === "PendingBranch") return "Pending · Branch";
  return status;
}

export default function TransactionsPage() {
  const [hide, setHide] = useState(false);
  const [balance, setBalance] = useState(0);
  const [accountNumber, setAccountNumber] = useState("");
  const [transactions, setTransactions] = useState<ApiRecord[]>([]);
  const [filter, setFilter] = useState<Filter>("All");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [focusedRequestId] = useState(() => typeof window === "undefined" ? "" : new URLSearchParams(window.location.search).get("requestId") ?? "");
  const [reloadCount, setReloadCount] = useState(0);
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("");
  const [minAmount, setMinAmount] = useState("");
  const [maxAmount, setMaxAmount] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const search = useTransactionSearch();
  const filterSignature = JSON.stringify([search, categoryFilter, statusFilter, minAmount, maxAmount, fromDate, toDate]);
  const [pageState, setPageState] = useState({ filterSignature: "", page: 1 });
  const page = pageState.filterSignature === filterSignature ? pageState.page : 1;
  const setPage = useCallback((nextPage: number | ((current: number) => number)) => setPageState((currentState) => {
    const currentPage = currentState.filterSignature === filterSignature ? currentState.page : 1;
    return { filterSignature, page: typeof nextPage === "function" ? nextPage(currentPage) : nextPage };
  }), [filterSignature]);
  const [pageSize, setPageSize] = useState(20);
  const [totalCount, setTotalCount] = useState(0);
  const isAuthenticated = useProtectedPage();
  const hasServerFilters = Boolean(search.trim() || categoryFilter !== "All" || statusFilter || minAmount || maxAmount || fromDate || toDate);
  const pageCount = Math.max(1, Math.ceil(totalCount / pageSize));

  useEffect(() => {
    if (!isAuthenticated) return;
    let active = true;
    async function load() {
      setLoading(true);
      setError("");
      const filters = { query: search.trim(), ...(categoryFilter !== "All" ? { category: categoryFilter } : {}), ...(statusFilter ? { status: statusFilter } : {}), ...(minAmount ? { minAmount } : {}), ...(maxAmount ? { maxAmount } : {}), ...(fromDate ? { from: fromDate } : {}), ...(toDate ? { to: toDate } : {}) };
      const statement = hasServerFilters
        ? await searchTransactions({ ...filters, page: String(page), pageSize: String(pageSize) })
        : await getStatement();
      if (!active) return;
      const body = statement && typeof statement === "object" && !Array.isArray(statement) ? statement as ApiRecord : {};
      const rows = recordsFrom(statement);
      setTransactions(rows);
      if (hasServerFilters) {
        setTotalCount(Number(body.totalCount ?? body.TotalCount ?? rows.length));
        setPage(Number(body.page ?? body.Page ?? page));
        setPageSize(Number(body.pageSize ?? body.PageSize ?? pageSize));
      } else {
        setTotalCount(rows.length);
        setPage(1);
        setPageSize(20);
      }
      const account = await getMyAccounts().catch(() => null);
      if (!active) return;
      const ownAccount = Array.isArray(account) ? account[0] : account && typeof account === "object" ? account as ApiRecord : null;
      setBalance(Number(body.balance ?? body.Balance ?? ownAccount?.balance ?? ownAccount?.Balance ?? ownAccount?.currentBalance ?? ownAccount?.CurrentBalance ?? 0));
      setAccountNumber(String(body.accountNumber ?? body.AccountNumber ?? ownAccount?.accountNumber ?? ownAccount?.AccountNumber ?? ""));
      setLoading(false);
    }
    load().catch((e: unknown) => {
      if (!active) return;
      setError(e instanceof Error ? e.message : String(e));
      setLoading(false);
    });
    return () => { active = false; };
  }, [isAuthenticated, reloadCount, search, categoryFilter, statusFilter, minAmount, maxAmount, fromDate, toDate, page, pageSize, hasServerFilters, setPage]);

  const visibleTransactions = useMemo(() => transactions
    .filter((transaction) => filter === "All" || filterCategory(transaction) === filter)
    .sort((a, b) => {
      const aDate = new Date(String(transactionDate(a) ?? "")).getTime();
      const bDate = new Date(String(transactionDate(b) ?? "")).getTime();
      if (Number.isNaN(aDate)) return Number.isNaN(bDate) ? 0 : 1;
      if (Number.isNaN(bDate)) return -1;
      return bDate - aDate;
    }), [transactions, filter]);

  const focusedTransaction = useMemo(() => transactions.find((transaction) =>
    String(field(transaction, "id") ?? "").toLowerCase() === focusedRequestId.toLowerCase()), [transactions, focusedRequestId]);
  const focusedRequestPending = String(field(focusedTransaction ?? {}, "status") ?? "").toLowerCase() === "pending";

  useEffect(() => {
    if (!focusedRequestId || !focusedRequestPending) return;
    const timer = window.setInterval(() => setReloadCount((count) => count + 1), 5000);
    return () => window.clearInterval(timer);
  }, [focusedRequestId, focusedRequestPending]);

  if (!isAuthenticated) return null;

  return <div>
    <Topbar balance={balance} hide={hide} setHide={setHide} />
    <main className="app-page">
      <PageHeader title="Transactions" description="A clear record of your money movement." />
      {focusedRequestId && <Card className="space-y-5 border-warning" aria-live="polite">
        {loading ? <p className="text-text-secondary">Loading request status...</p> : !focusedTransaction ? <>
          <h2 className="text-lg font-bold">Request status</h2><p className="text-sm text-text-secondary">This request is not in the latest statement yet. Refresh to check again.</p>
        </> : (() => {
          const transaction = focusedTransaction;
          const type = transactionType(transaction);
          const status = String(field(transaction, "status") ?? "Unknown");
          const completed = isCompleted(status);
          const rejected = status.toLowerCase() === "rejected" || status.toLowerCase() === "failed";
          const waitingForBank = status === "PendingBank";
          const waitingForBranch = status === "PendingBranch";
          const isFunding = type.toLowerCase() === "deposit";
          const amount = Number(field(transaction, "amount") ?? 0);
          const bank = String(field(transaction, "sourceBankName") ?? "");
          const last4 = String(field(transaction, "sourceAccountLast4") ?? "");
          const reference = String(field(transaction, "reference") ?? "");
          const externalReference = String(field(transaction, "externalReferenceId") ?? "");
          const method = String(field(transaction, "fundingMethod") ?? field(transaction, "withdrawalDestinationType") ?? type);
          const branch = String(field(transaction, "branchName") ?? "");
          const reason = String(field(transaction, "decisionReason") ?? "");
          const decisionDate = field(transaction, "decisionAt") ?? transactionDate(transaction);
          const settlementBalance = field(transaction, "balanceAfterSettlement");
          return <>
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <span className={`flex h-11 w-11 items-center justify-center rounded-full ${completed ? "bg-success-surface text-success-foreground" : rejected ? "bg-danger-surface text-danger-foreground" : "bg-warning-surface text-warning"}`}>
                  {completed ? <CheckCircle2 className="h-5 w-5" /> : rejected ? <XCircle className="h-5 w-5" /> : <Clock3 className="h-5 w-5" />}
                </span>
                <div><h2 className="text-lg font-bold">{completed ? (isFunding ? "Funds Received" : "Withdrawal Completed") : rejected ? (isFunding ? "Bank Confirmation Failed" : "Withdrawal Request Declined") : waitingForBank ? "Pending State Bank Confirmation" : waitingForBranch ? "Pending Branch Approval" : (isFunding ? "Funding Request Pending" : "Withdrawal Request Received")}</h2><p className="mt-1 text-sm text-text-secondary">{completed ? "Settlement confirmed" : rejected ? "Balance unchanged" : waitingForBank ? "Simulated bank settlement review is pending" : waitingForBranch ? "Bank review is complete; branch verification is pending" : "Waiting for administrator confirmation"}</p></div>
              </div>
              <Badge status={completed ? "success" : rejected ? "danger" : "warning"}>{completed ? "COMPLETED" : displayStatus(status)}</Badge>
            </div>
            {["pending", "pendingbank", "pendingbranch"].includes(status.toLowerCase()) && <p className="rounded-xl border border-warning bg-warning-surface p-4 text-sm leading-6">SecurePay is in developer mode. {waitingForBank ? "The Top Admin must simulate State Bank settlement." : waitingForBranch ? "Branch approval remains before credit." : "The request awaits review."} Your balance stays unchanged until the final approval.</p>}
            <dl className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
              <div><dt className="text-sm text-text-secondary">Amount</dt><dd className={`mt-1 text-lg font-bold ${completed ? (isFunding ? "text-success-foreground" : "text-text-primary") : "text-text-secondary"}`}>PKR {amount.toLocaleString()}</dd></div>
              <div><dt className="text-sm text-text-secondary">Method</dt><dd className="mt-1 font-semibold">{method}</dd></div>
              {bank && <div><dt className="text-sm text-text-secondary">From bank</dt><dd className="mt-1 font-semibold">{bank} •••• {last4}</dd></div>}
              {branch && <div><dt className="text-sm text-text-secondary">Branch</dt><dd className="mt-1 font-semibold">{branch}</dd></div>}
              {externalReference && <div><dt className="text-sm text-text-secondary">Raast reference</dt><dd className="mt-1 break-all font-semibold">{externalReference}</dd></div>}
              <div><dt className="text-sm text-text-secondary">SecurePay reference</dt><dd className="mt-1 font-mono font-semibold">{reference}</dd></div>
              <div><dt className="text-sm text-text-secondary">Time</dt><dd className="mt-1 font-semibold">{decisionDate ? new Date(String(decisionDate)).toLocaleString() : "Unavailable"}</dd></div>
              {completed && <div><dt className="text-sm text-text-secondary">New balance</dt><dd className="mt-1 font-semibold">PKR {Number(settlementBalance ?? balance).toLocaleString()}</dd></div>}
              {rejected && reason && <div className="sm:col-span-2 lg:col-span-3"><dt className="text-sm text-text-secondary">Reason</dt><dd className="mt-1 font-semibold">{reason}</dd></div>}
            </dl>
          </>;
        })()}
        {error && <div role="alert"><Badge status="danger">{error}</Badge></div>}
        <Button variant="secondary" onClick={() => setReloadCount((count) => count + 1)} disabled={loading}><RefreshCw aria-hidden="true" />Refresh request status</Button>
      </Card>}

      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-semibold">Transaction history</h2>
          <Button variant="secondary" onClick={() => setReloadCount((count) => count + 1)} disabled={loading}><RefreshCw aria-hidden="true" />Refresh</Button>
        </div>
        {search && <div className="flex flex-wrap items-center gap-2 text-sm text-text-secondary">Search: <strong>{search}</strong><Button variant="secondary" onClick={() => setTransactionSearch("")}>Clear</Button></div>}
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter transactions">
          {FILTERS.map((item) => <Button key={item} variant={filter === item ? "primary" : "secondary"} onClick={() => setFilter(item)} aria-pressed={filter === item}>{item}</Button>)}
        </div>
        <select aria-label="Category filter" className="ui-input max-w-xs" value={categoryFilter} onChange={e=>setCategoryFilter(e.target.value)}><option>All</option>{CATEGORIES.map(c=><option key={c}>{c}</option>)}</select>
        <div className="flex flex-wrap gap-2"><select aria-label="Status filter" className="ui-input max-w-44" value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}><option value="">All statuses</option>{["Pending","Completed","Failed","Rejected"].map(x=><option key={x}>{x}</option>)}</select><input aria-label="Minimum amount" className="ui-input max-w-36" type="number" min="0" placeholder="Min amount" value={minAmount} onChange={e=>setMinAmount(e.target.value)}/><input aria-label="Maximum amount" className="ui-input max-w-36" type="number" min="0" placeholder="Max amount" value={maxAmount} onChange={e=>setMaxAmount(e.target.value)}/><input aria-label="From date" className="ui-input max-w-44" type="date" value={fromDate} onChange={e=>setFromDate(e.target.value)}/><input aria-label="To date" className="ui-input max-w-44" type="date" value={toDate} onChange={e=>setToDate(e.target.value)}/></div>
        {loading ? <p className="py-8 text-center text-text-secondary">Loading transactions...</p> : error ? <div role="alert" className="py-8 text-center"><Badge status="danger">{error}</Badge></div> : visibleTransactions.length === 0 ? (
          <div className="py-8 text-center"><p className="font-bold">No transactions yet</p><Link href="/deposit" className="ui-button ui-button-primary mt-3 text-sm">Add Money request</Link></div>
        ) : visibleTransactions.map((transaction, index) => {
          const type = transactionType(transaction);
          const category = filterCategory(transaction);
          const incoming = category === "Deposit";
          const amount = Number(field(transaction, "amount") ?? 0);
          const date = transactionDate(transaction);
          const status = String(field(transaction, "status") ?? "Unknown");
          const reference = field(transaction, "reference") ?? field(transaction, "accountNumber") ?? accountNumber;
          const description = String(field(transaction, "description") ?? type);
          const categoryName = String(field(transaction,"category")??"Other");
          const merchantName = String(field(transaction,"merchantName")??"");
          const completed = isCompleted(status);
          const statusStyle = completed ? "success" : ["failed", "rejected"].includes(status.toLowerCase()) ? "danger" : status.toLowerCase().startsWith("pending") ? "warning" : "neutral";
          const transactionId = String(field(transaction, "id") ?? `${type}-${String(date ?? index)}-${index}`);
          const isRequest = ["deposit", "withdrawal"].includes(type.toLowerCase());
          const dateLabel = field(transaction, "decisionAt") ?? date;
          const row = <div className="transaction-row flex flex-col gap-3 py-4 sm:flex-row sm:items-center">
            <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${incoming ? "bg-success-surface text-success-foreground" : "bg-surface-2 text-text-primary"}`}>{incoming ? <ArrowUpRight className="h-[18px] w-[18px]" /> : <ArrowDownLeft className="h-[18px] w-[18px]" />}</div>
            <div className="min-w-0 flex-1"><p className="truncate text-base font-semibold">{description}</p><p className="mt-1 text-sm text-text-secondary">{type} · {dateLabel ? new Date(String(dateLabel)).toLocaleString() : "Date unavailable"}</p><p className="text-sm text-text-secondary">Reference: {String(reference || "—")}</p><p className="text-xs text-text-secondary">{merchantName && `${merchantName} · `}<span className="rounded-full bg-primary/10 px-2 py-1 text-primary">{categoryName}</span></p><select aria-label={`Edit category for ${description}`} className="ui-input mt-1 h-8 max-w-40 py-1 text-xs" value={categoryName} onChange={async e=>{const category=e.target.value;await updateTransactionCategory(transactionId,category,merchantName||undefined);setTransactions(rows=>rows.map(row=>String(field(row,"id"))===transactionId?{...row,category}:row));}}>{CATEGORIES.map(c=><option key={c}>{c}</option>)}</select></div>
            <p className={`whitespace-normal text-base font-bold sm:whitespace-nowrap ${status.toLowerCase() === "pending" ? "text-text-secondary" : incoming ? "text-success-foreground" : "text-text-primary"}`}>{incoming ? "+" : "−"} PKR {amount.toLocaleString()}</p>
            <Badge status={statusStyle}>{displayStatus(status)}</Badge>
          </div>;
          return <div key={transactionId} className={focusedRequestId.toLowerCase() === transactionId.toLowerCase() ? "rounded-xl border border-warning px-3" : ""}>
            {isRequest ? <Link href={`/transactions?requestId=${encodeURIComponent(transactionId)}`} className="block rounded-lg focus-visible:outline">{row}</Link> : row}
          </div>;
        })}
        {hasServerFilters && !loading && !error && <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4" aria-label="Transaction pagination">
          <Button variant="secondary" onClick={() => setPage(current => Math.max(1, current - 1))} disabled={page <= 1}>Prev</Button>
          <span className="text-sm text-text-secondary">Page {page} of {pageCount} · {totalCount} transactions</span>
          <Button variant="secondary" onClick={() => setPage(current => Math.min(pageCount, current + 1))} disabled={page >= pageCount}>Next</Button>
        </div>}
      </Card>
    </main>
  </div>;
}
