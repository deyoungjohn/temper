"use client";

import { motion, useReducedMotion } from "motion/react";

const EASE_OUT_EXPO: [number, number, number, number] = [0.22, 1, 0.36, 1];

interface BentoCardItem {
  titleLines: [string, string?];
  body: string;
  glowStyle: string;
  fullWidth?: boolean;
  delay: number;
}

const CARDS: readonly BentoCardItem[] = [
  {
    titleLines: ["Execution that", "prevents mistakes"],
    body: "Onchain basis spread caps, daily spend limits, allowlisted equity mints, and Jupiter V1 slippage floors enforced atomically before Solana capital moves.",
    glowStyle:
      "radial-gradient(ellipse 68% 72% at 6% 4%, rgba(22, 199, 132, 0.42) 0%, rgba(29, 107, 255, 0.38) 38%, transparent 74%)",
    delay: 0,
  },
  {
    titleLines: ["Autonomous bots", "with zero custody"],
    body: "Run two-way BUY and SELL bots from Pine Script or simple timed intervals in seconds, minutes, or hours. Funds stay in your wallet ATA with a bounded allowance and 1-click revoke.",
    glowStyle:
      "radial-gradient(ellipse 68% 72% at 94% 6%, rgba(114, 196, 52, 0.46) 0%, rgba(22, 199, 132, 0.28) 36%, transparent 74%)",
    delay: 0.1,
  },
  {
    titleLines: ["One terminal from idea to mainnet"],
    body: "Backtest against live Solana CLMM liquidity, pass the 7-point unseen holdout gate, anchor a Strategy Passport, and deploy live on NVDAx, TSLAx, SPYx, QQQx, and PreStocks.",
    glowStyle:
      "radial-gradient(ellipse 46% 88% at 6% 96%, rgba(29, 107, 255, 0.46) 0%, rgba(29, 107, 255, 0.14) 44%, transparent 74%), radial-gradient(ellipse 46% 88% at 96% 8%, rgba(114, 196, 52, 0.44) 0%, rgba(22, 199, 132, 0.2) 42%, transparent 74%)",
    fullWidth: true,
    delay: 0.16,
  },
];

export function BentoCapabilities() {
  const reduced = Boolean(useReducedMotion());

  return (
    <section
      id="capabilities"
      className="border-b border-line bg-bg py-24 sm:py-28"
    >
      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
        <motion.div
          initial={reduced ? false : { opacity: 0, y: 28 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.35 }}
          transition={{ duration: 0.6, ease: EASE_OUT_EXPO }}
          className="mx-auto max-w-2xl text-center"
        >
          <h2 className="text-4xl font-semibold tracking-[-0.035em] text-fg text-balance sm:text-[54px] sm:leading-[1.06]">
            What you get with <span className="text-accent">Temper.</span>
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-base leading-relaxed text-muted sm:text-[17px]">
            Onchain risk guardrails for traders, autonomous Policy PDAs for bots, and Pine-to-mainnet tooling.
          </p>
        </motion.div>

        <div className="mt-12 grid grid-cols-1 gap-5 md:grid-cols-2">
          {CARDS.map((card) => (
            <motion.article
              key={card.titleLines.join(" ")}
              initial={reduced ? false : { opacity: 0, y: 56, scale: 0.92 }}
              whileInView={{ opacity: 1, y: 0, scale: 1 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{
                duration: 0.68,
                delay: reduced ? 0 : card.delay,
                ease: EASE_OUT_EXPO,
              }}
              className={`relative overflow-hidden rounded-[28px] border border-white/10 bg-[#0d0e11] px-7 py-12 text-center shadow-[0_24px_64px_rgba(0,0,0,0.45)] sm:px-12 sm:py-14 ${
                card.fullWidth ? "md:col-span-2" : ""
              }`}
            >
              {/* Ambient corner radial glow */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{ background: card.glowStyle }}
              />

              <div className="relative z-10 mx-auto flex max-w-xl flex-col items-center">
                <h3 className="text-2xl font-semibold tracking-[-0.025em] text-white sm:text-[32px] sm:leading-[1.15]">
                  {card.titleLines[0]}
                  {card.titleLines[1] ? (
                    <>
                      <br />
                      {card.titleLines[1]}
                    </>
                  ) : null}
                </h3>
                <p className="mt-4 max-w-md text-sm leading-relaxed text-[#a1a1aa] sm:text-[15px]">
                  {card.body}
                </p>
              </div>
            </motion.article>
          ))}
        </div>
      </div>
    </section>
  );
}
