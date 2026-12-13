"use client";


import { Button } from "@/components/ui";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { clearSession, readSessionRole } from "@/lib/auth";
import { logout as logoutRequest, getUnreadAlertCount } from "@/lib/api";
import {
  LayoutDashboard, Wallet, ArrowLeftRight, CreditCard,
  Send, PlusCircle, Receipt, BarChart3, Settings, LogOut, ShieldCheck, Bell, CalendarDays
} from "lucide-react";

const menu = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { label: "My Accounts", href: "/accounts", icon: Wallet },
  { label: "Transactions", href: "/transactions", icon: ArrowLeftRight },
  { label: "My Cards", href: "/cards", icon: CreditCard },
  { label: "Send Money", href: "/send-money", icon: Send },
  { label: "Add Money", href: "/deposit", icon: PlusCircle },
  { label: "Payments", href: "/payments", icon: Receipt },
  { label: "Analytics", href: "/analytics", icon: BarChart3 },
  { label: "Alerts", href: "/alerts", icon: Bell },
  { label: "Bills", href: "/bills", icon: CalendarDays },
  { label: "Settings", href: "/settings", icon: Settings },
];

export default function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const [isAdmin, setIsAdmin] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const [unreadAlerts, setUnreadAlerts] = useState(0);
  useEffect(() => {
    const readRole = () => {
      try {
        setIsAdmin(["admin", "topadmin"].includes(readSessionRole().toLowerCase()));
      } catch { setIsAdmin(false); }
    };
    readRole();
    getUnreadAlertCount().then((x) => setUnreadAlerts(Number((x as {count?:number;Count?:number})?.count ?? (x as {Count?:number})?.Count ?? 0))).catch(()=>{});
    window.addEventListener("securepay:session-change", readRole);
    window.addEventListener("storage", readRole);
    return () => {
      window.removeEventListener("securepay:session-change", readRole);
      window.removeEventListener("storage", readRole);
    };
  }, []);
  const logout = async () => {
    setLogoutError("");
    try {
      await logoutRequest();
      clearSession();
      router.replace("/login");
    } catch {
      setLogoutError("Could not securely sign out. Check your connection and try again.");
    }
  };
  return (
    <aside className="site-sidebar hidden md:flex w-[240px] h-dvh bg-nav-surface text-nav-foreground flex-col fixed left-0 top-0 z-40 border-r border-border px-4 py-5 overflow-y-auto">
      <Link href="/dashboard" className="mb-7 block px-3 py-2">
        <p className="text-xl font-bold leading-none tracking-tight">SecurePay<span className="text-primary">.</span></p>
        <p className="mt-2 text-[10px] font-medium tracking-[0.12em] text-nav-text">BANKING</p>
      </Link>

      <div className="flex flex-col gap-1 flex-1">
        {[...menu, ...(isAdmin ? [{ label: "Admin Settlements", href: "/admin/transactions", icon: ShieldCheck }] : [])].map((item) => {
          const active = pathname === item.href;
          const Icon = item.icon;
          return (
            <Link key={item.href} href={item.href}
              aria-current={active ? "page" : undefined}
              className={`flex h-11 items-center gap-3 px-3 rounded-xl text-sm transition-all ${active ? "nav-link-active" : "text-nav-text hover:bg-surface-2 hover:text-text-primary"}`}>
              <Icon className="w-[18px] h-[18px] shrink-0" />
              {item.label}{item.label === "Alerts" && unreadAlerts > 0 && <span className="ml-auto rounded-full bg-danger-foreground px-2 py-0.5 text-xs text-white">{unreadAlerts}</span>}
            </Link>
          );
        })}
      </div>

      {logoutError && <p role="alert" className="px-2 pb-2 text-xs text-danger-foreground">{logoutError}</p>}
      <Button variant="danger" onClick={logout}
        className="sidebar-logout flex items-center gap-3 px-3 text-sm text-danger-foreground hover:bg-danger-surface">
        <LogOut className="w-[18px] h-[18px]" /> Logout
      </Button>
    </aside>
  );
}
