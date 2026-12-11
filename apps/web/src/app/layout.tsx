import type { Metadata } from "next";
import { Providers } from "@/components/providers";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    template: "%s | Temper",
    default: "Temper | Solana xStocks Pine Script Engine & Risk Terminal",
  },
  description:
    "Stress-test any TradingView Pine Script on real Solana tokenized-stock liquidity | then run it 24/7 with autonomous risk gates, CLMM depth sizing, and verifiable onchain fill receipts.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-dvh bg-bg font-sans text-fg antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
