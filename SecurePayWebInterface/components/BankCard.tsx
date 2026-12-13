"use client";

import { motion } from "framer-motion";
import { Snowflake, Wifi } from "lucide-react";
import { maskCardNumber } from "@/lib/format";

export default function BankCard({ card }: { card: Record<string, unknown> }) {
  const last4 = String(card?.last4Digits ?? card?.Last4Digits ?? "").replace(/\D/g, "").slice(-4);
  const frozen = Boolean(card?.isFrozen ?? card?.IsFrozen);
  const cardType = String(card?.cardType ?? card?.CardType ?? "");
  const cardHolderName = String(card?.cardHolderName ?? card?.CardHolderName ?? "");
  const expiry = String(card?.expiry ?? card?.Expiry ?? "");

  return (
    <motion.div whileHover={{ y: -1 }} className={`bank-card ${frozen ? "bank-card-frozen" : "bank-card-face"}`} aria-label={`${cardType} card ending in ${last4}`}>
      <div className="relative z-10 flex items-start justify-between">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.12em] text-on-black">SECUREPAY</p>
          {cardType && <p className="mt-1 text-[10px] uppercase tracking-[0.1em] bank-card-muted">{cardType} CARD</p>}
        </div>
        <Wifi className="h-[18px] w-[18px] rotate-90 bank-card-muted" strokeWidth={2} aria-label="Contactless" />
      </div>

      <div className="relative z-10 mt-3 flex items-center">
        <div className="bank-chip" role="img" aria-label="EMV chip"><span /></div>
      </div>

      <p className="relative z-10 mt-3 font-mono text-sm tracking-[0.12em] text-white sm:text-[15px]">
        {maskCardNumber(undefined, last4)}
      </p>

      <div className="relative z-10 mt-auto flex items-end justify-between gap-3 pt-3">
        <div className="min-w-0">
          <p className="text-[9px] font-medium tracking-[0.1em] bank-card-muted">CARD HOLDER</p>
          <p className="mt-1 truncate text-[11px] font-semibold uppercase tracking-[0.04em] text-on-black">{cardHolderName || "SECUREPAY MEMBER"}</p>
        </div>
        <div className="shrink-0">
          <p className="text-[9px] font-medium tracking-[0.1em] bank-card-muted">EXPIRES</p>
          <p className="mt-1 text-[11px] font-semibold text-on-black">{expiry || "••/••"}</p>
        </div>
        <span className="shrink-0 text-sm font-bold italic tracking-wide text-on-black">VISA</span>
      </div>

      {frozen && <div className="overlay-scrim absolute inset-0 z-20 flex items-center justify-center"><span className="flex items-center gap-2 rounded-xl bg-surface px-4 py-2 text-xs font-bold text-text-primary"><Snowflake className="h-[18px] w-[18px]" /> FROZEN</span></div>}
    </motion.div>
  );
}
