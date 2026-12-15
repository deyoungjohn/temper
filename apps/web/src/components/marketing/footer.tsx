import Link from "next/link";
import { TemperLogoMark } from "@/components/brand/logo";

export function MarketingFooter() {
  return (
    <footer className="border-t border-line bg-bg">
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="grid gap-10 md:grid-cols-5">
          <div className="md:col-span-2">
            <Link href="/" className="flex items-center gap-2.5">
              <TemperLogoMark />
              <span className="text-[15px] font-semibold tracking-[-0.02em] text-fg">
                Temper
              </span>
            </Link>
            <p className="mt-3 max-w-xs text-xs leading-relaxed text-muted">
              Solana Tokenized Equities Pine Script Engine &amp; Risk Terminal. Stress-test strategies on real
              CLMM liquidity before risking a single USDC.
            </p>
            <p className="mt-4 text-[11px] text-muted">
              Market data powered by{" "}
              <a
                href="https://www.coingecko.com/en/api"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-fg underline decoration-line underline-offset-2 transition-colors hover:text-accent"
              >
                CoinGecko API
              </a>{" "}
              · Execution: Jupiter Swap V1 + Solana Anchor Firewall + SPL Memo v2
            </p>
          </div>

          <div>
            <h3 className="text-xs font-medium text-fg">Product</h3>
            <ul className="mt-3 space-y-1 text-xs text-muted">
              <li><Link href="/app" className="inline-flex min-h-6 items-center hover:text-fg">Terminal</Link></li>
              <li><Link href="/demo" className="inline-flex min-h-6 items-center hover:text-fg">Interactive Demo</Link></li>
              <li><Link href="/stats" className="inline-flex min-h-6 items-center hover:text-fg">Live Stats</Link></li>
              <li><Link href="/app/markets" className="inline-flex min-h-6 items-center hover:text-fg">Equity Markets</Link></li>
              <li><Link href="/app/firewall" className="inline-flex min-h-6 items-center hover:text-fg">Risk Firewall</Link></li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-medium text-fg">Traders</h3>
            <ul className="mt-3 space-y-1 text-xs text-muted">
              <li><Link href="/for-traders" className="inline-flex min-h-6 items-center hover:text-fg">Why Temper</Link></li>
              <li><Link href="/app/strategies" className="inline-flex min-h-6 items-center hover:text-fg">Pine Presets</Link></li>
              <li><Link href="/app/passports" className="inline-flex min-h-6 items-center hover:text-fg">Strategy Passports</Link></li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-medium text-fg">Docs</h3>
            <ul className="mt-3 space-y-1 text-xs text-muted">
              <li><Link href="/docs" className="inline-flex min-h-6 items-center hover:text-fg">Architecture</Link></li>
              <li><Link href="/docs#gate" className="inline-flex min-h-6 items-center hover:text-fg">Preflight Gate</Link></li>
              <li><Link href="/docs#memo" className="inline-flex min-h-6 items-center hover:text-fg">SPL Memo v2</Link></li>
              <li><Link href="/app/settings" className="inline-flex min-h-6 items-center hover:text-fg">Settings</Link></li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-6 text-[11px] text-muted">
          <span>© {new Date().getFullYear()} Temper. Non-custodial Solana tokenized equities risk infrastructure.</span>
          <span>Zero custom Anchor programs · Verifiable onchain receipts</span>
        </div>
      </div>
    </footer>
  );
}
