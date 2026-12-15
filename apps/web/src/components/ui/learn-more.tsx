"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, BookOpen, Info, X } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import {
  LEARN_MORE_TOPICS,
  type LearnMoreTopic,
  type LearnMoreTopicId,
} from "@/lib/learn-more-topics";
import { playTabTick } from "@/lib/sound";

function LearnMoreModal({
  topic,
  open,
  onClose,
}: {
  topic: LearnMoreTopic;
  open: boolean;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby={`learn-more-title-${topic.id}`}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/65 backdrop-blur-xs"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 w-full max-w-lg overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg border border-accent/30 bg-accent/10 text-accent">
                  <BookOpen className="size-4" aria-hidden="true" />
                </span>
                <div>
                  <h3
                    id={`learn-more-title-${topic.id}`}
                    className="text-sm font-semibold text-fg"
                  >
                    {topic.title}
                  </h3>
                  <p className="text-[11px] text-muted">How it works under the hood</p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close modal"
                className="inline-flex size-7 items-center justify-center rounded-lg border border-line bg-bg-soft text-muted transition hover:border-line-strong hover:text-fg"
              >
                <X className="size-3.5" />
              </button>
            </div>

            <div className="space-y-4 px-5 py-4">
              <p className="text-xs leading-relaxed text-fg">{topic.summary}</p>
              <ul className="space-y-2">
                {topic.mechanics.map((point, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2 text-xs leading-relaxed text-muted"
                  >
                    <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-accent" />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line bg-bg-soft/60 px-5 py-3.5">
              <button
                type="button"
                onClick={onClose}
                className="inline-flex h-8 items-center justify-center rounded-control border border-line bg-surface px-3 text-xs font-medium text-muted transition hover:border-line-strong hover:text-fg"
              >
                Close
              </button>
              <Link
                href={topic.docsHref}
                onClick={() => {
                  playTabTick();
                  onClose();
                }}
                className="inline-flex h-8 items-center justify-center gap-1.5 rounded-control bg-accent px-3.5 text-xs font-semibold text-accent-ink transition hover:bg-accent-hover"
              >
                <span>{topic.docsLabel}</span>
                <ArrowUpRight className="size-3.5 shrink-0" aria-hidden="true" />
              </Link>
            </div>
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  );
}

/**
 * Hover/focus tooltip icon paired with an underlined accent "Learn more" trigger
 * that opens a detailed mechanics modal linking to the exact section in /docs.
 */
export function InfoTooltip({
  topicId,
  align = "left",
}: {
  topicId: LearnMoreTopicId;
  align?: "left" | "right";
}) {
  const topic = LEARN_MORE_TOPICS[topicId];
  const [tipOpen, setTipOpen] = useState(false);

  return (
    <span
      className="relative inline-flex items-center"
      onMouseEnter={() => setTipOpen(true)}
      onMouseLeave={() => setTipOpen(false)}
    >
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setTipOpen((prev) => !prev);
        }}
        onFocus={() => setTipOpen(true)}
        onBlur={() => setTipOpen(false)}
        aria-label={`About ${topic.title}`}
        className="inline-flex size-4 items-center justify-center rounded-full text-muted transition hover:text-accent focus:outline-none focus:text-accent"
      >
        <Info className="size-3" aria-hidden="true" />
      </button>
      {tipOpen ? (
        <span
          role="tooltip"
          className={`pointer-events-none absolute bottom-full z-40 mb-2 w-56 rounded-lg border border-line-strong bg-surface px-2.5 py-2 text-[11px] font-normal normal-case leading-relaxed text-fg shadow-xl ${
            align === "right" ? "right-0" : "left-1/2 -translate-x-1/2"
          }`}
        >
          {topic.tooltip}
        </span>
      ) : null}
    </span>
  );
}

export function LearnMoreTrigger({
  topicId,
  label = "Learn more",
  className = "",
}: {
  topicId: LearnMoreTopicId;
  label?: string;
  className?: string;
}) {
  const topic = LEARN_MORE_TOPICS[topicId];
  const [modalOpen, setModalOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          playTabTick();
          setModalOpen(true);
        }}
        className={`inline-flex items-center text-[11px] font-medium text-accent underline underline-offset-2 transition hover:opacity-80 ${className}`}
      >
        {label}
      </button>
      <LearnMoreModal
        topic={topic}
        open={modalOpen}
        onClose={() => setModalOpen(false)}
      />
    </>
  );
}
