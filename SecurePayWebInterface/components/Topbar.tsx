"use client";

import { useSyncExternalStore } from "react";
import { Bell, Eye, EyeOff, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { Input, Button } from "@/components/ui";
import { useTransactionSearch, setTransactionSearch } from "@/lib/transaction-search";
import { readStoredProfile } from "@/lib/auth";
import ThemeToggle from "@/components/ThemeToggle";

type TopbarProps = {
  balance: number;
  hide: boolean;
  setHide: (hide: boolean) => void;
};

function subscribeProfile(callback: () => void) {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("storage", callback);
  window.addEventListener("securepay:session-change", callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener("securepay:session-change", callback);
  };
}

function profileSnapshot() {
  return readStoredProfile().name;
}

export default function Topbar({ balance, hide, setHide }: TopbarProps) {
  const q = useTransactionSearch();
  const router = useRouter();
  const profileName = useSyncExternalStore(subscribeProfile, profileSnapshot, () => "");

  const search = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setTransactionSearch(q);
    router.push("/transactions");
  };

  const initials = profileName.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "SP";

  return (
    <header className="app-topbar sticky top-0 z-30 bg-surface/95 backdrop-blur-sm flex items-center gap-4">
      <form onSubmit={search} className="relative hidden max-w-xl flex-1 sm:block">
        <Search className="absolute left-3 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-text-secondary" />
        <Input value={q} onChange={(e) => setTransactionSearch(e.target.value)} placeholder="Search transactions" aria-label="Search transactions" className="w-full pl-10 pr-4" />
      </form>
      <div className="ml-auto flex items-center gap-2 sm:gap-3">
        <div className="hidden items-center gap-2 rounded-xl border border-border bg-surface px-3 py-1.5 lg:flex">
          <span className="text-xs font-medium text-text-secondary">Balance</span>
          <span className="text-sm font-semibold tabular-nums">{hide ? "••••••" : `PKR ${Number(balance ?? 0).toLocaleString()}`}</span>
          <Button variant="secondary" aria-label={hide ? "Show balance" : "Hide balance"} onClick={() => setHide(!hide)} className="h-9 min-h-9 w-9 rounded-lg p-0">
            {hide ? <EyeOff /> : <Eye />}
          </Button>
        </div>
        <ThemeToggle className="hidden sm:inline-flex" />
        <Button variant="secondary" aria-label="Open alerts" title="Open alerts" onClick={() => router.push("/alerts")} className="h-10 min-h-10 w-10 rounded-xl p-0">
          <Bell className="h-[18px] w-[18px]" />
        </Button>
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-green-soft text-xs font-semibold text-green">{initials}</div>
          <div className="hidden min-w-0 md:block leading-tight">
            <p className="max-w-36 truncate text-sm font-semibold">{profileName || "SecurePay"}</p>
            <p className="text-xs text-text-secondary">Account</p>
          </div>
        </div>
      </div>
    </header>
  );
}
