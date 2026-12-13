"use client";



import { Button } from "@/components/ui";
import { useEffect, useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";
import { getTheme, loadSavedTheme, setTheme, subscribeToTheme } from "@/lib/theme";

export default function ThemeToggle({ className = "" }: { className?: string }) {
  const theme = useSyncExternalStore(subscribeToTheme, getTheme, () => "light");
  useEffect(() => { loadSavedTheme(); }, []);
  const dark = theme === "dark";

  return <Button type="button" aria-label={`Switch to ${dark ? "light" : "dark"} mode`} aria-pressed={dark} title={`${dark ? "Light" : "Dark"} mode`} onClick={() => setTheme(dark ? "light" : "dark")} variant="secondary" className={`theme-switch w-12 p-0 ${className}`}>
    <span className={`theme-switch-track ${dark ? "is-on" : ""}`} aria-hidden="true"><span className="theme-switch-knob">{dark ? <Moon /> : <Sun />}</span></span>
  </Button>;
}
