"use client";

import { useSyncExternalStore } from "react";

const EVENT = "securepay:transaction-search";
let query = "";

function subscribe(callback: () => void) {
  window.addEventListener(EVENT, callback);
  return () => {
    window.removeEventListener(EVENT, callback);
  };
}

function snapshot() {
  return query;
}

export function useTransactionSearch() {
  return useSyncExternalStore(subscribe, snapshot, () => "");
}

export function setTransactionSearch(value: string) {
  query = value.trim();
  window.dispatchEvent(new Event(EVENT));
}
