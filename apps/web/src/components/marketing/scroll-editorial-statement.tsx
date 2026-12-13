"use client";

import { useRef } from "react";
import {
  motion,
  useReducedMotion,
  useScroll,
  useTransform,
  type MotionValue,
} from "motion/react";

const STATEMENT =
  "Most Pine strategies look profitable on 24/7 charts. Tokenized equities on Solana trade through weekend liquidity cliffs, wide off-hours spreads, and silent repainting. Temper is the gate between them.";

const WORDS = STATEMENT.split(" ");

function RevealWord({
  word,
  index,
  total,
  progress,
}: {
  word: string;
  index: number;
  total: number;
  progress: MotionValue<number>;
}) {
  const start = index / total;
  const end = Math.min(1, start + 1.8 / total);
  const opacity = useTransform(progress, [start, end], [0.18, 1]);

  return (
    <motion.span style={{ opacity }} className="inline-block mr-[0.26em]">
      {word}
    </motion.span>
  );
}

export function ScrollEditorialStatement() {
  const containerRef = useRef<HTMLDivElement>(null);
  const prefersReduced = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start 0.84", "end 0.44"],
  });

  return (
    <section
      ref={containerRef}
      className="border-b border-line bg-bg py-24 sm:py-32"
      aria-label="Why Temper exists"
    >
      <div className="mx-auto max-w-4xl px-4 sm:px-6">
        <p className="text-[28px] font-medium leading-[1.22] tracking-[-0.03em] text-fg sm:text-[40px] lg:text-[46px] lg:leading-[1.16]">
          {prefersReduced
            ? STATEMENT
            : WORDS.map((word, idx) => (
                <RevealWord
                  key={`${word}-${idx}`}
                  word={word}
                  index={idx}
                  total={WORDS.length}
                  progress={scrollYProgress}
                />
              ))}
        </p>
      </div>
    </section>
  );
}
