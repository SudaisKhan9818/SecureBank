"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import Sidebar from "@/components/Sidebar";
import ThemeToggle from "@/components/ThemeToggle";
import SecureBankChat from "@/components/SecureBankChat";
import { bootstrapSession } from "@/lib/auth";
import { useEffect } from "react";

const authenticationRoutes = new Set(["/login", "/register"]);

export default function AppFrame({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isAuthenticationPage = authenticationRoutes.has(pathname);

  useEffect(() => {
    // Remove any old bearer token/profile from earlier builds during the cookie-session migration.
    try {
      localStorage.removeItem("token");
      localStorage.removeItem("user");
      localStorage.removeItem("email");
      localStorage.removeItem("name");
    } catch {
      // Authentication does not depend on browser storage (including private browsing modes).
    }
    void bootstrapSession();
  }, []);

  return <>
    {!isAuthenticationPage && <Sidebar />}
    {!isAuthenticationPage && <SecureBankChat />}
    <div className={`app-shell-main min-h-screen flex flex-col ${isAuthenticationPage ? "" : "md:ml-[240px]"}`}>
      {children}
    </div>
    {!isAuthenticationPage && <nav aria-label="Mobile navigation" className="mobile-navigation md:hidden fixed bottom-0 inset-x-0 bg-surface border-t border-border flex justify-around items-center px-1 py-2 z-50">
      <a href="/dashboard" className="min-h-11 px-2 flex items-center text-xs font-bold text-primary">Home</a>
      <a href="/cards" className="min-h-11 px-2 flex items-center text-xs text-text-secondary">Cards</a>
      <a href="/send-money" className="min-h-11 px-2 flex items-center text-xs text-text-secondary">Send</a>
      <a href="/transactions" className="min-h-11 px-2 flex items-center text-xs text-text-secondary">History</a>
      <a href="/settings" className="min-h-11 px-2 flex items-center text-xs text-text-secondary">Settings</a>
      <ThemeToggle className="h-11 w-11 shrink-0" />
    </nav>}
  </>;
}
