"use client";

import type { ReactNode } from "react";
import { ThemeProvider } from "next-themes";
import { LazyMotion, MotionConfig, domAnimation } from "motion/react";
import { SolanaWalletProvider } from "@/components/wallet/wallet-provider";
import { ToastProvider } from "@/components/motion/animated-toast-stack";

export function Providers({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider
      attribute="data-theme"
      defaultTheme="dark"
      enableSystem={false}
      disableTransitionOnChange
    >
      <LazyMotion features={domAnimation}>
        <MotionConfig reducedMotion="user">
          <ToastProvider>
            <SolanaWalletProvider>{children}</SolanaWalletProvider>
          </ToastProvider>
        </MotionConfig>
      </LazyMotion>
    </ThemeProvider>
  );
}
