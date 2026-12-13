"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "@/lib/auth";

export default function HomePage() {
  const router = useRouter();
  const session = useSession();
  useEffect(() => {
    if (session.status === "authenticated") router.replace("/dashboard");
    if (session.status === "anonymous") router.replace("/login");
  }, [session.status, router]);
  return null;
}
