"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { TemperLogoMark } from "@/components/brand/logo";
import { Tabs, TabsList, TabsTrigger } from "@/components/motion/tabs";
import { ThemeToggle } from "@/components/motion/theme-toggle";

const EXTERNAL_TABS = [
  { href: "/", label: "Home" },
  { href: "/stats", label: "Stats" },
  { href: "/demo", label: "Demo" },
  { href: "/for-traders", label: "For Traders" },
  { href: "/docs", label: "Docs" },
] as const;

export function MarketingNavbar() {
  const pathname = usePathname();
  const router = useRouter();

  const activeTab =
    EXTERNAL_TABS.find((t) =>
      t.href === "/" ? pathname === "/" : pathname.startsWith(t.href)
    )?.href ?? "";

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-bg/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5">
          <TemperLogoMark />
          <span className="text-[15px] font-semibold tracking-[-0.02em] text-fg">
            Temper
          </span>
        </Link>

        <nav aria-label="Primary" className="hidden md:block">
          <Tabs
            sound
            variant="pill"
            value={activeTab}
            onValueChange={(nextHref) => router.push(nextHref)}
          >
            <TabsList>
              {EXTERNAL_TABS.map((tab) => (
                <TabsTrigger key={tab.href} value={tab.href}>
                  {tab.label}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        </nav>

        <div className="flex items-center gap-2.5">
          <ThemeToggle variant="rectangle" start="bottom-up" />
          <Link
            href="/app"
            className="inline-flex h-9 items-center gap-1.5 rounded-control bg-accent px-4 text-xs font-semibold text-accent-ink transition-colors hover:bg-accent-hover"
          >
            Launch App
          </Link>
        </div>
      </div>

      {/* Mobile sticky tab strip */}
      <div className="flex justify-center border-t border-line/60 px-4 py-2 md:hidden">
        <Tabs
          sound
          variant="pill"
          value={activeTab}
          onValueChange={(nextHref) => router.push(nextHref)}
        >
          <TabsList>
            {EXTERNAL_TABS.map((tab) => (
              <TabsTrigger key={tab.href} value={tab.href} className="px-3 py-1 text-xs">
                {tab.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      </div>
    </header>
  );
}
