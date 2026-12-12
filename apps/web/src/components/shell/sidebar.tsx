"use client";

import {
  Check,
  ChevronUp,
  Compass,
  Copy,
  ExternalLink,
  Globe,
  LogOut,
  Menu,
  PanelLeft,
  Search,
  Sparkles,
  Wallet,
} from "lucide-react";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { TemperLogoMark } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/motion/theme-toggle";
import { FOOTER_NAV, MAIN_NAV, ShellNav } from "@/components/shell/nav";
import { SIDEBAR_COOKIE } from "@/components/shell/sidebar-cookie";
import { Drawer } from "@/components/ui/drawer";
import { POPOVER_UP_MOTION } from "@/components/ui/motion";
import { GlassSearch, type GlassSearchLayer } from "@/components/ui/glass-search";
import {
  shortenSolanaAddress,
  useSolanaWallet,
} from "@/components/wallet/wallet-provider";
import { playTabTick } from "@/lib/sound";
import { cn } from "@/lib/utils";

function SolanaWalletMenu({
  collapsed,
  onNavigate,
}: {
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const {
    publicKey,
    walletName,
    walletShortCode,
    connected,
    connecting,
    detectedWallets,
    error,
    clearError,
    connect,
    disconnect,
  } = useSolanaWallet();

  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [open]);

  const handleCopyAddress = async () => {
    if (!publicKey) return;
    try {
      await navigator.clipboard.writeText(publicKey);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => {
          playTabTick();
          clearError();
          setOpen((v) => !v);
        }}
        aria-expanded={open}
        aria-label={connected ? "Solana wallet menu" : "Connect Solana wallet"}
        className={cn(
          "flex w-full items-center gap-2.5 rounded-[14px] border border-line bg-surface-2/60 p-2 text-left transition-colors hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40",
          collapsed ? "justify-center" : "justify-between"
        )}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="relative grid size-7 shrink-0 place-items-center rounded-full bg-accent text-[11px] font-semibold text-accent-ink">
            {connected ? (
              walletShortCode ?? "SL"
            ) : (
              <Wallet className="size-3.5" aria-hidden="true" />
            )}
            {connected ? (
              <span
                className="absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full border-2 border-surface bg-success"
                aria-hidden="true"
              />
            ) : null}
          </span>
          {collapsed ? null : (
            <span className="flex min-w-0 flex-col leading-tight">
              <span className="truncate text-xs font-semibold text-fg">
                {connecting
                  ? "Connecting…"
                  : connected && publicKey
                  ? shortenSolanaAddress(publicKey, 4, 4)
                  : "Connect Wallet"}
              </span>
              <span className="truncate text-[11px] text-muted">
                {connected
                  ? `${walletName ?? "Solana"} · Mainnet`
                  : "Solana Mainnet"}
              </span>
            </span>
          )}
        </div>
        {collapsed ? null : (
          <ChevronUp
            className={cn(
              "size-4 shrink-0 text-muted transition-transform",
              open && "rotate-180"
            )}
          />
        )}
      </button>

      <AnimatePresence>
        {open ? (
          <m.div
            {...POPOVER_UP_MOTION}
            style={{ transformOrigin: "bottom left" }}
            className="absolute bottom-full left-0 z-40 mb-2 w-60 rounded-[16px] border border-line bg-surface p-1.5 shadow-[0_12px_36px_-10px_rgb(0_0_0/0.35)]"
          >
            {connected && publicKey ? (
              <>
                <div className="px-2.5 py-1.5">
                  <div className="text-[11px] font-medium uppercase tracking-wider text-muted">
                    {walletName ?? "Solana Wallet"}
                  </div>
                  <div className="mt-0.5 truncate text-xs font-semibold text-fg">
                    {shortenSolanaAddress(publicKey, 6, 6)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyAddress()}
                  className="flex w-full items-center gap-2 rounded-[10px] px-2.5 py-2 text-xs font-medium text-fg transition-colors hover:bg-surface-2"
                >
                  {copied ? (
                    <Check className="size-3.5 text-success" />
                  ) : (
                    <Copy className="size-3.5 text-muted" />
                  )}
                  {copied ? "Address Copied" : "Copy Address"}
                </button>
                <a
                  href={`https://solscan.io/account/${encodeURIComponent(publicKey)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setOpen(false)}
                  className="flex w-full items-center gap-2 rounded-[10px] px-2.5 py-2 text-xs font-medium text-fg transition-colors hover:bg-surface-2"
                >
                  <ExternalLink className="size-3.5 text-muted" />
                  View on Solscan
                </a>
                <button
                  type="button"
                  onClick={() => {
                    void disconnect();
                    setOpen(false);
                  }}
                  className="flex w-full items-center gap-2 rounded-[10px] px-2.5 py-2 text-xs font-medium text-danger transition-colors hover:bg-danger-bg"
                >
                  <LogOut className="size-3.5" />
                  Disconnect Wallet
                </button>
              </>
            ) : (
              <>
                <div className="px-2.5 py-1.5 text-[11px] font-medium uppercase tracking-wider text-muted">
                  Solana Wallets
                </div>
                {detectedWallets.length > 0 ? (
                  detectedWallets.map((w) => (
                    <button
                      key={w.id}
                      type="button"
                      disabled={connecting}
                      onClick={async () => {
                        const pk = await connect(w.id);
                        if (pk) setOpen(false);
                      }}
                      className="flex w-full items-center justify-between rounded-[10px] px-2.5 py-2 text-xs font-medium text-fg transition-colors hover:bg-surface-2 disabled:opacity-50"
                    >
                      <span className="flex items-center gap-2">
                        <span className="grid size-5 place-items-center rounded-full bg-accent/15 text-[10px] font-semibold text-accent">
                          {w.shortCode}
                        </span>
                        {w.name}
                      </span>
                      <span className="text-[11px] text-muted">Detected</span>
                    </button>
                  ))
                ) : (
                  <div className="space-y-1 px-2 py-1">
                    <p className="px-0.5 text-[11px] leading-relaxed text-muted">
                      No Solana browser extension detected. Install a wallet to sign onchain policies and memos.
                    </p>
                    <a
                      href="https://phantom.app"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between rounded-[10px] px-2 py-1.5 text-xs font-medium text-fg transition-colors hover:bg-surface-2"
                    >
                      <span>Install Phantom</span>
                      <ExternalLink className="size-3 text-muted" />
                    </a>
                    <a
                      href="https://solflare.com"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between rounded-[10px] px-2 py-1.5 text-xs font-medium text-fg transition-colors hover:bg-surface-2"
                    >
                      <span>Install Solflare</span>
                      <ExternalLink className="size-3 text-muted" />
                    </a>
                  </div>
                )}
                {error ? (
                  <p className="mt-1 rounded-[10px] bg-danger-bg px-2.5 py-1.5 text-[11px] text-danger">
                    {error}
                  </p>
                ) : null}
              </>
            )}

            <div className="my-1.5 border-t border-line" />
            <Link
              href="/demo"
              onClick={() => {
                setOpen(false);
                onNavigate?.();
              }}
              className="flex items-center gap-2 rounded-[10px] px-2.5 py-2 text-xs font-medium text-fg hover:bg-surface-2"
            >
              <Sparkles className="size-3.5 text-muted" />
              Interactive Demo
            </Link>
            <Link
              href="/"
              onClick={() => {
                setOpen(false);
                onNavigate?.();
              }}
              className="flex items-center gap-2 rounded-[10px] px-2.5 py-2 text-xs font-medium text-muted hover:bg-surface-2 hover:text-fg"
            >
              Back to Landing Page
            </Link>
          </m.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

function SidebarBody({
  collapsed,
  onToggle,
  onNavigate,
}: {
  collapsed: boolean;
  onToggle?: () => void;
  onNavigate?: () => void;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [suggestedPools, setSuggestedPools] = useState<
    Array<{
      value: string;
      label: string;
      description: string;
      badge: string;
      keywords: string[];
    }>
  >([]);

  useEffect(() => {
    let active = true;
    fetch("/api/pools")
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          json: {
            pools?: Array<{
              poolAddress: string;
              ticker: string;
              pairLabel: string;
              dex: string;
              issuer?: string;
              snapshotVolume24hUsd: number;
              globalRefSymbol: string;
            }>;
          } | null
        ) => {
          if (!active || !json?.pools) return;
          setSuggestedPools(
            json.pools.map((pool) => ({
              value: pool.poolAddress,
              label: pool.pairLabel,
              description: `${pool.issuer ?? "xStocks"} · ${pool.dex}`,
              badge: `$${(pool.snapshotVolume24hUsd / 1000).toFixed(0)}K`,
              keywords: [
                pool.ticker,
                pool.globalRefSymbol,
                pool.poolAddress,
                pool.issuer ?? "xStocks",
                "equities",
              ],
            }))
          );
        }
      )
      .catch(() => {
        // Ignore transient network errors
      });
    return () => {
      active = false;
    };
  }, []);

  const focusSearch = useRef(false);
  const term = query.trim().toLowerCase();
  const matches = term
    ? [...MAIN_NAV, ...FOOTER_NAV].filter((item) => item.label.toLowerCase().includes(term))
    : MAIN_NAV;

  const sidebarSearchLayers: GlassSearchLayer[] = useMemo(
    () => [
      {
        value: "pages",
        label: "Pages",
        icon: <Compass className="size-3.5 text-accent" />,
        items: [...MAIN_NAV, ...FOOTER_NAV].map((item) => ({
          value: item.href,
          label: item.label,
          description: item.href,
        })),
      },
      {
        value: "pools",
        label: "Equities",
        icon: <Globe className="size-3.5 text-success" />,
        items: suggestedPools,
        search: async (q, signal) => {
          const res = await fetch(`/api/pools?query=${encodeURIComponent(q)}`, { signal });
          const json = (await res.json()) as {
            pools?: Array<{ poolAddress: string; name: string; dexId: string; volume24hUsd: number }>;
          };
          return (json.pools ?? []).slice(0, 6).map((pool) => ({
            value: pool.poolAddress,
            label: pool.name,
            description: `${pool.dexId || "solana"} · ${pool.poolAddress.slice(0, 8)}…`,
            badge: `$${(pool.volume24hUsd / 1000).toFixed(0)}K`,
          }));
        },
      },
    ],
    [suggestedPools]
  );

  return (
    <div className="flex h-full flex-col gap-4">
      <div className={cn("flex items-center gap-2.5", collapsed ? "flex-col" : "px-1")}>
        <Link
          href="/app"
          onClick={onNavigate}
          aria-label="Temper Overview"
          className="flex min-w-0 flex-1 items-center gap-2.5"
        >
          <TemperLogoMark />
          {collapsed ? null : (
            <span className="flex min-w-0 flex-col leading-tight">
              <span className="truncate text-[15px] font-semibold tracking-[-0.02em] text-fg">
                Temper
              </span>
              <span className="truncate text-xs text-muted">Equity Risk Engine</span>
            </span>
          )}
        </Link>
        {onToggle ? (
          <button
            type="button"
            onClick={onToggle}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="grid size-8 shrink-0 place-items-center rounded-[8px] border border-line text-muted transition-colors hover:bg-surface-2 hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg/30"
          >
            <PanelLeft className="size-4" />
          </button>
        ) : null}
      </div>

      {collapsed ? (
        <button
          type="button"
          onClick={() => {
            focusSearch.current = true;
            onToggle?.();
          }}
          aria-label="Search pages"
          className="mx-auto grid size-10 place-items-center rounded-[12px] bg-surface-2 text-muted hover:text-fg"
        >
          <Search className="size-[18px]" />
        </button>
      ) : (
        <GlassSearch
          compact
          layers={sidebarSearchLayers}
          label="Search pages and tokenized equity pools"
          placeholder="Search pages or equities…"
          onQueryChange={setQuery}
          onAction={(item, layer) => {
            if (layer.value === "pools") {
              router.push(`/app/backtester?pool=${encodeURIComponent(item.value)}`);
            } else {
              router.push(item.value);
            }
            setQuery("");
            onNavigate?.();
          }}
          onSubmitRaw={(q) => {
            if (/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(q)) {
              router.push(`/app/backtester?pool=${encodeURIComponent(q)}`);
              setQuery("");
              onNavigate?.();
            } else if (matches[0]) {
              router.push(matches[0].href);
              setQuery("");
              onNavigate?.();
            }
          }}
          inputRef={(input) => {
            if (input && focusSearch.current) {
              focusSearch.current = false;
              input.focus();
            }
          }}
          empty="No matching pages or equity pools."
        />
      )}

      <nav aria-label="Primary" className="min-h-0 flex-1 overflow-y-auto [scrollbar-width:none]">
        {matches.length === 0 ? (
          <p key={term} className="animate-fade-in px-3 py-2 text-xs text-muted">
            No page matches your search.
          </p>
        ) : (
          <ShellNav
            key={term}
            items={matches}
            collapsed={collapsed}
            onNavigate={onNavigate}
            animate={Boolean(term)}
          />
        )}
      </nav>

      <div className="flex flex-col gap-1.5">
        <ThemeToggle
          variant="rectangle"
          start="bottom-up"
          showLabel={!collapsed}
          className={collapsed ? "mx-auto" : undefined}
        />
        <nav aria-label="Resources">
          <ShellNav items={FOOTER_NAV} collapsed={collapsed} onNavigate={onNavigate} />
        </nav>
        <div className="mt-1">
          <SolanaWalletMenu collapsed={collapsed} onNavigate={onNavigate} />
        </div>
      </div>
    </div>
  );
}

export function Sidebar({ initialCollapsed }: { initialCollapsed: boolean }) {
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  const toggle = () => {
    const next = !collapsed;
    setCollapsed(next);
    document.cookie = `${SIDEBAR_COOKIE}=${next ? "collapsed" : "open"}; path=/; max-age=31536000; samesite=lax`;
  };

  return (
    <aside className="sticky top-0 hidden h-dvh shrink-0 py-3 pl-3 sm:py-4 sm:pl-4 md:block">
      <div
        className={cn(
          "h-full rounded-card border border-line bg-surface p-3 shadow-card transition-[width] duration-200",
          collapsed ? "w-[72px]" : "w-60"
        )}
      >
        <SidebarBody collapsed={collapsed} onToggle={toggle} />
      </div>
    </aside>
  );
}

export function MobileNav() {
  const [open, setOpen] = useState(false);

  return (
    <div className="sticky top-0 z-30 -mx-3 -mt-3 bg-bg/95 px-3 pt-3 backdrop-blur-sm sm:-mx-4 sm:-mt-4 sm:px-4 sm:pt-4 md:hidden">
      <div className="flex items-center justify-between gap-3 rounded-card border border-line bg-surface px-3 py-2.5 shadow-card">
        <Link href="/app" className="flex min-w-0 items-center gap-2.5">
          <TemperLogoMark />
          <span className="flex min-w-0 flex-col leading-tight">
            <span className="truncate text-[15px] font-semibold tracking-[-0.02em] text-fg">
              Temper
            </span>
            <span className="truncate text-xs text-muted">Equity Risk Engine</span>
          </span>
        </Link>
        <div className="flex items-center gap-2">
          <ThemeToggle variant="rectangle" start="bottom-up" />
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label="Open menu"
            aria-expanded={open}
            className="grid size-9 place-items-center rounded-control border border-line text-fg hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg/30"
          >
            <Menu className="size-[18px]" />
          </button>
        </div>
      </div>
      <Drawer open={open} onClose={() => setOpen(false)} label="Menu">
        <SidebarBody collapsed={false} onNavigate={() => setOpen(false)} />
      </Drawer>
    </div>
  );
}
