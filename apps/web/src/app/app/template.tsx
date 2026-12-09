"use client";

import type { ReactNode } from "react";
import * as m from "motion/react-m";

export default function AppTemplate({ children }: { children: ReactNode }) {
  return (
    <m.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
      className="will-change-[opacity]"
    >
      {children}
    </m.div>
  );
}
