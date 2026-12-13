"use client";

import { useEffect, useState } from "react";
import { ArrowDownLeft, ArrowRight, ArrowUpRight, CreditCard, Eye, EyeOff, Plus, Receipt, Send, Snowflake, WalletCards, ArrowLeftRight } from "lucide-react";
import { Badge, Button, Card, PageHeader } from "@/components/ui";
import Topbar from "@/components/Topbar";
import BankCard from "@/components/BankCard";
import { getMyAccounts, getMyCards, getStatement, freezeCard, unfreezeCard, getBills, getAlerts } from "@/lib/api";
import { useProtectedPage } from "@/lib/auth";
import { maskAccountNumber } from "@/lib/format";
import Link from "next/link";

type ApiRecord = Record<string, unknown>;

const actions = [
  { label: "Send Money", href: "/send-money", icon: Send, style: "primary", detail: "Pay someone" },
  { label: "Add Money", href: "/deposit", icon: Plus, style: "neutral", detail: "Fund your account" },
  { label: "Pay Bills", href: "/payments", icon: Receipt, style: "accent", detail: "Bills and recharge" },
  { label: "Transfer", href: "/send-money", icon: ArrowLeftRight, style: "transfer", detail: "Send to an account" },
  { label: "Transactions", href: "/transactions", icon: WalletCards, style: "neutral", detail: "Review activity" },
];

function value(record: ApiRecord | undefined, ...keys: string[]) {
  for (const key of keys) if (record?.[key] != null) return record[key];
  return undefined;
}

export default function DashboardPage() {
  const [hide, setHide] = useState(false);
  const [accounts, setAccounts] = useState<ApiRecord[]>([]);
  const [cards, setCards] = useState<ApiRecord[]>([]);
  const [transactions, setTransactions] = useState<ApiRecord[]>([]);
  const [holderName, setHolderName] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [dueBills, setDueBills] = useState<ApiRecord[]>([]);
  const [hasHighUnreadAlert, setHasHighUnreadAlert] = useState(false);
  const isAuthenticated = useProtectedPage();

  useEffect(() => {
    if (!isAuthenticated) return;
    let active = true;
    getMyAccounts().then((response) => {
      if (!active) return;
      const accountList = Array.isArray(response) ? response : response ? (Array.isArray(response.accounts) ? response.accounts : [response]) : [];
      setAccounts(accountList as ApiRecord[]);
      setHolderName(String(value(accountList[0] as ApiRecord | undefined, "holderName", "HolderName", "fullName", "FullName") ?? ""));
    }).catch(() => {
      if (active) { setAccounts([]); setLoadError("Your account balance could not be loaded. Refresh the page to try again."); }
    }).finally(() => {
      if (active) setLoading(false);
    });
    getMyCards().then((response) => {
      if (active) setCards((Array.isArray(response) ? response : response ? [response] : []) as ApiRecord[]);
    }).catch(() => { if (active) { setCards([]); setLoadError("Some dashboard information could not be loaded. Refresh the page to try again."); } });
    getStatement().then((response) => {
      if (!active) return;
      const rows = Array.isArray(response) ? response : response?.transactions ?? response?.Transactions;
      setTransactions(Array.isArray(rows) ? rows as ApiRecord[] : []);
    }).catch(() => { if (active) { setTransactions([]); setLoadError("Some dashboard information could not be loaded. Refresh the page to try again."); } });
    getBills("upcoming").then((response) => { if (!active) return; const now=new Date(); const until=new Date(now.getTime()+2*86400000); setDueBills((Array.isArray(response)?response:[]).filter((bill)=>{const due=new Date(String(value(bill as ApiRecord,"dueDate","DueDate")??""));return due>=new Date(now.toDateString())&&due<=until;})); }).catch(()=>{});
    getAlerts().then((response)=>{if(!active)return;setHasHighUnreadAlert((Array.isArray(response)?response:[]).some((alert)=>String(value(alert as ApiRecord,"severity","Severity"))==="High"&&!Boolean(value(alert as ApiRecord,"isRead","IsRead"))));}).catch(()=>{});
    return () => { active = false; };
  }, [isAuthenticated]);

  if (!isAuthenticated) return null;

  const account = accounts[0];
  const balance = Number(value(account, "balance", "Balance", "currentBalance", "CurrentBalance") ?? 0);
  const accountNumber = String(value(account, "accountNumber", "AccountNumber") ?? "");
  const accountType = String(value(account, "accountType", "AccountType") ?? "Account");
  const recentTransactions = [...transactions].sort((a, b) =>
    new Date(String(value(b, "createdAt", "date", "transactionDate", "CreatedAt", "Date") ?? 0)).getTime() -
    new Date(String(value(a, "createdAt", "date", "transactionDate", "CreatedAt", "Date") ?? 0)).getTime()
  ).slice(0, 5);
  const monthTransactions = transactions.filter((transaction) => {
    if (String(value(transaction, "status", "Status") ?? "").toLowerCase() !== "success") return false;
    const date = new Date(String(value(transaction, "createdAt", "date", "transactionDate", "CreatedAt", "Date") ?? 0));
    const now = new Date();
    return date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth();
  });
  const income = monthTransactions.filter((transaction) => String(value(transaction, "type", "Type") ?? "").toLowerCase() === "deposit")
    .reduce((total, transaction) => total + Number(value(transaction, "amount", "Amount") ?? 0), 0);
  const spent = monthTransactions.filter((transaction) => ["withdraw", "withdrawal", "transfer", "billpayment", "bill payment"].includes(String(value(transaction, "type", "Type") ?? "").toLowerCase()))
    .reduce((total, transaction) => total + Number(value(transaction, "amount", "Amount") ?? 0), 0);
  const mainCard = cards[0];
  const cardFrozen = Boolean(value(mainCard, "isFrozen", "IsFrozen"));

  const toggleFreeze = async () => {
    if (!mainCard) return;
    const cardId = value(mainCard, "id", "Id");
    if (!cardId) return;
    if (cardFrozen) await unfreezeCard(String(cardId));
    else await freezeCard(String(cardId));
    const updatedCards = await getMyCards().catch(() => []);
    setCards((Array.isArray(updatedCards) ? updatedCards : updatedCards ? [updatedCards] : []) as ApiRecord[]);
  };

  return (
    <div>
      <Topbar balance={balance} hide={hide} setHide={setHide} />
      <main className="app-page dashboard-page">
        <PageHeader title={`Welcome back${holderName ? `, ${holderName}` : ""}`} description="Your accounts and recent activity at a glance." />
        {loadError && <div role="alert"><Badge status="danger">{loadError}</Badge></div>}
        {hasHighUnreadAlert && <Link href="/alerts" className="block rounded-xl border border-danger-foreground bg-danger-surface p-4 font-semibold text-danger-foreground">Ek unusual transaction detect hui hai, check karein.</Link>}
        {dueBills.length>0 && <Link href="/bills" className="block rounded-xl border border-warning bg-warning-surface p-4"><strong>Kal Due Hai</strong><span className="ml-2 text-sm">{dueBills.length} bill{dueBills.length===1?"":"s"} due in the next 2 days.</span></Link>}

        <section className="grid gap-3 2xl:grid-cols-[minmax(0,1.25fr)_minmax(400px,1fr)]" aria-label="Account overview" aria-busy={loading}>
          <Card className="balance-hero">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="money-label">Available balance</p>
                <p className="money-value mt-2">{loading ? "Loading…" : hide ? "••••••" : account ? `PKR ${balance.toLocaleString()}` : "Unavailable"}</p>
              </div>
              <Button variant="secondary" aria-label={hide ? "Show balance" : "Hide balance"} onClick={() => setHide(!hide)} className="h-10 min-h-10 w-10 shrink-0 rounded-xl p-0">
                {hide ? <EyeOff /> : <Eye />}
              </Button>
            </div>
            <div className="balance-meta mt-4 grid grid-cols-3 gap-3 pt-3">
              <div className="min-w-0"><p className="text-[11px] text-text-secondary">Account holder</p><p className="mt-1 truncate text-sm font-semibold">{holderName || "SecurePay account"}</p></div>
              <div className="min-w-0"><p className="text-[11px] text-text-secondary">Account type</p><p className="mt-1 truncate text-sm font-semibold">{accountType}</p></div>
              <div className="min-w-0"><p className="text-[11px] text-text-secondary">Account number</p><p className="mt-1 truncate font-mono text-sm font-semibold">{maskAccountNumber(accountNumber)}</p></div>
            </div>
          </Card>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {[
              { label: "Money received", value: `PKR ${income.toLocaleString()}`, icon: ArrowDownLeft },
              { label: "Money spent", value: `PKR ${spent.toLocaleString()}`, icon: ArrowUpRight },
              { label: "Active cards", value: String(cards.filter((card) => !Boolean(value(card, "isFrozen", "IsFrozen"))).length), icon: CreditCard },
            ].map((stat) => <Card key={stat.label} className="flex min-h-[144px] flex-col justify-between">
              <div className="flex items-center justify-between gap-2"><p className="ui-label">{stat.label}</p><stat.icon className="h-[18px] w-[18px] shrink-0 text-text-secondary" /></div>
              <p className="stat-value break-words">{stat.value}</p>
              <p className="text-xs text-text-secondary">This month</p>
            </Card>)}
          </div>
        </section>

        <Card className="quick-actions-card">
          <div className="mb-3 flex items-center justify-between"><h2 className="text-base font-semibold">Quick actions</h2></div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-[1.3fr_1fr_1fr_1.3fr_1fr]">
            {actions.map((action) => <Link key={`${action.label}-${action.href}`} href={action.href} className={`dashboard-action ${action.style} ${action.style === "primary" || action.style === "transfer" ? "col-span-2 sm:col-span-1" : ""} flex min-h-[68px] items-center gap-3 rounded-xl border px-3 py-2 text-sm font-semibold`}>
              <span className="dashboard-action-icon flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"><action.icon className="h-[18px] w-[18px]" /></span><span className="min-w-0"><span className="block">{action.label}</span><span className="mt-1 block truncate text-xs font-normal opacity-80">{action.detail}</span></span>
            </Link>)}
          </div>
        </Card>

        <section className="dashboard-columns grid gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(300px,.8fr)]">
          <Card>
            <div className="mb-2 flex items-center justify-between gap-3"><h2 className="text-base font-semibold">Recent transactions</h2><Link href="/transactions" className="inline-flex items-center gap-1 text-sm font-semibold text-primary">View all <ArrowRight className="h-4 w-4" /></Link></div>
            {recentTransactions.length ? recentTransactions.map((transaction, index) => {
              const type = String(value(transaction, "type", "Type") ?? "Transaction");
              const incoming = Boolean(value(transaction, "isIncoming", "IsIncoming")) || ["deposit", "bill refund"].includes(type.toLowerCase());
              const amount = Number(value(transaction, "amount", "Amount") ?? 0);
              const date = value(transaction, "createdAt", "date", "transactionDate", "CreatedAt", "Date");
              const status = String(value(transaction, "status", "Status") ?? "Pending");
              const description = String(value(transaction, "description", "Description") ?? type);
              return <div key={String(value(transaction, "id", "Id") ?? index)} className="transaction-row">
                <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${incoming ? "bg-success-surface text-success-foreground" : "bg-surface-2 text-text-secondary"}`}>{incoming ? <ArrowDownLeft className="h-[18px] w-[18px]" /> : <ArrowUpRight className="h-[18px] w-[18px]" />}</div>
                <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{description}</p><p className="mt-0.5 text-xs text-text-secondary">{date ? new Date(String(date)).toLocaleDateString() : ""} · {type}</p></div>
                <p className={`whitespace-normal sm:whitespace-nowrap text-sm font-semibold tabular-nums ${incoming ? "text-success-foreground" : "text-text-primary"}`}>{incoming ? "+" : "−"} PKR {amount.toLocaleString()}</p>
                <Badge status={status.toLowerCase() === "success" || status.toLowerCase() === "completed" ? "success" : status.toLowerCase() === "failed" ? "danger" : "warning"}>{status}</Badge>
              </div>;
            }) : <p className="py-5 text-sm text-text-secondary">No transactions yet.</p>}
          </Card>

          <div className="space-y-4">
            <Card>
              <div className="mb-3 flex items-center justify-between gap-3"><h2 className="text-base font-semibold">Your card</h2><Badge status={mainCard ? (cardFrozen ? "warning" : "success") : "neutral"}>{mainCard ? (cardFrozen ? "Frozen" : "Active") : "No card"}</Badge></div>
              {mainCard ? <BankCard card={mainCard} /> : <p className="rounded-xl bg-surface-2 px-4 py-5 text-sm text-text-secondary">You do not have a card yet.</p>}
              <div className="mt-3 flex flex-wrap gap-2">
                <Button variant="secondary" onClick={toggleFreeze} disabled={!mainCard} className="flex-1"><Snowflake /> {cardFrozen ? "Unfreeze" : "Freeze"}</Button>
                <Link href="/cards" className="ui-button ui-button-secondary flex-1"><CreditCard /> Manage cards</Link>
              </div>
            </Card>
            <Card className="flex items-center justify-between gap-4">
              <div><p className="ui-label">Account overview</p><p className="mt-1 text-sm font-semibold">{accountType} account</p><p className="mt-1 text-xs text-text-secondary">{cards.length} card{cards.length === 1 ? "" : "s"} linked</p></div>
              <Link href="/accounts" className="ui-button ui-button-secondary shrink-0">View account</Link>
            </Card>
          </div>
        </section>
      </main>
    </div>
  );
}
