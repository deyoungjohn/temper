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
                "relative flex h-10 items-center gap-3 rounded-[10px] text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50",
                collapsed ? "justify-center" : "px-3",
                active
                  ? "text-accent-ink"
                  : "text-muted hover:bg-surface-2 hover:text-fg"
              )}
            >
              {active ? (
                <m.span
                  layoutId="temper-sidebar-active-pill"
                  transition={{ type: "spring", stiffness: 460, damping: 36 }}
                  className="pointer-events-none absolute inset-0 rounded-[10px] bg-accent shadow-[0_2px_10px_rgba(41,98,255,0.35)]"
                />
              ) : null}
              <IconComp className="relative z-10 size-[18px] shrink-0" />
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
