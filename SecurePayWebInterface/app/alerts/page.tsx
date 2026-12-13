"use client";
import { useEffect, useState } from "react";
import { Badge, Button, Card, PageHeader } from "@/components/ui";
import Topbar from "@/components/Topbar";
import { getAlerts, getMyAccounts, markAlertRead } from "@/lib/api";
import { useProtectedPage } from "@/lib/auth";
type AlertRow = { id: string; alertType: string; severity: string; message: string; isRead: boolean; createdAt: string };
export default function AlertsPage() {
 const auth = useProtectedPage(); const [rows,setRows]=useState<AlertRow[]>([]); const [balance,setBalance]=useState(0);
 useEffect(()=>{if(!auth)return; getAlerts().then(x=>setRows(Array.isArray(x)?x as AlertRow[]:[])).catch(()=>setRows([])); getMyAccounts().then(x=>setBalance(Number((x as {balance?:number})?.balance??0))).catch(()=>{});},[auth]);
 if(!auth)return null;
 return <><Topbar balance={balance} hide={false} setHide={()=>{}}/><main className="app-page space-y-5"><PageHeader title="Spending alerts" description="Review activity notices on your account."/>{rows.length===0?<Card>No alerts to review.</Card>:rows.map(a=><Card key={a.id} className="flex flex-wrap items-center justify-between gap-4"><div><div className="flex items-center gap-2"><Badge status={a.severity.toLowerCase()==="high"?"danger":a.severity.toLowerCase()==="medium"?"warning":"neutral"}>{a.severity}</Badge><span className="font-semibold">{a.alertType}</span>{!a.isRead&&<span className="text-xs text-primary">Unread</span>}</div><p className="mt-2">{a.message}</p><p className="mt-1 text-xs text-text-secondary">{new Date(a.createdAt).toLocaleString()}</p></div>{!a.isRead&&<Button variant="secondary" onClick={async()=>{await markAlertRead(a.id);setRows(v=>v.map(x=>x.id===a.id?{...x,isRead:true}:x));}}>Mark as read</Button>}</Card>)}</main></>;
}
