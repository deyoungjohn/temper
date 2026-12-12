"use client";

import {
  Activity,
  BookOpen,
  Code2,
  LayoutGrid,
  Settings,
  type LucideIcon,
} from "lucide-react";
import * as m from "motion/react-m";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { playTabTick } from "@/lib/sound";
import { cn } from "@/lib/utils";

export type ShellNavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
};

export const MAIN_NAV: ShellNavItem[] = [
  { href: "/app", label: "Overview", icon: LayoutGrid },
  { href: "/app/terminal", label: "Terminal", icon: Activity },
  { href: "/app/backtester", label: "Backtester", icon: Code2 },
];

export const FOOTER_NAV: ShellNavItem[] = [
  { href: "/docs", label: "Documentation", icon: BookOpen },
  { href: "/app/settings", label: "Settings", icon: Settings },
];

export function ShellNav({
  items,
  collapsed = false,
  onNavigate,
  animate = false,
}: {
  items: ShellNavItem[];
  collapsed?: boolean;
  onNavigate?: () => void;
  animate?: boolean;
}) {
  const pathname = usePathname();
  const isActive = (href: string) => {
    if (href === "/app") return pathname === "/app";
    if (href === "/app/terminal") {
      return (
        pathname.startsWith("/app/terminal") ||
        pathname.startsWith("/app/markets") ||
        pathname.startsWith("/app/firewall")
      );
    }
    if (href === "/app/backtester") {
      return (
        pathname.startsWith("/app/backtester") ||
        pathname.startsWith("/app/strategies") ||
        pathname.startsWith("/app/passports")
      );
    }
    return pathname.startsWith(href);
  };

  return (
    <ul className="flex flex-col gap-1">
      {items.map((item, index) => {
        const active = isActive(item.href);
        const IconComp = item.icon;
        return (
          <li
            key={item.href}
            className={cn("relative", animate && "animate-row-in")}
            style={animate ? { animationDelay: `${index * 30}ms` } : undefined}
          >
            <Link
              href={item.href}
              onClick={() => {
                playTabTick();
                onNavigate?.();
              }}
              aria-current={active ? "page" : undefined}
              title={collapsed ? item.label : undefined}
              className={cn(
                "relative flex h-9 items-center gap-2.5 rounded-control text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50",
                collapsed ? "justify-center" : "px-3",
                active
                  ? "text-fg"
                  : "text-muted hover:bg-surface-2/60 hover:text-fg"
              )}
            >
              {active ? (
                <m.span
                  layoutId="temper-sidebar-active-pill"
                  transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                  className="pointer-events-none absolute inset-0 rounded-control border border-line bg-surface-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]"
                >
                  <span
                    aria-hidden="true"
                    className="absolute inset-y-2 left-0 w-0.5 rounded-full bg-accent"
                  />
                </m.span>
              ) : null}
              <IconComp
                className={cn(
                  "relative z-10 size-4 shrink-0",
                  active ? "text-fg" : "text-muted"
                )}
                aria-hidden="true"
              />
              {collapsed ? (
                <span className="sr-only">{item.label}</span>
              ) : (
                <span className="relative z-10 truncate">{item.label}</span>
              )}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
