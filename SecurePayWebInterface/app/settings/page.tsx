"use client";


import { Badge, Button, Card, PageHeader } from "@/components/ui";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Topbar from "@/components/Topbar";
import { getMyAccounts } from "@/lib/api";
import { clearSession, readStoredProfile, useProtectedPage } from "@/lib/auth";
import { logout as logoutRequest } from "@/lib/api";
import { cancelMyAccount } from "@/lib/api";
import ThemeToggle from "@/components/ThemeToggle";

type ApiRecord = Record<string, unknown>;

export default function SettingsPage() {
  const [balance, setBalance] = useState(0);
  const [email, setEmail] = useState("");
  const [kycStatus, setKycStatus] = useState("");
  const [accountError, setAccountError] = useState("");
  const [logoutError, setLogoutError] = useState("");
  const [cancelError, setCancelError] = useState("");
  const [cancelling, setCancelling] = useState(false);
  const isAuthenticated = useProtectedPage();
  const router = useRouter();
  const profile = readStoredProfile();

  useEffect(() => {
    if (!isAuthenticated) return;
    let active = true;
    getMyAccounts().then((response) => {
      const account = Array.isArray(response) ? response[0] : response && typeof response === "object" ? response as ApiRecord : null;
      if (!active) return;
      setBalance(Number(account?.balance ?? account?.Balance ?? account?.currentBalance ?? account?.CurrentBalance ?? 0));
      setEmail(String(account?.email ?? account?.Email ?? ""));
      setKycStatus(String(account?.kycStatus ?? account?.KycStatus ?? ""));
    }).catch((e: unknown) => {
      if (active) setAccountError(e instanceof Error ? e.message : String(e));
    });
    return () => { active = false; };
  }, [isAuthenticated]);

  const normalizedKyc = kycStatus.trim().toLowerCase();
  const displayKyc = normalizedKyc === "approved" ? "Approved" : normalizedKyc === "rejected" ? "Rejected" : normalizedKyc === "pending" ? "Pending" : "Unavailable";

  if (!isAuthenticated) return null;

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

  const cancelAccount = async () => {
    setCancelError("");
    if (!window.confirm("Withdraw all funds first, balance must be 0. Continue with account cancellation?")) return;
    setCancelling(true);
    try {
      await cancelMyAccount();
      clearSession();
      router.replace("/login");
    } catch (e: unknown) {
      setCancelError(e instanceof Error ? e.message : "Could not cancel account. Please try again.");
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div>
      <Topbar balance={balance} hide={false} setHide={() => {}} />
      <main className="app-page app-page-narrow settings-page">
        <PageHeader title="Settings" />
        <Card as="section">
          <h2 className="font-bold text-lg">Profile</h2>
          <div className="mt-4 grid sm:grid-cols-2 gap-4">
            <div><p className="text-xs text-text-secondary">Name</p><p className="font-semibold">{profile.name || "Name unavailable"}</p></div>
            <div><p className="text-xs text-text-secondary">Email</p><p className="font-semibold">{email || "Email unavailable"}</p></div>
          </div>
        </Card>
        <Card as="section" className="mt-4">
          <h2 className="font-bold text-lg">Identity Verification</h2>
          {accountError ? <div role="alert" className="mt-3"><Badge status="danger">{accountError}</Badge></div> : <div className="mt-3"><Badge status={displayKyc === "Approved" ? "success" : displayKyc === "Rejected" ? "danger" : "warning"}>KYC: {displayKyc}</Badge></div>}
        </Card>
        <Card as="section" className="mt-4">
          <h2 className="font-bold text-lg">Account Security</h2>
          <div className="mt-4 flex items-center justify-between gap-4"><p className="text-sm text-text-secondary">Appearance</p><ThemeToggle /></div>
          <Button variant="secondary" disabled className="mt-4">Change Password - Coming Soon</Button>
          <Button variant="danger" onClick={logout} className="mt-4">Logout</Button>
          {logoutError && <p role="alert" className="mt-3 text-sm text-danger">{logoutError}</p>}
        </Card>
        <Card as="section" className="mt-4">
          <h2 className="font-bold text-lg">Account cancellation</h2>
          <p className="mt-2 text-sm text-text-secondary">Withdraw all funds first, balance must be 0. Pending transactions must be resolved and active cards must be closed.</p>
          <Button variant="danger" onClick={cancelAccount} disabled={cancelling} className="mt-4">
            {cancelling ? "Cancelling..." : "Cancel Account"}
          </Button>
          {cancelError && <p role="alert" className="mt-3 text-sm text-danger">{cancelError}</p>}
        </Card>
      </main>
    </div>
  );
}
