"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  AlertTriangle,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  Info,
  Lightbulb,
  List,
  ShieldAlert,
} from "lucide-react";
import {
  getAdjacentDocs,
  getDocHref,
  type CalloutTone,
  type DocBlock,
  type DocPage,
} from "@/lib/docs";
import { cn } from "@/lib/utils";

function CodeBlock({
  code,
  filename,
  lang,
}: {
  code: string;
  filename?: string;
  lang: string;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable in non-secure context
    }
  };

  return (
    <div className="my-4 overflow-hidden rounded-[12px] border border-line bg-surface-2">
      <div className="flex items-center justify-between border-b border-line bg-bg-soft/70 px-3.5 py-2 text-[11px] text-muted">
        <span className="font-medium text-fg/80">{filename ?? lang}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 rounded-[6px] px-2 py-0.5 text-[11px] font-medium text-muted transition-colors hover:bg-surface hover:text-fg"
        >
          {copied ? <Check className="size-3 text-success" /> : <Copy className="size-3" />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className="overflow-x-auto p-4 text-[12.5px] leading-[1.65] text-fg tabular-nums">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function CalloutBlock({
  tone,
  title,
  text,
}: {
  tone: CalloutTone;
  title?: string;
  text: string;
}) {
  const styles: Record<CalloutTone, { wrap: string; icon: typeof Info }> = {
    info: { wrap: "border-info/30 bg-info-bg/50 text-fg", icon: Info },
    tip: { wrap: "border-success/30 bg-success-bg/50 text-fg", icon: Lightbulb },
    warn: { wrap: "border-warn/35 bg-warn-bg/50 text-fg", icon: AlertTriangle },
    danger: { wrap: "border-danger/35 bg-danger-bg/50 text-fg", icon: ShieldAlert },
  };
  const { wrap, icon: Icon } = styles[tone];

  return (
    <div className={cn("my-4 flex gap-3 rounded-[12px] border px-4 py-3.5", wrap)}>
      <Icon className="mt-0.5 size-4 shrink-0 opacity-90" />
      <div className="min-w-0 space-y-1 text-[13.5px] leading-relaxed">
        {title ? <p className="font-semibold text-fg">{title}</p> : null}
        <p className="text-fg/85">{text}</p>
      </div>
    </div>
  );
}

function RenderBlock({ block }: { block: DocBlock }) {
  switch (block.type) {
    case "p":
      return (
        <p className="my-3.5 text-[14.5px] leading-[1.75] text-fg/85">
          {block.text}
        </p>
      );
    case "callout":
      return <CalloutBlock tone={block.tone} title={block.title} text={block.text} />;
    case "code":
      return <CodeBlock code={block.code} filename={block.filename} lang={block.lang} />;
    case "list": {
      const Tag = block.ordered ? "ol" : "ul";
      return (
        <Tag
          className={cn(
            "my-4 space-y-2.5 pl-5 text-[14px] leading-[1.7] text-fg/85",
            block.ordered ? "list-decimal" : "list-disc"
          )}
        >
          {block.items.map((item, idx) => (
            <li key={idx} className="pl-1">
              {item.lead ? <strong className="font-semibold text-fg">{item.lead} </strong> : null}
              <span>{item.text}</span>
            </li>
          ))}
        </Tag>
      );
    }
    case "table":
      return (
        <div className="my-5 overflow-x-auto rounded-[12px] border border-line bg-surface">
          <table className="w-full min-w-[540px] border-collapse text-left text-[13px]">
            <thead>
              <tr className="border-b border-line bg-bg-soft/70">
                {block.headers.map((h) => (
                  <th
                    key={h}
                    scope="col"
                    className="px-3.5 py-2.5 text-[11.5px] font-semibold uppercase tracking-[0.04em] text-muted"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {block.rows.map((row, rIdx) => (
                <tr key={rIdx} className="transition-colors hover:bg-surface-2/60">
                  {row.map((cell, cIdx) => (
                    <td
                      key={cIdx}
                      className={cn(
                        "px-3.5 py-2.5 align-top leading-relaxed tabular-nums",
                        cIdx === 0 ? "font-medium text-fg" : "text-fg/80"
                      )}
                    >
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case "kv":
      return (
        <div className="my-4 divide-y divide-line overflow-hidden rounded-[12px] border border-line bg-surface">
          {block.items.map((item) => (
            <div
              key={item.label}
              className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
            >
              <span className="text-xs font-medium text-muted">{item.label}</span>
              {item.href ? (
                <a
                  href={item.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 break-all text-xs font-semibold text-accent-text hover:underline tabular-nums"
                >
                  <span>{item.value}</span>
                  <ExternalLink className="size-3 shrink-0" />
                </a>
              ) : (
                <span className="break-all text-xs font-semibold text-fg tabular-nums">
                  {item.value}
                </span>
              )}
            </div>
          ))}
        </div>
      );
    case "cards":
      return (
        <div className="my-5 grid gap-3 sm:grid-cols-2">
          {block.items.map((card) => (
            <Link
              key={card.href}
              href={card.href}
              className="group flex items-start justify-between gap-3 rounded-[12px] border border-line bg-surface p-4 transition-colors hover:border-accent/50 hover:bg-surface-2/70"
            >
              <div className="min-w-0">
                <p className="text-[14px] font-semibold text-fg group-hover:text-accent-text">
                  {card.title}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-muted">{card.description}</p>
              </div>
              <ChevronRight className="mt-0.5 size-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-accent-text" />
            </Link>
          ))}
        </div>
      );
  }
}

export function DocsArticle({ page }: { page: DocPage }) {
  const [activeId, setActiveId] = useState<string>(page.sections[0]?.id ?? "");
  const { prev, next } = getAdjacentDocs(page.slug);

  useEffect(() => {
    setActiveId(page.sections[0]?.id ?? "");
    const ids = page.sections.map((s) => s.id);
    const els = ids
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => el !== null);
    if (els.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]?.target.id) {
          setActiveId(visible[0].target.id);
        }
      },
      { rootMargin: "-72px 0px -65% 0px", threshold: 0 }
    );

    for (const el of els) observer.observe(el);
    return () => observer.disconnect();
  }, [page]);

  return (
    <div className="flex w-full justify-center">
      {/* Center Article Column */}
      <article className="min-w-0 max-w-3xl flex-1 px-5 py-8 sm:px-10 sm:py-10">
        <p className="text-[11.5px] font-semibold uppercase tracking-[0.08em] text-accent-text">
          {page.group}
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em] text-fg sm:text-[34px]">
          {page.title}
        </h1>
        <p className="mt-3 text-[15px] leading-relaxed text-muted">{page.subtitle}</p>

        <hr className="my-7 border-line" />

        <div className="space-y-10">
          {page.sections.map((section) => (
            <section
              key={section.id}
              id={section.id}
              className="scroll-mt-20"
            >
              <h2 className="text-xl font-semibold tracking-[-0.02em] text-fg">
                <a
                  href={`#${section.id}`}
                  className="hover:text-accent-text"
                >
                  {section.heading}
                </a>
              </h2>
              <div className="mt-2">
                {section.blocks.map((block, idx) => (
                  <RenderBlock key={idx} block={block} />
                ))}
              </div>
            </section>
          ))}
        </div>

        {/* Previous / Next Navigation Cards */}
        <nav
          aria-label="Adjacent documentation pages"
          className="mt-14 grid gap-3 border-t border-line pt-6 sm:grid-cols-2"
        >
          {prev ? (
            <Link
              href={getDocHref(prev.slug)}
              className="group flex items-center gap-3 rounded-[12px] border border-line bg-surface p-4 transition-colors hover:border-accent/50 hover:bg-surface-2/60"
            >
              <ChevronLeft className="size-4 shrink-0 text-muted group-hover:text-accent-text" />
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-muted">Previous</p>
                <p className="truncate text-sm font-semibold text-fg group-hover:text-accent-text">
                  {prev.title}
                </p>
              </div>
            </Link>
          ) : (
            <div />
          )}
          {next ? (
            <Link
              href={getDocHref(next.slug)}
              className="group flex items-center justify-end gap-3 rounded-[12px] border border-line bg-surface p-4 text-right transition-colors hover:border-accent/50 hover:bg-surface-2/60"
            >
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-muted">Next</p>
                <p className="truncate text-sm font-semibold text-fg group-hover:text-accent-text">
                  {next.title}
                </p>
              </div>
              <ChevronRight className="size-4 shrink-0 text-muted group-hover:text-accent-text" />
            </Link>
          ) : null}
        </nav>

        <footer className="mt-10 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-5 text-[11px] text-muted">
          <span>Temper Documentation · Solana Mainnet</span>
          <a
            href="https://www.coingecko.com/en/api"
            target="_blank"
            rel="noopener noreferrer"
            className="underline decoration-line underline-offset-2 hover:text-fg"
          >
            Market data powered by CoinGecko API
          </a>
        </footer>
      </article>

      {/* Right Sticky ON THIS PAGE Table of Contents */}
      <aside className="sticky top-14 hidden h-[calc(100dvh-3.5rem)] w-56 shrink-0 overflow-y-auto px-4 py-10 xl:block">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
          <List className="size-3.5" />
          <span>On this page</span>
        </div>
        <ul className="mt-3 space-y-1 border-l border-line">
          {page.sections.map((sec) => {
            const isActive = activeId === sec.id;
            return (
              <li key={sec.id}>
                <a
                  href={`#${sec.id}`}
                  className={cn(
                    "-ml-px block border-l-2 py-1 pl-3 text-[12.5px] leading-snug transition-colors",
                    isActive
                      ? "border-accent font-medium text-accent-text"
                      : "border-transparent text-muted hover:border-fg/30 hover:text-fg"
                  )}
                >
                  {sec.heading}
                </a>
              </li>
            );
          })}
        </ul>
      </aside>
    </div>
  );
}
