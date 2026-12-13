"use client";

import { Badge, Button, Card, PageHeader } from "@/components/ui";
import { useEffect, useState } from "react";
import Topbar from "@/components/Topbar";
import { getMyAccounts } from "@/lib/api";
import { useProtectedPage } from "@/lib/auth";
import { displayKycStatus, maskAccountNumber } from "@/lib/format";
import { Wallet } from "lucide-react";

type ApiRecord = Record<string, unknown>;

function normalizeAccounts(response: unknown): ApiRecord[] {
  if (Array.isArray(response)) return response as ApiRecord[];
  if (response && typeof response === "object") {
    const body = response as ApiRecord;
    if (Array.isArray(body.accounts)) return body.accounts as ApiRecord[];
    return [body];
  }
  return [];
}

export default function AccountsPage() {
  const [accounts, setAccounts] = useState<ApiRecord[]>([]);
  const [hide, setHide] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const isAuthenticated = useProtectedPage();

  const refresh = async () => {
    setLoading(true);
    setError("");
    try {
      setAccounts(normalizeAccounts(await getMyAccounts()));
    } catch (cause: unknown) {
      setAccounts([]);
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isAuthenticated) return;
    let active = true;
    getMyAccounts().then((response) => {
      if (active) setAccounts(normalizeAccounts(response));
    }).catch((cause: unknown) => {
      if (active) setError(cause instanceof Error ? cause.message : String(cause));
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [isAuthenticated]);

  if (!isAuthenticated) return null;

  return (
    <div>
      <Topbar balance={Number(accounts[0]?.balance ?? accounts[0]?.Balance ?? accounts[0]?.currentBalance ?? accounts[0]?.CurrentBalance ?? 0)} hide={hide} setHide={setHide} />
      <main className="app-page">
        <PageHeader title="My Accounts" description="Manage your SecurePay accounts and balances." />
        {error && <div role="alert" className="mb-4"><Badge status="danger">{error}</Badge></div>}
        {loading ? <p className="py-10 text-center text-text-secondary">Loading your accounts…</p> : accounts.length === 0 ? (
          <Card className="p-10 text-center">
            <p className="font-bold">No accounts found</p>
            <Button variant="primary" onClick={refresh} className="mt-4">Refresh accounts</Button>
          </Card>
        ) : (
          <div className="grid gap-4 xl:grid-cols-2">
            {accounts.map((account, index) => {
              const kyc = displayKycStatus(account.kycStatus ?? account.KycStatus);
              const activeValue = account.isActive ?? account.IsActive;
              const statusValue = account.status ?? account.Status;
              const isActive = typeof activeValue === "boolean" ? activeValue : String(statusValue ?? "active").toLowerCase() !== "inactive";
              const accountNumber = account.accountNumber ?? account.AccountNumber;
              const balance = Number(account.balance ?? account.Balance ?? account.currentBalance ?? account.CurrentBalance ?? 0);
              return (
                <Card key={String(account.accountId ?? account.AccountId ?? index)} className="account-card">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-border bg-surface-2"><Wallet className="h-[18px] w-[18px] text-text-primary" /></div>
                      <div className="min-w-0"><h2 className="truncate text-base font-semibold">{String(account.accountType ?? account.AccountType ?? "Savings")}</h2><p className="mt-1 truncate font-mono text-sm text-text-secondary">{maskAccountNumber(accountNumber)}</p></div>
                    </div>
                    <Badge status={isActive ? "success" : "danger"}>{isActive ? "Active" : "Inactive"}</Badge>
                  </div>
                  <div className="money-card mt-4 rounded-xl p-4"><p className="money-label">Available balance</p><p className="money-value mt-2">{hide ? "••••••" : `PKR ${balance.toLocaleString()}`}</p></div>
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border-soft pt-3">
                    <span className="text-sm text-text-secondary">{String(account.currency ?? account.Currency ?? "PKR")}</span>
                    <Badge status={kyc === "Approved" ? "success" : kyc === "Rejected" ? "danger" : "warning"}>KYC: {kyc}</Badge>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
