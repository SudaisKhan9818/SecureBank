"use client";


import { Badge, Button, Input, PageHeader } from "@/components/ui";
import ThemeToggle from "@/components/ThemeToggle";
import BankCard from "@/components/BankCard";
import { useEffect, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { login } from "@/lib/api";
import { saveSession, useHasSession } from "@/lib/auth";
import Link from "next/link";

function subscribeToLocation(callback: () => void) {
  window.addEventListener("popstate", callback);
  return () => window.removeEventListener("popstate", callback);
}

function isRegistrationRedirect() {
  return typeof window !== "undefined" && new URLSearchParams(window.location.search).get("registered") === "1";
}

function noRegistrationRedirect() {
  return false;
}

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const showRegistrationNotice = useSyncExternalStore(subscribeToLocation, isRegistrationRedirect, noRegistrationRedirect);
  const hasSession = useHasSession();
  const router = useRouter();

  useEffect(() => {
    if (hasSession) router.replace("/dashboard");
  }, [hasSession, router]);

  const handleLogin = async () => {
    setError("");
    if (!email || !password) { setError("Enter your email address and password."); return; }
    setLoading(true);
    try {
      const response = await login(email, password);
      saveSession(response);
      router.replace("/dashboard");
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="auth-page auth-layout">
      <section className="auth-form-panel">
        <div className="absolute right-6 top-6"><ThemeToggle /></div>
        <div className="auth-form-inner">
          <Link href="/" className="auth-brand block">SecurePay<span className="text-primary">.</span></Link>
          <PageHeader title="Welcome to SecurePay" description="Your private banking, thoughtfully managed." />
          <div className="auth-form-fields">
          <div><label htmlFor="login-email" className="auth-form-label">Email Address</label><Input id="login-email" value={email} onChange={e => setEmail(e.target.value)} placeholder="name@example.com" autoComplete="off" /></div>
          <div><label htmlFor="login-password" className="auth-form-label">Password</label><Input id="login-password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Enter your password" type="password" autoComplete="current-password" /></div>
          {showRegistrationNotice && <Badge status="success">Your account is ready. Please sign in.</Badge>}
          {error && <div role="alert"><Badge status="danger">{error}</Badge></div>}
          <Button variant="primary" onClick={handleLogin} disabled={loading} className="w-full">{loading ? "Signing in..." : "Sign In"}</Button>
          </div>
          <p className="mt-6 text-center text-sm text-text-secondary">New to SecurePay? <Link href="/register" className="auth-inline-link">Create an account</Link></p>
          <p className="mt-5 text-center text-xs text-text-secondary">Secure access to your account and everyday banking.</p>
        </div>
      </section>
      <aside className="auth-visual-panel">
        <div className="auth-visual-content flex flex-col items-center gap-10">
          <BankCard card={{ cardType: "Debit", cardHolderName: "SecurePay Member", expiry: "11/31", last4Digits: "" }} />
          <div className="max-w-sm text-center"><h2 className="text-3xl leading-tight text-text-primary">Your money.<br />Your control.</h2><p className="mt-4 text-sm leading-6 text-text-secondary">A clear, considered view of your accounts, payments, and financial activity.</p></div>
        </div>
      </aside>
    </main>
  );
}
