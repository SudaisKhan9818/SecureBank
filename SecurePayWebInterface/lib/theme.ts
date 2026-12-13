"use client";

export type Theme = "light" | "dark";
const STORAGE_KEY = "securepay.theme";
const THEME_EVENT = "securepay:theme-change";

export function getTheme(): Theme {
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

export function setTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  try { localStorage.setItem(STORAGE_KEY, theme); } catch { /* Theme remains active for this page. */ }
  window.dispatchEvent(new Event(THEME_EVENT));
}

export function loadSavedTheme() {
  let saved: string | null = null;
  try { saved = localStorage.getItem(STORAGE_KEY); } catch { /* Private browsing can disable persistent storage. */ }
  if (saved === "dark" || saved === "light") {
    document.documentElement.dataset.theme = saved;
    window.dispatchEvent(new Event(THEME_EVENT));
  }
}

export function subscribeToTheme(callback: () => void) {
  window.addEventListener(THEME_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(THEME_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}
