"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  BookOpen,
  ExternalLink,
  FileText,
  Menu,
  Search,
  X,
} from "lucide-react";
import { TemperLogoMark } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/motion/theme-toggle";
import { Drawer } from "@/components/ui/drawer";
import { ALL_DOC_PAGES, DOC_GROUPS, getDocHref } from "@/lib/docs";
import { cn } from "@/lib/utils";

interface SearchHit {
  title: string;
  subtitle: string;
  group: string;
  href: string;
  matchSnippet?: string;
}

function DocsNavList({
  activeHref,
  onNavigate,
}: {
  activeHref: string;
  onNavigate?: () => void;
}) {
  return (
    <div className="flex h-full flex-col justify-between gap-6">
      <nav aria-label="Documentation sections" className="space-y-5">
        {DOC_GROUPS.map((group) => {
          const pages = ALL_DOC_PAGES.filter((p) => p.group === group);
          if (pages.length === 0) return null;
          return (
            <div key={group}>
              <p className="mb-1.5 px-2.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
                {group}
              </p>
              <ul className="space-y-0.5">
                {pages.map((page) => {
                  const href = getDocHref(page.slug);
                  const active = activeHref === href;
                  return (
                    <li key={page.slug}>
                      <Link
                        href={href}
                        onClick={onNavigate}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "block rounded-[8px] px-2.5 py-1.5 text-[13px] transition-colors",
                          active
                            ? "bg-accent/15 font-semibold text-accent-text"
                            : "text-muted hover:bg-surface-2 hover:text-fg"
                        )}
                      >
                        {page.shortTitle ?? page.title}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>

      <div className="border-t border-line pt-4">
        <a
          href="https://www.coingecko.com/en/api"
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center justify-between rounded-[8px] border border-line bg-bg-soft px-3 py-2 text-[11px] text-muted transition-colors hover:border-fg/20 hover:text-fg"
        >
          <span>Data by CoinGecko API</span>
          <ExternalLink className="size-3 shrink-0" />
        </a>
      </div>
    </div>
  );
}

export function DocsShell({ children }: { children: ReactNode }) {
  const pathname = usePathname() || "/docs";
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        setSearchOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (searchOpen) {
      setTimeout(() => inputRef.current?.focus(), 20);
    } else {
      setQuery("");
    }
  }, [searchOpen]);

  const searchResults = useMemo<SearchHit[]>(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return ALL_DOC_PAGES.slice(0, 8).map((p) => ({
        title: p.title,
        subtitle: p.subtitle,
        group: p.group,
        href: getDocHref(p.slug),
      }));
    }

    const hits: SearchHit[] = [];
    for (const page of ALL_DOC_PAGES) {
      const baseHref = getDocHref(page.slug);
      if (
        page.title.toLowerCase().includes(q) ||
        page.subtitle.toLowerCase().includes(q)
      ) {
        hits.push({
          title: page.title,
          subtitle: page.subtitle,
          group: page.group,
          href: baseHref,
        });
      }
      for (const sec of page.sections) {
        const headingMatch = sec.heading.toLowerCase().includes(q);
        let snippet: string | undefined;
        if (!headingMatch) {
          for (const b of sec.blocks) {
            if (b.type === "p" && b.text.toLowerCase().includes(q)) {
              snippet = b.text.slice(0, 110);
              break;
            }
            if (b.type === "callout" && b.text.toLowerCase().includes(q)) {
              snippet = b.text.slice(0, 110);
              break;
            }
            if (b.type === "list") {
              const found = b.items.find(
                (i) =>
                  i.text.toLowerCase().includes(q) ||
                  (i.lead && i.lead.toLowerCase().includes(q))
              );
              if (found) {
                snippet = `${found.lead ? `${found.lead} ` : ""}${found.text}`.slice(0, 110);
                break;
              }
            }
          }
        }
        if (headingMatch || snippet) {
          hits.push({
            title: `${page.title} — ${sec.heading}`,
            subtitle: snippet ?? page.subtitle,
            group: page.group,
            href: `${baseHref}#${sec.id}`,
          });
        }
      }
    }
    return hits.slice(0, 14);
  }, [query]);

  return (
    <div className="flex min-h-dvh flex-col bg-bg text-fg">
      {/* GitBook-style Sticky Top Bar */}
      <header className="sticky top-0 z-40 border-b border-line bg-bg/95 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open documentation navigation"
              className="grid size-8 place-items-center rounded-[8px] border border-line text-muted hover:bg-surface-2 hover:text-fg lg:hidden"
            >
              <Menu className="size-4" />
            </button>
            <Link href="/docs" className="flex items-center gap-2.5">
              <TemperLogoMark />
              <span className="text-[15px] font-semibold tracking-[-0.02em] text-fg">
                Temper
              </span>
              <span className="rounded-full border border-line bg-surface-2 px-2 py-0.5 text-[11px] font-medium text-muted">
                Docs
              </span>
            </Link>
          </div>

          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="flex h-9 w-full max-w-sm items-center justify-between gap-2 rounded-[10px] border border-line bg-surface px-3 text-xs text-muted transition-colors hover:border-fg/25 hover:text-fg"
          >
            <span className="flex items-center gap-2 truncate">
              <Search className="size-3.5 shrink-0" />
              <span className="truncate">Search documentation...</span>
            </span>
            <kbd className="hidden rounded border border-line bg-bg-soft px-1.5 py-0.5 text-[10px] font-medium text-muted sm:inline-block">
              Ctrl K
            </kbd>
          </button>

          <div className="flex items-center gap-2">
            <Link
              href="/stats"
              className="hidden rounded-[8px] px-2.5 py-1.5 text-xs font-medium text-muted transition-colors hover:bg-surface-2 hover:text-fg sm:inline-flex"
            >
              Proof
            </Link>
            <Link
              href="/demo"
              className="hidden rounded-[8px] px-2.5 py-1.5 text-xs font-medium text-muted transition-colors hover:bg-surface-2 hover:text-fg sm:inline-flex"
            >
              Demo
            </Link>
            <Link
              href="/app"
              className="hidden rounded-[8px] bg-accent px-3 py-1.5 text-xs font-medium text-accent-ink transition-colors hover:bg-accent-hover sm:inline-flex"
            >
              Open App
            </Link>
            <ThemeToggle variant="rectangle" start="top-right" />
          </div>
        </div>
      </header>

      {/* Main 3-Column GitBook Body */}
      <div className="mx-auto flex w-full max-w-[1440px] flex-1">
        <aside className="sticky top-14 hidden h-[calc(100dvh-3.5rem)] w-64 shrink-0 overflow-y-auto border-r border-line px-4 py-6 lg:block">
          <DocsNavList activeHref={pathname} />
        </aside>

        <main id="main-content" tabIndex={-1} className="min-w-0 flex-1 outline-none">
          {children}
        </main>
      </div>

      {/* Mobile Navigation Drawer */}
      <Drawer open={mobileOpen} onClose={() => setMobileOpen(false)} label="Documentation">
        <div className="pb-4">
          <DocsNavList activeHref={pathname} onNavigate={() => setMobileOpen(false)} />
        </div>
      </Drawer>

      {/* Ctrl+K Search Modal */}
      {searchOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Search documentation"
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 px-4 pt-16 backdrop-blur-xs sm:pt-24"
          onClick={() => setSearchOpen(false)}
        >
          <div
            className="w-full max-w-xl overflow-hidden rounded-card border border-line bg-surface shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2.5 border-b border-line px-4 py-3">
              <Search className="size-4 shrink-0 text-muted" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search concepts, Anchor program, endpoints, benchmarks..."
                className="w-full bg-transparent text-sm text-fg placeholder:text-muted focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                aria-label="Close search"
                className="grid size-7 place-items-center rounded-[6px] text-muted hover:bg-surface-2 hover:text-fg"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="max-h-[60dvh] overflow-y-auto p-2">
              {searchResults.length === 0 ? (
                <div className="px-4 py-8 text-center text-xs text-muted">
                  No documentation matches &ldquo;{query}&rdquo;.
                </div>
              ) : (
                <ul className="space-y-0.5">
                  {searchResults.map((hit) => (
                    <li key={hit.href + hit.title}>
                      <button
                        type="button"
                        onClick={() => {
                          setSearchOpen(false);
                          router.push(hit.href);
                        }}
                        className="flex w-full items-start gap-3 rounded-[8px] px-3 py-2.5 text-left transition-colors hover:bg-surface-2"
                      >
                        <FileText className="mt-0.5 size-4 shrink-0 text-accent-text" />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="truncate text-xs font-semibold text-fg">
                              {hit.title}
                            </span>
                            <span className="shrink-0 rounded bg-bg-soft px-1.5 py-0.5 text-[10px] text-muted">
                              {hit.group}
                            </span>
                          </div>
                          <p className="mt-0.5 line-clamp-1 text-[11px] text-muted">
                            {hit.subtitle}
                          </p>
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="flex items-center justify-between border-t border-line bg-bg-soft px-4 py-2 text-[11px] text-muted">
              <span className="flex items-center gap-1.5">
                <BookOpen className="size-3.5" />
                {ALL_DOC_PAGES.length} guides indexed
              </span>
              <span>ESC to close</span>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
