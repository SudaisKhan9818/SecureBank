"use client";

import { useEffect, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";

type Profile = { name: string; role: string };
type SessionState = { status: "checking" | "authenticated" | "anonymous"; profile: Profile };

const SESSION_EVENT = "securepay:session-change";
let state: SessionState = { status: "checking", profile: { name: "", role: "" } };
const serverState: SessionState = { status: "checking", profile: { name: "", role: "" } };
let bootstrapPromise: Promise<void> | null = null;
const listeners = new Set<() => void>();

function publish() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(SESSION_EVENT));
  listeners.forEach(listener => listener());
}

function subscribe(callback: () => void) {
  listeners.add(callback);
  return () => {
    listeners.delete(callback);
  };
}

function getState() { return state; }
function getServerState(): SessionState { return serverState; }

export function useSession() {
  return useSyncExternalStore(subscribe, getState, getServerState);
}

export function useHasSession() {
  return useSession().status === "authenticated";
}

export function useProtectedPage() {
  const session = useSession();
  const router = useRouter();
  useEffect(() => {
    if (session.status === "anonymous") router.replace("/login");
  }, [session.status, router]);
  return session.status === "authenticated";
}

export function setSession(profile: Partial<Profile> = {}) {
  state = {
    status: "authenticated",
    profile: {
      name: typeof profile.name === "string" ? profile.name : "",
      role: typeof profile.role === "string" ? profile.role : "User"
    }
  };
  publish();
}

export function saveSession(response: unknown) {
  const body = response && typeof response === "object" ? response as Record<string, unknown> : {};
  const data = body.data && typeof body.data === "object" ? body.data as Record<string, unknown> : {};
  const name = body.name ?? body.Name ?? body.fullName ?? body.FullName ?? data.name ?? data.fullName;
  const role = body.role ?? body.Role ?? data.role;
  setSession({ name: typeof name === "string" ? name : "", role: typeof role === "string" ? role : "User" });
}

export async function bootstrapSession() {
  if (state.status !== "checking") return;
  if (bootstrapPromise) return bootstrapPromise;
  bootstrapPromise = (async () => {
    try {
      const { apiFetch } = await import("@/lib/api");
      const profile = await apiFetch("/Auth/session") as Partial<Profile>;
      if (state.status === "checking") setSession(profile);
    } catch {
      if (state.status === "checking") {
        state = { status: "anonymous", profile: { name: "", role: "" } };
        publish();
      }
    } finally {
      bootstrapPromise = null;
    }
  })();
  return bootstrapPromise;
}

export function readStoredProfile(): { name: string } {
  return { name: state.profile.name };
}

export function readSessionRole(): string {
  return state.profile.role;
}

export function hasAuthenticatedSession() {
  return state.status === "authenticated";
}

export function clearSession() {
  state = { status: "anonymous", profile: { name: "", role: "" } };
  publish();
}
