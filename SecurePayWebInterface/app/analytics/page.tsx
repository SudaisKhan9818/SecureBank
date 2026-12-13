"use client";


import { Badge, Card, PageHeader } from "@/components/ui";
import { useEffect, useMemo, useState } from "react";
import Topbar from "@/components/Topbar";
import { getMyAccounts, getStatement, getStatementSummary } from "@/lib/api";
import { useProtectedPage } from "@/lib/auth";
type Row = Record<string, unknown>;
type Range = "7" | "30" | "all";
const pick = (row: Row, ...keys: string[]) => keys.map((k) => row[k]).find((x) => x !== undefined && x !== null);
function rowsOf(data: unknown): Row[] {
  if (Array.isArray(data)) return data as Row[];
  if (data && typeof data === "object") {
    const body = data as Row[] & Row;
    const rows = body.transactions ?? body.Transactions;
    return Array.isArray(rows) ? rows as Row[] : [];
  }
  return [];
}
function category(row: Row) {
  const type = String(pick(row, "type", "Type") ?? "").toLowerCase();
  if (type === "deposit") return "Deposit";
  if (["withdraw", "withdrawal", "bill payment", "billpayment", "cardpayment"].includes(type)) return "Withdraw";
  if (type === "transfer") return "Transfer";
  return "";
}

export default function AnalyticsPage() {
  const isAuthenticated = useProtectedPage();
  const [hide, setHide] = useState(false);
  const [balance, setBalance] = useState(0);
  const [transactions, setTransactions] = useState<Row[]>([]);
  const [range, setRange] = useState<Range>("30");
  const [now, setNow] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [monthly, setMonthly] = useState<Row | null>(null);
  const [month, setMonth] = useState(() => new Date(2000, 0, 1));

  useEffect(() => {
    if (!isAuthenticated) return;
    let active = true;
    Promise.all([getStatement(), getMyAccounts()]).then(([statement, accounts]) => {
      if (!active) return;
      setTransactions(rowsOf(statement));
      setNow(Date.now());
      const account = Array.isArray(accounts) ? accounts[0] : accounts;
      const a = account && typeof account === "object" ? account as Row : {};
      setBalance(Number(pick(a, "balance", "Balance", "currentBalance", "CurrentBalance") ?? 0));
    }).catch((e: unknown) => { if (active) setError(e instanceof Error ? e.message : String(e)); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [isAuthenticated]);

  // Next prerenders client routes; resolve the browser's current month only after hydration.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { setMonth(new Date(new Date().getFullYear(), new Date().getMonth(), 1)); }, []);

  useEffect(() => {
    if (!isAuthenticated || month.getFullYear() === 2000) return;
    let active = true;
    getStatementSummary(month.getFullYear(), month.getMonth() + 1)
      .then((result) => { if (active) setMonthly(result as Row); })
      .catch(() => { if (active) setMonthly(null); });
    return () => { active = false; };
  }, [isAuthenticated, month]);

  const visible = useMemo(() => {
    const cutoff = range === "all" ? 0 : now - Number(range) * 86400000;
    return transactions.filter((row) => {
      const raw = pick(row, "createdAt", "CreatedAt", "date", "Date", "transactionDate", "TransactionDate");
      const time = raw ? new Date(String(raw)).getTime() : NaN;
      return range === "all" || Number.isNaN(time) || time >= cutoff;
    });
  }, [transactions, range, now]);
  const summary = useMemo(() => {
    let income = 0, spent = 0;
    const categoryTotals = { Deposit: 0, Withdraw: 0, Transfer: 0 };
    let monthIn = 0, monthOut = 0;
    const currentMonth = new Date(now);
    for (const row of visible) {
      if (String(pick(row, "status", "Status") ?? "").toLowerCase() !== "success") continue;
      const amount = Math.abs(Number(pick(row, "amount", "Amount") ?? 0));
      const kind = category(row);
      if (kind) categoryTotals[kind] += amount;
      if (kind === "Deposit") income += amount;
      else if (kind === "Withdraw" || kind === "Transfer") spent += amount;
      const rawDate = pick(row, "createdAt", "CreatedAt", "date", "Date", "transactionDate", "TransactionDate");
      const date = rawDate ? new Date(String(rawDate)) : null;
      if (date && !Number.isNaN(date.getTime()) && date.getFullYear() === currentMonth.getFullYear() && date.getMonth() === currentMonth.getMonth()) {
        if (kind === "Deposit") monthIn += amount;
        else if (kind === "Withdraw" || kind === "Transfer") monthOut += amount;
      }
    }
    const total = categoryTotals.Deposit + categoryTotals.Withdraw + categoryTotals.Transfer;
    return { income, spent, categoryTotals, total, monthIn, monthOut };
  }, [visible, now]);
  const money = (value: number) => `PKR ${value.toLocaleString()}`;

  if (!isAuthenticated) return null;
  return <div><Topbar balance={balance} hide={hide} setHide={setHide} /><main className="app-page space-y-6">
    <PageHeader title="Analytics" description="Understand where your money goes." action={<select aria-label="Date range" value={range} onChange={(e) => setRange(e.target.value as Range)} className="text-sm"><option value="7">Last 7 Days</option><option value="30">Last 30 Days</option><option value="all">All Time</option></select>} />
    {error && <div role="alert"><Badge status="danger">{error}</Badge></div>}
    {monthly && <Card className="space-y-4"><div className="flex items-center justify-between"><h2 className="font-bold">Monthly statement summary</h2><div className="flex gap-2"><button className="ui-button ui-button-secondary" onClick={()=>setMonth(new Date(month.getFullYear(),month.getMonth()-1,1))}>Previous</button><span className="self-center text-sm">{month.toLocaleDateString(undefined,{month:"long",year:"numeric"})}</span><button className="ui-button ui-button-secondary" onClick={()=>setMonth(new Date(month.getFullYear(),month.getMonth()+1,1))}>Next</button></div></div><div className="grid gap-3 sm:grid-cols-3">{[["Income",monthly.TotalIncome],["Spent",monthly.TotalSpent],["Net",monthly.Net]].map(([k,v])=><div key={String(k)} className="rounded-xl bg-surface-2 p-4"><p className="text-sm text-text-secondary">{String(k)}</p><p className="mt-1 font-bold">{money(Number(v??0))}</p></div>)}</div><p className="rounded-xl border border-primary/30 bg-primary/5 p-4">{String(monthly.SummaryTextUrduRoman??"")}</p><p className="text-sm text-text-secondary">Top category: {String(monthly.TopCategory??"—")} · Largest transaction: {money(Number(monthly.LargestTransaction??0))} · Daily average: {money(Number(monthly.DailyAverage??0))}</p><div><h3 className="mb-3 font-semibold">Spending by category</h3>{(Array.isArray(monthly.CategoryBreakdown)?monthly.CategoryBreakdown as {category?:string;Category?:string;amount?:number;Amount?:number}[]:[]).map((c)=>{const name=String(c.category??c.Category??"Other");const value=Number(c.amount??c.Amount??0);const total=Number(monthly.TotalSpent??0);return <div key={name} className="mb-2"><div className="flex justify-between text-sm"><span>{name}</span><span>{money(value)}</span></div><div className="mt-1 h-2 rounded-full bg-surface-2"><div className="h-full rounded-full bg-primary" style={{width:`${total?Math.min(100,value/total*100):0}%`}}/></div></div>;})}</div><button className="ui-button ui-button-secondary" onClick={()=>navigator.clipboard.writeText(`${monthly.SummaryTextEn}\n${monthly.SummaryTextUrduRoman}`)}>Copy summary</button></Card>}
    <section className="grid xl:grid-cols-3 gap-6">{[["Total Income", summary.income], ["Total Spent", summary.spent], ["Current Balance", balance]].map(([label, value]) => <Card key={String(label)} className={label === "Current Balance" ? "money-card" : ""}><p className={label === "Current Balance" ? "money-label" : "ui-label"}>{label}</p><p className={`mt-2 ${label === "Current Balance" ? "money-value" : "text-2xl font-semibold text-text-primary"}`}>{loading ? "Loading…" : money(Number(value))}</p></Card>)}</section>
    {loading ? <p className="py-8 text-center text-text-secondary">Loading analytics…</p> : visible.length === 0 ? <Card className="p-10 text-center text-text-secondary">No activity yet. Add funds to see your account activity.</Card> : <section className="grid xl:grid-cols-2 gap-6">
      <Card><h2 className="font-bold">Income vs Expenses</h2><p className="mb-5 text-xs text-text-secondary">Current month · {range === "all" ? "All Time" : range === "7" ? "Last 7 Days" : "Last 30 Days"} filter</p>
        {[ ["Income", summary.monthIn, "bg-primary"], ["Spent", summary.monthOut, "bg-border"] ].map(([label, value, color]) => { const max = Math.max(summary.monthIn, summary.monthOut, 1); return <div key={String(label)} className="mb-4"><div className="mb-1 flex justify-between text-sm"><span>{label}</span><span>{money(Number(value))}</span></div><div className="h-3 overflow-hidden rounded-full bg-surface-2"><div className={`h-full ${color}`} style={{ width: `${Number(value) / max * 100}%` }} /></div></div>; })}
      </Card>
      <Card><h2 className="mb-5 font-bold">Category Breakdown</h2>{(["Deposit", "Withdraw", "Transfer"] as const).map((name) => { const amount = summary.categoryTotals[name]; const percent = summary.total ? Math.round(amount / summary.total * 100) : 0; return <div key={name} className="mb-4"><div className="mb-1 flex justify-between text-sm"><span>{name}</span><span>{money(amount)} · {percent}%</span></div><div className="h-2 overflow-hidden rounded-full bg-surface-2"><div className="h-full bg-primary" style={{ width: `${percent}%` }} /></div></div>; })}</Card>
    </section>}
  </main></div>;
}
