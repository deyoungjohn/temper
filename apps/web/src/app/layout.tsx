import type { Metadata, Viewport } from "next";
import { Providers } from "@/components/providers";
import "./globals.css";

export const viewport: Viewport = {
  colorScheme: "dark light",
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#09090b" },
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
  ],
};

export const metadata: Metadata = {
  metadataBase: new URL("https://temper.incepture.dev"),
  title: {
    template: "%s | Temper",
    default: "Temper | Solana Tokenized Equities Pine Script Engine & Risk Terminal",
  },
  description:
    "Stress-test any TradingView Pine Script on live Solana tokenized equity liquidity | xStocks and PreStocks | with autonomous risk gates, CLMM depth sizing, and verifiable onchain fill receipts.",
  openGraph: {
    type: "website",
    siteName: "Temper",
    title: "Temper | Solana Tokenized Equities Pine Script Engine & Risk Terminal",
    description:
      "Stress-test any TradingView Pine Script on live Solana tokenized equity liquidity with autonomous risk gates, CLMM depth sizing, and verifiable onchain fill receipts.",
    url: "https://temper.incepture.dev",
  },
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
