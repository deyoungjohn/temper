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
              Market data: Solana Onchain Telemetry · Execution: Jupiter v6 + SPL Memo v2
            </p>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-fg">Product</h3>
            <ul className="mt-3 space-y-2 text-xs text-muted">
              <li><Link href="/app" className="hover:text-fg">Terminal</Link></li>
              <li><Link href="/demo" className="hover:text-fg">Interactive Demo</Link></li>
              <li><Link href="/app/markets" className="hover:text-fg">Equity Markets</Link></li>
              <li><Link href="/app/firewall" className="hover:text-fg">Risk Firewall</Link></li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-fg">Traders</h3>
            <ul className="mt-3 space-y-2 text-xs text-muted">
              <li><Link href="/for-traders" className="hover:text-fg">Why Temper</Link></li>
              <li><Link href="/app/strategies" className="hover:text-fg">Pine Presets</Link></li>
              <li><Link href="/app/passports" className="hover:text-fg">Strategy Passports</Link></li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-fg">Docs</h3>
            <ul className="mt-3 space-y-2 text-xs text-muted">
              <li><Link href="/docs" className="hover:text-fg">Architecture</Link></li>
              <li><Link href="/docs#gate" className="hover:text-fg">Pre-Flight Gate</Link></li>
              <li><Link href="/docs#memo" className="hover:text-fg">SPL Memo v2</Link></li>
              <li><Link href="/app/settings" className="hover:text-fg">Settings</Link></li>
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
