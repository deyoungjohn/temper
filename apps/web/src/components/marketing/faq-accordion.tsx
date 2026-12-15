"use client";

import { Plus } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { EASE_OUT } from "@/components/ui/motion";
import { playSelectTick } from "@/lib/sound";
import { cn } from "@/lib/utils";

const FAQS = [
  {
    q: "Why do standard Nasdaq Pine Scripts fail on Solana xStocks?",
    a: "Traditional equities close nights and weekends, while Solana Raydium CLMM pools trade 24/7. During weekend and thin overnight hours, AMM depth drops and basis spreads widen past ±75 bps — turning profitable TradingView backtests into slippage losses.",
  },
  {
    q: "Does Temper ever take custody of my funds or charge protocol fees?",
    a: "No. Temper is 100% non-custodial and charges 0% protocol fees. Your funds stay in your own Solana wallet ATAs; our onchain Anchor Risk Firewall only authorizes a bounded SPL Token delegation via a user-owned Policy PDA with strict per-order, 24h spend, and basis caps that you can revoke onchain in one click.",
  },
  {
    q: "How does the 70/30 Dual-Window Preflight Gate prevent curve-fitting?",
    a: "Every strategy is evaluated across a deterministic 70% Development window and a 30% Unseen Holdout window under an immutable SHA-256 thresholds fingerprint. Passing mints a 24-hour Gate Pass bound to your exact Pine script fingerprint — editing even one character invalidates it.",
  },
  {
    q: "Can I test Temper without connecting a wallet or API key?",
    a: "Yes. Visit the Interactive Demo (/demo) or Launch App (/app) to lint, replay, and run the 7-criteria Preflight Gate on real Pine Scripts immediately in your browser Web Worker.",
  },
  {
    q: "What happens if basis spread spikes while a strategy is running 24/7?",
    a: "The Pre-Trade Risk Firewall checks live pool liquidity, cross-venue basis spread (±75 bps default), daily loss kill-switch, allowlisted xStocks mints, and Auto-TWAP sizing before any swap is built. Breaches are blocked and logged with exact saved basis metrics.",
  },
];

export function FaqAccordion() {
  const [openIdx, setOpenIdx] = useState<number | null>(0);

  return (
    <div className="divide-y divide-line border-y border-line">
      {FAQS.map((item, idx) => {
        const isOpen = openIdx === idx;
        return (
          <div key={item.q}>
            <button
              type="button"
              onClick={() => {
                playSelectTick(true);
                setOpenIdx(isOpen ? null : idx);
              }}
              aria-expanded={isOpen}
              className="flex w-full items-center justify-between gap-4 py-5 text-left text-sm font-medium text-fg transition-colors hover:text-muted"
            >
              <span>{item.q}</span>
              <Plus
                className={cn(
                  "size-4 shrink-0 text-muted transition-transform duration-200",
                  isOpen && "rotate-45 text-fg"
                )}
              />
            </button>
            <AnimatePresence initial={false}>
              {isOpen ? (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.22, ease: EASE_OUT }}
                  className="overflow-hidden"
                >
                  <p className="pb-5 pr-8 text-sm leading-relaxed text-muted">{item.a}</p>
                </motion.div>
              ) : null}
            </AnimatePresence>
          </div>
        );
      })}
    </div>
  );
}
