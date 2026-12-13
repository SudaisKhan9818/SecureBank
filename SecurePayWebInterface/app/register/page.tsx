"use client";


import { Badge, Button, Input, PageHeader } from "@/components/ui";
import ThemeToggle from "@/components/ThemeToggle";
import BankCard from "@/components/BankCard";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { register } from "@/lib/api";
import { saveSession, useHasSession } from "@/lib/auth";
import Link from "next/link";

export default function RegisterPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const hasSession = useHasSession();
  const router = useRouter();

  useEffect(() => {
    if (hasSession) router.replace("/dashboard");
  }, [hasSession, router]);

  const handleRegister = async () => {
    setError("");
    if (!name.trim() || !email.trim() || !password) { setError("Enter your name, email address, and password."); return; }
    setLoading(true);
    try {
      const response = await register({ name: name.trim(), email: email.trim(), password });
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
          <PageHeader title="Create your account" description="Join SecurePay private banking." />
          <div className="auth-form-fields">
          <div><label htmlFor="register-name" className="auth-form-label">Full Name</label><Input id="register-name" value={name} onChange={e => setName(e.target.value)} placeholder="Your full name" autoComplete="name" /></div>
          <div><label htmlFor="register-email" className="auth-form-label">Email Address</label><Input id="register-email" value={email} onChange={e => setEmail(e.target.value)} placeholder="name@example.com" autoComplete="off" /></div>
          <div><label htmlFor="register-password" className="auth-form-label">Password</label><Input id="register-password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Create a password" type="password" autoComplete="new-password" /></div>
          {error && <div role="alert"><Badge status="danger">{error}</Badge></div>}
          <Button variant="primary" onClick={handleRegister} disabled={loading} className="w-full">{loading ? "Creating account..." : "Create Account"}</Button>
          </div>
          <p className="mt-6 text-center text-sm text-text-secondary">Already a member? <Link href="/login" className="auth-inline-link">Sign in</Link></p>
        </div>
      </section>
      <aside className="auth-visual-panel">
        <div className="auth-visual-content flex flex-col items-center gap-10">
          <BankCard card={{ cardType: "Debit", cardHolderName: "SecurePay Member", expiry: "11/31", last4Digits: "••••" }} />
          <div className="max-w-sm text-center"><h2 className="text-3xl leading-tight text-text-primary">Private banking,<br />made personal.</h2><p className="mt-4 text-sm leading-6 text-text-secondary">Bring the details of your everyday finances into a single, calm space.</p></div>
        </div>
      </aside>
    </main>
  );
}
